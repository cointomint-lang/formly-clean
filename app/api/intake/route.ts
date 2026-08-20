import { NextResponse } from "next/server";
import { z } from "zod";
import { createServiceRoleClient } from "@/lib/supabase/server";
import { runIntakeTurn, CONSENT_TEXT } from "@/lib/ai/intake-agent";
import { routeLead } from "@/lib/routing/score-lead";
import { checkRateLimit, getClientIp, intakeLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest, csrfRejectionResponse } from "@/lib/security/csrf";
import { hashIp } from "@/lib/security/hash";
import type { IntakeMessage, Lead } from "@/types/database";

const requestSchema = z.object({
  leadId: z.string().uuid().optional(),
  message: z.string().min(1).max(2000),
});

const REQUIRED_TO_SUBMIT = ["care_type", "location_city", "location_state", "urgency"] as const;

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return csrfRejectionResponse();

  const ip = getClientIp(request);
  const rateLimit = await checkRateLimit(intakeLimiter, ip);
  if (!rateLimit.success) {
    return NextResponse.json({ error: "Too many messages. Please slow down." }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const { leadId, message } = parsed.data;

  const supabase = createServiceRoleClient();

  let lead;
  if (leadId) {
    const { data, error } = await supabase.from("leads").select("*").eq("id", leadId).single();
    if (error || !data) {
      return NextResponse.json({ error: "Lead not found." }, { status: 404 });
    }
    if (data.status !== "draft") {
      return NextResponse.json({ error: "This intake has already been submitted." }, { status: 409 });
    }
    lead = data;
  } else {
    const { data, error } = await supabase
      .from("leads")
      .insert({ status: "draft", ip_hash: hashIp(ip), intake_transcript: [] })
      .select("*")
      .single();
    if (error || !data) {
      return NextResponse.json({ error: "Could not start intake." }, { status: 500 });
    }
    lead = data;
  }

  const userMessage: IntakeMessage = { role: "user", content: message, at: new Date().toISOString() };
  const transcript: IntakeMessage[] = [...lead.intake_transcript, userMessage];

  const { reply, fieldUpdates } = await runIntakeTurn(transcript);

  const assistantMessage: IntakeMessage = {
    role: "assistant",
    content: reply,
    at: new Date().toISOString(),
  };
  transcript.push(assistantMessage);

  const consentJustGiven = fieldUpdates.consent_given === true && !lead.consent_given;

  const updates: Partial<Lead> = {
    intake_transcript: transcript,
    ...(fieldUpdates.care_type ? { care_type: fieldUpdates.care_type } : {}),
    ...(fieldUpdates.urgency ? { urgency: fieldUpdates.urgency } : {}),
    ...(fieldUpdates.budget_min != null ? { budget_min: fieldUpdates.budget_min } : {}),
    ...(fieldUpdates.budget_max != null ? { budget_max: fieldUpdates.budget_max } : {}),
    ...(fieldUpdates.special_needs ? { special_needs: fieldUpdates.special_needs } : {}),
    ...(fieldUpdates.care_recipient_name
      ? { care_recipient_name: fieldUpdates.care_recipient_name }
      : {}),
    ...(fieldUpdates.relationship_to_seeker
      ? { relationship_to_seeker: fieldUpdates.relationship_to_seeker }
      : {}),
    ...(fieldUpdates.location_city ? { location_city: fieldUpdates.location_city } : {}),
    ...(fieldUpdates.location_state ? { location_state: fieldUpdates.location_state } : {}),
    ...(fieldUpdates.location_zip ? { location_zip: fieldUpdates.location_zip } : {}),
    ...(fieldUpdates.contact_name ? { contact_name: fieldUpdates.contact_name } : {}),
    ...(fieldUpdates.contact_phone ? { contact_phone: fieldUpdates.contact_phone } : {}),
    ...(fieldUpdates.contact_email ? { contact_email: fieldUpdates.contact_email } : {}),
    ...(consentJustGiven
      ? { consent_given: true, consent_text: CONSENT_TEXT, consent_at: new Date().toISOString() }
      : {}),
  };

  const merged = { ...lead, ...updates };
  const hasContact = Boolean(merged.contact_phone || merged.contact_email);
  const hasRequiredFields = REQUIRED_TO_SUBMIT.every((field) => Boolean((merged as any)[field]));
  const canSubmit = fieldUpdates.ready_to_submit === true && merged.consent_given && hasContact && hasRequiredFields;

  if (canSubmit) {
    updates.status = "submitted";
  }

  const { data: updatedLead, error: updateError } = await supabase
    .from("leads")
    .update(updates)
    .eq("id", lead.id)
    .select("*")
    .single();

  if (updateError || !updatedLead) {
    return NextResponse.json({ error: "Could not save intake progress." }, { status: 500 });
  }

  if (canSubmit) {
    // Route synchronously so the consumer's confirmation reflects reality;
    // intake volume is low enough that this doesn't need a background queue.
    try {
      await routeLead(supabase, updatedLead.id);
    } catch (err) {
      console.error("routeLead failed", err);
    }
  }

  return NextResponse.json({
    leadId: updatedLead.id,
    reply,
    status: updatedLead.status,
  });
}
