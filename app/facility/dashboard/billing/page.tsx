import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { PlanButton } from "./plan-button";

const PLANS = [
  {
    tier: "Starter",
    priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_STARTER ?? "price_starter",
    price: "$399/mo",
    credits: "8 leads / month",
  },
  {
    tier: "Growth",
    priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_GROWTH ?? "price_growth",
    price: "$899/mo",
    credits: "20 leads / month",
  },
  {
    tier: "Pro",
    priceId: process.env.NEXT_PUBLIC_STRIPE_PRICE_PRO ?? "price_pro",
    price: "$1,799/mo",
    credits: "45 leads / month",
  },
];

export default async function BillingPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/facility/login");

  const { data: member } = await supabase
    .from("facility_members")
    .select("facility_id")
    .eq("user_id", user.id)
    .single();
  if (!member) redirect("/facility/login");

  const { data: subscription } = await supabase
    .from("subscriptions")
    .select("*")
    .eq("facility_id", member.facility_id)
    .maybeSingle();

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b px-6 py-4">
        <Link href="/facility/dashboard" className="text-sm text-gray-600 hover:text-gray-900">
          &larr; Back to leads
        </Link>
      </header>
      <main className="max-w-4xl mx-auto px-6 py-8">
        <h1 className="text-lg font-semibold text-gray-900 mb-2">Billing</h1>
        <p className="text-sm text-gray-500 mb-6">
          {subscription
            ? `Current plan: ${subscription.plan_tier} (${subscription.status}) — ${subscription.lead_credits_remaining} credits remaining this period.`
            : "You're on pay-per-lead only. Subscribe for a monthly credit allotment at a lower effective rate."}
        </p>
        <div className="grid sm:grid-cols-3 gap-4">
          {PLANS.map((plan) => (
            <div key={plan.tier} className="bg-white border rounded-xl p-5 flex flex-col">
              <p className="font-semibold text-gray-900">{plan.tier}</p>
              <p className="text-2xl font-bold text-gray-900 my-2">{plan.price}</p>
              <p className="text-sm text-gray-500 mb-4">{plan.credits}</p>
              <div className="mt-auto">
                <PlanButton priceId={plan.priceId} label={`Choose ${plan.tier}`} />
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
