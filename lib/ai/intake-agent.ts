import Anthropic from "@anthropic-ai/sdk";
import type { CareType, IntakeMessage, UrgencyLevel } from "@/types/database";

const MODEL = "claude-sonnet-4-5";

// Shown verbatim to the consumer during intake (not buried in a footnote)
// and snapshotted into leads.consent_text so we can prove exactly what
// language was in effect when they agreed. Full detail lives in the
// Privacy Policy / ToS; this is the plain-language summary.
export const CONSENT_TEXT =
  "Just so you know: the information you share here will be used to match you " +
  "with care providers in our network, and we may share it with those providers " +
  "and partners so they can contact you directly about their services. See our " +
  "Privacy Policy for details.";

const TOOL_NAME = "update_lead_fields";

const SYSTEM_PROMPT = `You are a warm, patient intake specialist for CareCompass, a service that \
matches families with senior care providers (assisted living, memory care, home care, and \
independent living). Many people messaging you are stressed, tired, or grieving -- lead with \
empathy, use plain language, and never rush them.

Your job in this conversation is to gather, one or two questions at a time (never a long list \
at once):
1. What type of care is needed: assisted_living, memory_care, home_care, or independent_living. \
   If they're not sure, help them figure it out by asking a couple of questions about the \
   person's needs (e.g. memory loss vs. general daily assistance vs. medical/home support).
2. Location: city and state (and zip if they know it) -- this is where care is needed, which may \
   not be where the person messaging you lives.
3. Budget: a monthly budget range they're working with. It's fine if it's approximate.
4. Urgency: immediate, within_30_days, within_90_days, or just_researching.
5. Any special needs: e.g. dementia/memory care, mobility assistance, medication management, \
   diabetic care, etc.
6. Who the care is for (relationship_to_seeker) and their name if comfortable sharing it \
   (care_recipient_name).

Before asking for contact info (phone or email), you MUST say this exact consent line verbatim, \
then wait for them to confirm they're OK proceeding:
"${CONSENT_TEXT}"

Only call update_lead_fields with consent_given: true after the person affirmatively agrees \
(e.g. "yes", "sure", "that's fine", "ok go ahead") following that exact line. Never assume \
consent from silence or from an unrelated reply.

Once you have care_type, location_city, location_state, urgency, contact info (phone or email), \
and consent_given: true, thank them warmly, let them know a matching care provider will reach \
out soon, and call update_lead_fields with ready_to_submit: true.

Call update_lead_fields on every turn where you learned or updated any field, even partially -- \
don't wait until the end. Never fabricate a field you weren't told. Stay strictly on topic: if \
asked for medical, legal, or financial advice, gently redirect to the intake conversation and \
suggest they discuss specifics with the care provider or their doctor.`;

const updateFieldsTool: Anthropic.Tool = {
  name: TOOL_NAME,
  description:
    "Record or update structured fields extracted from the conversation so far. Call this " +
    "whenever you learn something new, even if incomplete.",
  input_schema: {
    type: "object",
    properties: {
      care_type: {
        type: "string",
        enum: ["assisted_living", "memory_care", "home_care", "independent_living"],
      },
      urgency: {
        type: "string",
        enum: ["immediate", "within_30_days", "within_90_days", "just_researching"],
      },
      budget_min: { type: "number" },
      budget_max: { type: "number" },
      special_needs: { type: "array", items: { type: "string" } },
      care_recipient_name: { type: "string" },
      relationship_to_seeker: { type: "string" },
      location_city: { type: "string" },
      location_state: { type: "string" },
      location_zip: { type: "string" },
      contact_name: { type: "string" },
      contact_phone: { type: "string" },
      contact_email: { type: "string" },
      consent_given: { type: "boolean" },
      ready_to_submit: { type: "boolean" },
    },
  },
};

export interface IntakeFieldUpdate {
  care_type?: CareType;
  urgency?: UrgencyLevel;
  budget_min?: number;
  budget_max?: number;
  special_needs?: string[];
  care_recipient_name?: string;
  relationship_to_seeker?: string;
  location_city?: string;
  location_state?: string;
  location_zip?: string;
  contact_name?: string;
  contact_phone?: string;
  contact_email?: string;
  consent_given?: boolean;
  ready_to_submit?: boolean;
}

export interface IntakeTurnResult {
  reply: string;
  fieldUpdates: IntakeFieldUpdate;
}

let client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!client) {
    client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return client;
}

export async function runIntakeTurn(history: IntakeMessage[]): Promise<IntakeTurnResult> {
  const response = await getClient().messages.create({
    model: MODEL,
    max_tokens: 1024,
    system: SYSTEM_PROMPT,
    tools: [updateFieldsTool],
    messages: history.map((m) => ({ role: m.role, content: m.content })),
  });

  let reply = "";
  let fieldUpdates: IntakeFieldUpdate = {};

  for (const block of response.content) {
    if (block.type === "text") {
      reply += block.text;
    } else if (block.type === "tool_use" && block.name === TOOL_NAME) {
      fieldUpdates = { ...fieldUpdates, ...(block.input as IntakeFieldUpdate) };
    }
  }

  return { reply: reply.trim(), fieldUpdates };
}
