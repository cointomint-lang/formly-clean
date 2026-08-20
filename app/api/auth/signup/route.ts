import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient, createServiceRoleClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp, authLimiter } from "@/lib/security/rate-limit";
import { isSameOriginRequest, csrfRejectionResponse } from "@/lib/security/csrf";

const requestSchema = z.object({
  facilityName: z.string().min(2).max(200),
  facilityType: z.enum(["assisted_living", "memory_care", "home_care", "independent_living"]),
  contactPhone: z.string().max(30).optional(),
  email: z.string().email(),
  password: z.string().min(8).max(200),
});

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return csrfRejectionResponse();

  const ip = getClientIp(request);
  const rateLimit = await checkRateLimit(authLimiter, ip);
  if (!rateLimit.success) {
    return NextResponse.json({ error: "Too many attempts. Try again shortly." }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please check your details and try again." }, { status: 400 });
  }
  const { facilityName, facilityType, contactPhone, email, password } = parsed.data;

  const supabase = createClient();
  const { data: signUpData, error: signUpError } = await supabase.auth.signUp({ email, password });

  if (signUpError || !signUpData.user) {
    return NextResponse.json({ error: signUpError?.message ?? "Could not create account." }, { status: 400 });
  }

  const service = createServiceRoleClient();

  const { data: facility, error: facilityError } = await service
    .from("facilities")
    .insert({
      name: facilityName,
      facility_type: facilityType,
      contact_email: email,
      contact_phone: contactPhone ?? null,
      active: true,
    })
    .select("id")
    .single();

  if (facilityError || !facility) {
    return NextResponse.json({ error: "Could not create facility account." }, { status: 500 });
  }

  const { error: memberError } = await service
    .from("facility_members")
    .insert({ user_id: signUpData.user.id, facility_id: facility.id, role: "owner" });

  if (memberError) {
    return NextResponse.json({ error: "Could not link account to facility." }, { status: 500 });
  }

  return NextResponse.json({ ok: true, needsEmailConfirmation: !signUpData.session });
}
