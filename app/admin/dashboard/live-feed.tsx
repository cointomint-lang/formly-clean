"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Lead } from "@/types/database";

export function LiveLeadFeed({ initialLeads }: { initialLeads: Lead[] }) {
  const [leads, setLeads] = useState(initialLeads);

  useEffect(() => {
    const supabase = createClient();
    // RLS applies to Realtime just like any other read: only rows the
    // signed-in admin is allowed to select (via is_admin()) are delivered.
    const channel = supabase
      .channel("admin-lead-feed")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "leads" },
        (payload) => {
          setLeads((prev) => [payload.new as Lead, ...prev].slice(0, 25));
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "leads" },
        (payload) => {
          setLeads((prev) =>
            prev.map((l) => (l.id === payload.new.id ? (payload.new as Lead) : l))
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return (
    <div className="bg-gray-800 border border-gray-700 rounded-xl divide-y divide-gray-700">
      {leads.length === 0 && <p className="p-4 text-sm text-gray-400">No leads yet.</p>}
      {leads.map((lead) => (
        <div key={lead.id} className="p-3 flex justify-between items-center text-sm">
          <div>
            <span className="text-white">{lead.care_type ?? "unspecified"}</span>
            <span className="text-gray-400">
              {" "}
              · {lead.location_city ?? "?"}, {lead.location_state ?? "?"}
            </span>
          </div>
          <span
            className={`text-xs px-2 py-0.5 rounded-full ${statusColor(lead.status)}`}
          >
            {lead.status}
          </span>
        </div>
      ))}
    </div>
  );
}

function statusColor(status: string) {
  switch (status) {
    case "sold":
      return "bg-teal-900 text-teal-300";
    case "locked":
      return "bg-amber-900 text-amber-300";
    case "expired":
    case "invalid":
      return "bg-red-900 text-red-300";
    default:
      return "bg-gray-700 text-gray-300";
  }
}
