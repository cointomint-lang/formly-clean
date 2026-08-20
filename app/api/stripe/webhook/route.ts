import { NextResponse } from "next/server";
import Stripe from "stripe";
import { stripe } from "@/lib/stripe";
import { createServiceRoleClient } from "@/lib/supabase/server";

// Stripe webhooks are authenticated by signature, not by origin/session --
// CSRF checks don't apply here and would break legitimate delivery.
export async function POST(request: Request) {
  const signature = request.headers.get("stripe-signature");
  const payload = await request.text();

  if (!signature || !process.env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "Missing signature." }, { status: 400 });
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(payload, signature, process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error("Stripe webhook signature verification failed", err);
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 });
  }

  const supabase = createServiceRoleClient();

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.metadata?.type === "pay_per_lead" && session.metadata.lead_id) {
        const leadId = session.metadata.lead_id;
        const facilityId = session.metadata.facility_id!;

        await supabase
          .from("transactions")
          .update({ status: "succeeded", stripe_payment_intent_id: session.payment_intent as string })
          .eq("stripe_checkout_session_id", session.id);

        const { error } = await supabase.rpc("mark_lead_sold", {
          p_lead_id: leadId,
          p_facility_id: facilityId,
        });
        if (error) console.error("mark_lead_sold failed", error);

        const { data: facilityRow } = await supabase
          .from("facilities")
          .select("capacity_available")
          .eq("id", facilityId)
          .single();
        if (facilityRow) {
          await supabase
            .from("facilities")
            .update({ capacity_available: Math.max(0, facilityRow.capacity_available - 1) })
            .eq("id", facilityId);
        }
      }
      break;
    }

    case "customer.subscription.created":
    case "customer.subscription.updated": {
      const sub = event.data.object as Stripe.Subscription;
      const facilityId = sub.metadata?.facility_id;
      if (!facilityId) break;

      await supabase.from("subscriptions").upsert(
        {
          facility_id: facilityId,
          stripe_subscription_id: sub.id,
          stripe_price_id: sub.items.data[0]?.price.id,
          status: mapStripeStatus(sub.status),
          current_period_start: new Date(sub.current_period_start * 1000).toISOString(),
          current_period_end: new Date(sub.current_period_end * 1000).toISOString(),
        },
        { onConflict: "stripe_subscription_id" }
      );
      break;
    }

    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      await supabase
        .from("subscriptions")
        .update({ status: "canceled" })
        .eq("stripe_subscription_id", sub.id);
      break;
    }

    case "invoice.payment_succeeded": {
      // New billing period: refill the lead-credit allotment.
      const invoice = event.data.object as Stripe.Invoice;
      const subscriptionId =
        typeof invoice.subscription === "string" ? invoice.subscription : invoice.subscription?.id;
      if (!subscriptionId) break;

      const { data: subRow } = await supabase
        .from("subscriptions")
        .select("lead_credits_per_period")
        .eq("stripe_subscription_id", subscriptionId)
        .maybeSingle();

      if (subRow) {
        await supabase
          .from("subscriptions")
          .update({ lead_credits_remaining: subRow.lead_credits_per_period })
          .eq("stripe_subscription_id", subscriptionId);
      }
      break;
    }

    default:
      break;
  }

  return NextResponse.json({ received: true });
}

function mapStripeStatus(status: Stripe.Subscription.Status) {
  switch (status) {
    case "trialing":
      return "trialing";
    case "active":
      return "active";
    case "past_due":
      return "past_due";
    case "canceled":
    case "unpaid":
      return "canceled";
    default:
      return "incomplete";
  }
}
