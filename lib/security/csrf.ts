// CSRF protection for state-changing API routes.
//
// Supabase's SSR auth cookies are set SameSite=Lax, which already blocks
// cross-site POST/PUT/DELETE from sending cookies. This is a second,
// explicit layer: verify the request's Origin (falling back to Referer)
// matches our own deployment, so a misconfigured cookie policy or a
// same-site-adjacent bug doesn't silently become a CSRF hole.
export function isSameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin") ?? refererOrigin(request);
  if (!origin) {
    // No Origin/Referer at all: allow same-site navigations and
    // server-to-server calls (e.g. Stripe webhooks, which are verified by
    // signature separately and never carry a browser Origin header).
    return true;
  }

  const allowedOrigin = process.env.NEXT_PUBLIC_SITE_URL;
  if (!allowedOrigin) return true; // not yet configured; don't block dev

  try {
    return new URL(origin).origin === new URL(allowedOrigin).origin;
  } catch {
    return false;
  }
}

function refererOrigin(request: Request): string | null {
  const referer = request.headers.get("referer");
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

export function csrfRejectionResponse() {
  return new Response(JSON.stringify({ error: "Cross-origin request rejected." }), {
    status: 403,
    headers: { "content-type": "application/json" },
  });
}
