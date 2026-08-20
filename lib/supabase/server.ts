import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";

// Server client for use in Server Components, Route Handlers, and Server
// Actions. Runs under RLS as whichever user's session cookie is present.
export function createClient() {
  const cookieStore = cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Called from a Server Component with no response to write to;
            // middleware.ts refreshes the session on every request instead.
          }
        },
      },
    }
  );
}

// Service-role client: bypasses RLS entirely. Only ever import this in
// server-only code (API routes / route handlers) that needs to write leads,
// lock them, or process Stripe webhooks -- never expose this key to the
// client bundle.
export function createServiceRoleClient() {
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: {
        getAll() {
          return [];
        },
        setAll() {
          // Service role client is never tied to a browser session.
        },
      },
    }
  );
}
