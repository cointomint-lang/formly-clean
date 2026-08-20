"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Lead } from "@/types/database";

export function LeadCard({ lead, hasCredits }: { lead: Lead; hasCredits: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sold = lead.status === "sold";

  async function claimWithCredit() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/leads/claim", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ leadId: lead.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not claim lead.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not claim lead.");
    } finally {
      setLoading(false);
    }
  }

  async function payPerLead() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode: "pay_per_lead", leadId: lead.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) throw new Error(data.error || "Could not start checkout.");
      window.location.href = data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start checkout.");
      setLoading(false);
    }
  }

  return (
    <div className="bg-white border rounded-xl p-5">
      <div className="flex justify-between items-start mb-2">
        <div>
          <p className="font-medium text-gray-900">
            {lead.care_type?.replace("_", " ") ?? "Care inquiry"} · {lead.location_city},{" "}
            {lead.location_state}
          </p>
          <p className="text-sm text-gray-500">
            Urgency: {lead.urgency?.replace(/_/g, " ") ?? "unknown"}
            {lead.special_needs.length > 0 ? ` · ${lead.special_needs.join(", ")}` : ""}
          </p>
        </div>
        <span
          className={`text-xs px-2 py-1 rounded-full ${
            sold ? "bg-teal-50 text-teal-700" : "bg-amber-50 text-amber-700"
          }`}
        >
          {sold ? "Unlocked" : "New match"}
        </span>
      </div>

      {sold ? (
        <div className="text-sm text-gray-700 space-y-1 mt-3">
          <p>Contact: {lead.contact_name ?? "—"}</p>
          <p>Phone: {lead.contact_phone ?? "—"}</p>
          <p>Email: {lead.contact_email ?? "—"}</p>
        </div>
      ) : (
        <div className="mt-3 flex items-center gap-3">
          <p className="text-sm text-gray-400">Contact details unlock once claimed.</p>
          <div className="ml-auto flex gap-2">
            {hasCredits && (
              <button
                onClick={claimWithCredit}
                disabled={loading}
                className="text-xs px-3 py-1.5 rounded-lg bg-gray-900 text-white hover:bg-gray-700 disabled:opacity-50"
              >
                Use plan credit
              </button>
            )}
            <button
              onClick={payPerLead}
              disabled={loading}
              className="text-xs px-3 py-1.5 rounded-lg bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50"
            >
              Buy this lead
            </button>
          </div>
        </div>
      )}
      {error && <p className="text-xs text-red-600 mt-2">{error}</p>}
    </div>
  );
}
