import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isSameOriginRequest, csrfRejectionResponse } from "@/lib/security/csrf";

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return csrfRejectionResponse();
  const supabase = createClient();
  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
