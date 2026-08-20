import { type NextRequest, NextResponse } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  // Keep the Supabase session cookie fresh on every request.
  const response = await updateSession(request);

  const { pathname } = request.nextUrl;

  // Route-level gates are intentionally coarse here (cookie presence only);
  // the real authorization boundary is Postgres RLS via current_facility_id()
  // / is_admin(), enforced no matter how a request reaches the database.
  if (pathname.startsWith("/facility/dashboard") || pathname.startsWith("/admin")) {
    const hasSession = request.cookies
      .getAll()
      .some((c) => c.name.startsWith("sb-") && c.name.endsWith("-auth-token"));

    if (!hasSession) {
      const redirectPath = pathname.startsWith("/admin") ? "/admin/login" : "/facility/login";
      const url = request.nextUrl.clone();
      url.pathname = redirectPath;
      url.searchParams.set("next", pathname);
      return NextResponse.redirect(url);
    }
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Match all request paths except static assets, so the auth cookie
     * refresh runs broadly, without wasting cycles on Next.js internals.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
