import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LiveLeadFeed } from "./live-feed";

function formatCents(cents: number | null | undefined) {
  return `$${((cents ?? 0) / 100).toLocaleString(undefined, { minimumFractionDigits: 0 })}`;
}

export default async function AdminDashboardPage() {
  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/admin/login");

  const { data: adminRow } = await supabase
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!adminRow) redirect("/admin/login");

  const [{ data: health }, { data: funnel }, { data: performance }, { data: revenue }, { data: recentLeads }] =
    await Promise.all([
      supabase.from("admin_system_health").select("*").maybeSingle(),
      supabase.from("admin_lead_funnel").select("*"),
      supabase.from("admin_facility_performance").select("*").order("revenue_cents", { ascending: false }),
      supabase.from("admin_revenue_daily").select("*").limit(14),
      supabase.from("leads").select("*").order("created_at", { ascending: false }).limit(25),
    ]);

  const totalRevenue = (revenue ?? []).reduce((sum, r: any) => sum + (r.revenue_cents ?? 0), 0);

  return (
    <div className="min-h-screen bg-gray-900 text-white">
      <header className="border-b border-gray-800 px-6 py-4 flex justify-between items-center">
        <h1 className="font-semibold">CareCompass — Owner Console</h1>
        <form action="/api/auth/logout" method="post">
          <button className="text-sm text-gray-400 hover:text-white">Sign out</button>
        </form>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
        <section className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <StatCard label="Leads (24h)" value={String(health?.leads_last_24h ?? 0)} />
          <StatCard label="Awaiting routing" value={String(health?.leads_awaiting_routing ?? 0)} />
          <StatCard label="Locked, unpaid" value={String(health?.leads_locked_unpaid ?? 0)} />
          <StatCard label="Active facilities" value={String(health?.active_facilities ?? 0)} />
          <StatCard label="Revenue (14d)" value={formatCents(totalRevenue)} />
        </section>

        <section>
          <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-3">
            Buyer performance
          </h2>
          <div className="bg-gray-800 border border-gray-700 rounded-xl overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-400 border-b border-gray-700">
                  <th className="px-4 py-2 font-medium">Facility</th>
                  <th className="px-4 py-2 font-medium">Type</th>
                  <th className="px-4 py-2 font-medium">Assigned</th>
                  <th className="px-4 py-2 font-medium">Sold</th>
                  <th className="px-4 py-2 font-medium">Close rate</th>
                  <th className="px-4 py-2 font-medium">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {(performance ?? []).map((row: any) => (
                  <tr key={row.facility_id} className="border-b border-gray-800 last:border-0">
                    <td className="px-4 py-2">{row.name}</td>
                    <td className="px-4 py-2 text-gray-400">{row.facility_type}</td>
                    <td className="px-4 py-2">{row.leads_assigned}</td>
                    <td className="px-4 py-2">{row.leads_sold}</td>
                    <td className="px-4 py-2">
                      {row.close_rate != null ? `${Math.round(row.close_rate * 100)}%` : "—"}
                    </td>
                    <td className="px-4 py-2">{formatCents(row.revenue_cents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <div className="grid md:grid-cols-2 gap-8">
          <section>
            <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-3">
              Lead funnel
            </h2>
            <div className="bg-gray-800 border border-gray-700 rounded-xl p-4 space-y-2">
              {(funnel ?? []).map((row: any) => (
                <div key={row.status} className="flex justify-between text-sm">
                  <span className="text-gray-300 capitalize">{row.status}</span>
                  <span className="font-medium">{row.lead_count}</span>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wide mb-3">
              Live lead feed
            </h2>
            <LiveLeadFeed initialLeads={recentLeads ?? []} />
          </section>
        </div>
      </main>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-gray-800 border border-gray-700 rounded-xl p-4">
      <p className="text-xs text-gray-400">{label}</p>
      <p className="text-2xl font-semibold mt-1">{value}</p>
    </div>
  );
}
