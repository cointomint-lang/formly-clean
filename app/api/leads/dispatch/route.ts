import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { routeLead } from "@/lib/routing/score-lead";
import { isSameOriginRequest, csrfRejectionResponse } from "@/lib/security/csrf";

const requestSchema = z.object({ leadId: z.string().uuid() });

// Admin-only manual re-routing (e.g. retry a lead that expired with no
// match after a facility updates capacity, or after releasing a stale lock).
export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return csrfRejectionResponse();

  const authedClient = createClient();
  const {
    data: { user },
  } = await authedClient.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const { data: adminRow } = await authedClient
    .from("admin_users")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!adminRow) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const body = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const result = await routeLead(createServiceRoleClient(), parsed.data.leadId);
  return NextResponse.json(result);
}
