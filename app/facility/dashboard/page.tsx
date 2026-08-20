import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LeadCard } from "./lead-card";
import type { Lead } from "@/types/database";

export default async function FacilityDashboardPage() {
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

  const { data: facility } = await supabase
    .from("facilities")
    .select("*")
    .eq("id", member.facility_id)
    .single();

  // RLS scopes both tables to this facility automatically; the exclusivity
  // guarantee means every row here is a lead this facility -- and only this
  // facility -- was ever assigned.
  const { data: locks } = await supabase
    .from("lead_locks")
    .select("*, leads(*)")
    .is("released_at", null)
    .order("locked_at", { ascending: false });

  const { data: subscription } = await supabase
    .from("subscriptions")
    .select("*")
    .eq("facility_id", member.facility_id)
    .eq("status", "active")
    .maybeSingle();

  const leads = (locks ?? [])
    .map((l) => l.leads as unknown as Lead)
    .filter((l): l is Lead => Boolean(l));

  const hasCredits = Boolean(subscription && subscription.lead_credits_remaining > 0);

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b px-6 py-4 flex justify-between items-center">
        <div>
          <p className="font-semibold text-gray-900">{facility?.name}</p>
          <p className="text-xs text-gray-500">
            {subscription
              ? `${subscription.lead_credits_remaining} lead credits remaining`
              : "No active subscription"}
          </p>
        </div>
        <nav className="flex gap-4 text-sm">
          <Link href="/facility/dashboard/billing" className="text-gray-600 hover:text-gray-900">
            Billing
          </Link>
          <form action="/api/auth/logout" method="post">
            <button className="text-gray-600 hover:text-gray-900">Sign out</button>
          </form>
        </nav>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8">
        <h1 className="text-lg font-semibold text-gray-900 mb-4">Your leads</h1>
        {leads.length === 0 ? (
          <p className="text-sm text-gray-500">
            No leads yet. New matches appear here as soon as our routing agent assigns one to you.
          </p>
        ) : (
          <div className="space-y-4">
            {leads.map((lead) => (
              <LeadCard key={lead.id} lead={lead} hasCredits={hasCredits} />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
