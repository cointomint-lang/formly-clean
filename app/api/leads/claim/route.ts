import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { isSameOriginRequest, csrfRejectionResponse } from "@/lib/security/csrf";

const requestSchema = z.object({ leadId: z.string().uuid() });

// Claims a locked lead against the facility's subscription lead-credit
// balance (as opposed to a one-off Stripe pay-per-lead charge, handled by
// /api/stripe/checkout). Still requires the facility to hold the active
// exclusive lock -- credits don't bypass the routing/locking guarantee,
// they're just an alternate payment rail for a lead they already own.
export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return csrfRejectionResponse();

  const authedClient = createClient();
  const {
    data: { user },
  } = await authedClient.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { data: member } = await authedClient
    .from("facility_members")
    .select("facility_id")
    .eq("user_id", user.id)
    .single();
  if (!member) return NextResponse.json({ error: "No facility on this account." }, { status: 403 });

  const body = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const service = createServiceRoleClient();

  const { data: lock } = await service
    .from("lead_locks")
    .select("*")
    .eq("lead_id", parsed.data.leadId)
    .eq("facility_id", member.facility_id)
    .is("released_at", null)
    .maybeSingle();
  if (!lock) return NextResponse.json({ error: "You do not hold this lead." }, { status: 403 });

  const { data: subscription } = await service
    .from("subscriptions")
    .select("*")
    .eq("facility_id", member.facility_id)
    .eq("status", "active")
    .maybeSingle();

  if (!subscription || subscription.lead_credits_remaining <= 0) {
    return NextResponse.json({ error: "No lead credits available." }, { status: 402 });
  }

  const { error: creditError } = await service
    .from("subscriptions")
    .update({ lead_credits_remaining: subscription.lead_credits_remaining - 1 })
    .eq("id", subscription.id)
    .eq("lead_credits_remaining", subscription.lead_credits_remaining); // optimistic guard against a concurrent claim
  if (creditError) {
    return NextResponse.json({ error: "Could not reserve a credit." }, { status: 500 });
  }

  const { error: soldError } = await service.rpc("mark_lead_sold", {
    p_lead_id: parsed.data.leadId,
    p_facility_id: member.facility_id,
  });
  if (soldError) return NextResponse.json({ error: "Could not claim lead." }, { status: 500 });

  await service.from("transactions").insert({
    lead_id: parsed.data.leadId,
    facility_id: member.facility_id,
    type: "subscription_credit",
    amount_cents: 0,
    status: "succeeded",
  });

  return NextResponse.json({ ok: true });
}
