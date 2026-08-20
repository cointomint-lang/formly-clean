import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Facility, Lead } from "@/types/database";

export interface CandidateScore {
  facility: Facility;
  score: number;
  reasons: string[];
}

const WEIGHTS = {
  careTypeMatch: 40,
  zipMatch: 25,
  stateMatch: 10,
  hasCapacity: 15,
  priceTierFit: 10,
};

// Deterministic, explainable scoring -- every point is attributable, which
// matters both for debugging bad matches and for the CEO dashboard being
// able to show *why* a lead went where it went. No ML black box; this is a
// weighted rules engine that's easy to tune from real close-rate data later.
export function scoreCandidate(lead: Lead, facility: Facility): CandidateScore {
  const reasons: string[] = [];
  let score = 0;

  if (lead.care_type && facility.facility_type === lead.care_type) {
    score += WEIGHTS.careTypeMatch;
    reasons.push("care type matches exactly");
  } else {
    // Wrong care type is disqualifying, not just low-scoring -- a memory
    // care lead sent to a home-care-only agency wastes everyone's time.
    return { facility, score: -1, reasons: ["care type does not match"] };
  }

  if (lead.location_zip && facility.service_zips.includes(lead.location_zip)) {
    score += WEIGHTS.zipMatch;
    reasons.push("zip code in service area");
  } else if (
    lead.location_state &&
    facility.service_states.includes(lead.location_state)
  ) {
    score += WEIGHTS.stateMatch;
    reasons.push("state in service area");
  } else {
    return { facility, score: -1, reasons: ["outside service area"] };
  }

  if (facility.capacity_available > 0) {
    score += WEIGHTS.hasCapacity;
    reasons.push("has available capacity");
  } else {
    return { facility, score: -1, reasons: ["no capacity available"] };
  }

  if (lead.budget_max != null) {
    const tierFits =
      (facility.price_tier === "budget" && lead.budget_max <= 4000) ||
      (facility.price_tier === "standard" && lead.budget_max <= 7000) ||
      (facility.price_tier === "premium" && lead.budget_max > 5000);
    if (tierFits) {
      score += WEIGHTS.priceTierFit;
      reasons.push("price tier fits stated budget");
    }
  } else {
    // No stated budget: don't penalize, just don't award the fit bonus.
    reasons.push("no stated budget to compare against price tier");
  }

  return { facility, score, reasons };
}

// Picks the single best-fit buyer for a lead, or null if nobody qualifies.
// Disqualified candidates (score < 0) are never considered a match, even if
// every other facility is also disqualified.
export function pickBestFacility(lead: Lead, facilities: Facility[]): CandidateScore | null {
  const scored = facilities
    .filter((f) => f.active)
    .map((f) => scoreCandidate(lead, f))
    .filter((c) => c.score >= 0);

  if (scored.length === 0) return null;

  scored.sort((a, b) => b.score - a.score);
  return scored[0];
}

export interface RouteLeadResult {
  status: "locked" | "no_match";
  facilityId?: string;
  score?: CandidateScore;
}

// Full routing pipeline: fetch candidates, score, and atomically lock the
// lead to the single best-fit facility via the lock_lead_for_facility RPC
// (see supabase/migrations/20260101000003_functions.sql), which is the
// actual exclusivity enforcement point. This function must always be called
// with a service-role client -- it needs to read across all facilities,
// which RLS otherwise restricts to admins only.
export async function routeLead(
  supabase: SupabaseClient<Database>,
  leadId: string
): Promise<RouteLeadResult> {
  const { data: lead, error: leadError } = await supabase
    .from("leads")
    .select("*")
    .eq("id", leadId)
    .single();

  if (leadError || !lead) throw new Error(`lead ${leadId} not found`);

  await supabase.from("leads").update({ status: "scoring" }).eq("id", leadId);

  const { data: facilities, error: facilitiesError } = await supabase
    .from("facilities")
    .select("*")
    .eq("active", true);

  if (facilitiesError) throw facilitiesError;

  const best = pickBestFacility(lead, facilities ?? []);

  if (!best) {
    await supabase.from("leads").update({ status: "expired" }).eq("id", leadId);
    await supabase.from("lead_events").insert({
      lead_id: leadId,
      event_type: "no_match",
      actor: "routing_agent",
      metadata: { candidate_count: facilities?.length ?? 0 },
    });
    return { status: "no_match" };
  }

  // The unique partial index on lead_locks guarantees this either succeeds
  // exclusively or fails outright -- there is no partial/duplicate state.
  const { error: lockError } = await supabase.rpc("lock_lead_for_facility", {
    p_lead_id: leadId,
    p_facility_id: best.facility.id,
    p_locked_by: "routing_agent",
  });

  if (lockError) throw lockError;

  return { status: "locked", facilityId: best.facility.id, score: best };
}
