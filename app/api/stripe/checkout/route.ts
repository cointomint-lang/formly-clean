import { NextResponse } from "next/server";
import { z } from "zod";
import { stripe } from "@/lib/stripe";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { isSameOriginRequest, csrfRejectionResponse } from "@/lib/security/csrf";

const requestSchema = z.union([
  z.object({ mode: z.literal("subscription"), priceId: z.string().min(1) }),
  z.object({ mode: z.literal("pay_per_lead"), leadId: z.string().uuid() }),
]);

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return csrfRejectionResponse();

  const authedClient = createClient();
  const {
    data: { user },
  } = await authedClient.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { data: member } = await authedClient
    .from("facility_members")
    .select("facility_id, role")
    .eq("user_id", user.id)
    .single();
  if (!member) return NextResponse.json({ error: "No facility on this account." }, { status: 403 });

  const body = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const service = createServiceRoleClient();
  const { data: facility } = await service
    .from("facilities")
    .select("*")
    .eq("id", member.facility_id)
    .single();
  if (!facility) return NextResponse.json({ error: "Facility not found." }, { status: 404 });

  let stripeCustomerId = facility.stripe_customer_id;
  if (!stripeCustomerId) {
    const customer = await stripe.customers.create({
      email: facility.contact_email,
      name: facility.name,
      metadata: { facility_id: facility.id },
    });
    stripeCustomerId = customer.id;
    await service.from("facilities").update({ stripe_customer_id: stripeCustomerId }).eq("id", facility.id);
  }

  if (parsed.data.mode === "subscription") {
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: stripeCustomerId,
      line_items: [{ price: parsed.data.priceId, quantity: 1 }],
      success_url: `${SITE_URL}/facility/dashboard/billing?checkout=success`,
      cancel_url: `${SITE_URL}/facility/dashboard/billing?checkout=cancelled`,
      metadata: { facility_id: facility.id },
      subscription_data: { metadata: { facility_id: facility.id } },
    });
    return NextResponse.json({ url: session.url });
  }

  // pay_per_lead: only allow purchasing a lead this facility actually holds
  // the exclusive lock on -- the lock is the source of truth for who's
  // entitled to pay for and receive this lead's contact details.
  const { data: lock } = await service
    .from("lead_locks")
    .select("*")
    .eq("lead_id", parsed.data.leadId)
    .eq("facility_id", facility.id)
    .is("released_at", null)
    .maybeSingle();

  if (!lock) {
    return NextResponse.json({ error: "You do not hold this lead." }, { status: 403 });
  }

  const amount = facility.pay_per_lead_rate_cents || 5000;

  const session = await stripe.checkout.sessions.create({
    mode: "payment",
    customer: stripeCustomerId,
    line_items: [
      {
        price_data: {
          currency: "usd",
          unit_amount: amount,
          product_data: { name: "Exclusive care lead" },
        },
        quantity: 1,
      },
    ],
    success_url: `${SITE_URL}/facility/dashboard?checkout=success`,
    cancel_url: `${SITE_URL}/facility/dashboard?checkout=cancelled`,
    metadata: { facility_id: facility.id, lead_id: parsed.data.leadId, type: "pay_per_lead" },
    payment_intent_data: {
      metadata: { facility_id: facility.id, lead_id: parsed.data.leadId },
    },
  });

  await service.from("transactions").insert({
    lead_id: parsed.data.leadId,
    facility_id: facility.id,
    type: "pay_per_lead",
    amount_cents: amount,
    stripe_checkout_session_id: session.id,
    status: "pending",
  });

  return NextResponse.json({ url: session.url });
}
