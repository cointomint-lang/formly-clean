# CareCompass

A senior/home health care lead generation marketplace: consumers get matched
via a conversational AI intake agent to **exactly one** assisted living,
memory care, home care, or independent living provider — never sold to
multiple buyers. Providers pay via subscription (monthly lead-credit plans)
or pay-per-lead.

## Stack

- **Next.js 14** (App Router) on Vercel
- **Supabase** (Postgres, Auth, Realtime) — we own all the data
- **Stripe** for subscriptions and pay-per-lead billing
- **Claude (Anthropic API)** for the conversational intake agent

## Architecture

```
Consumer (no account)                Facility (Supabase Auth)
       │                                     │
       ▼                                     ▼
 /intake (chat UI)  ──POST──▶ /api/intake   /facility/dashboard  ◀── RLS-scoped
       │                         │                                  reads
       │                    persists draft lead,
       │                    runs Claude intake agent
       │                         │
       │                    on submit + consent:
       │                         ▼
       │               lib/routing/score-lead.ts
       │                (weighted, explainable scoring
       │                 across active facilities)
       │                         │
       │                         ▼
       │          supabase.rpc('lock_lead_for_facility')
       │        (the ONLY way a lead_locks row is created)
       │                         │
       │                         ▼
       │            partial UNIQUE INDEX on lead_locks(lead_id)
       │              WHERE released_at IS NULL
       │        ── guarantees at most one active buyer per lead,
       │           enforced by Postgres itself, not app code ──
```

### Exclusivity, enforced at the database

This is the core differentiator, and it's not just a UI rule:

1. `lead_locks` has a **partial unique index** on `lead_id WHERE released_at
   IS NULL` (`supabase/migrations/20260101000002_tables.sql`). Postgres
   physically cannot hold two active locks for the same lead at once.
2. The only sanctioned way to create a lock is the
   `lock_lead_for_facility(lead_id, facility_id)` function
   (`20260101000003_functions.sql`), which additionally row-locks the lead
   (`SELECT ... FOR UPDATE`) inside a transaction before checking for an
   existing active lock — closing the race window between "check" and
   "insert" for concurrent routing attempts.
3. **RLS** on `leads` only lets a facility `SELECT` a lead through a join
   against their own active `lead_locks` row — a facility that was never
   assigned a lead cannot read it, locked or not, exclusive or not.
4. Full contact details are withheld in the UI until the lead is marked
   `sold` (paid, via Stripe or a subscription credit) — see
   `mark_lead_sold`, which itself requires the caller to already hold the
   active lock.

### Database schema

| Table | Purpose |
|---|---|
| `leads` | Consumer intake records (never exposed to facilities directly) |
| `facilities` | Buyer accounts (assisted living / memory care / home care / independent living) |
| `facility_members` | Links Supabase auth users to a facility (buyer-side login) |
| `admin_users` | Allowlist for the owner/CEO console |
| `lead_locks` | The exclusivity ledger — see above |
| `subscriptions` | Stripe-backed monthly lead-credit plans |
| `transactions` | Every dollar moved: pay-per-lead charges + credit consumption |
| `lead_events` | Append-only audit trail of lead state transitions |

Admin-only aggregate views (`admin_facility_performance`,
`admin_revenue_daily`, `admin_lead_funnel`, `admin_system_health`) back the
owner dashboard.

## Security

- **RLS everywhere**: every table has Row-Level Security enabled; the
  service role (server-only) is the sole writer for leads, locks,
  transactions, and subscriptions.
- **CSP + security headers** in `next.config.js` (`Content-Security-Policy`,
  `X-Frame-Options`, `X-Content-Type-Options`, `Strict-Transport-Security`,
  `Referrer-Policy`, `Permissions-Policy`).
- **CSRF**: state-changing API routes verify `Origin`/`Referer` against
  `NEXT_PUBLIC_SITE_URL` (`lib/security/csrf.ts`); Supabase's SSR auth
  cookies are also `SameSite=Lax`.
- **Rate limiting** on `/api/intake`, `/api/auth/login`, `/api/auth/signup`
  via Upstash Redis sliding-window limits (`lib/security/rate-limit.ts`),
  keyed by IP — durable across serverless instances, unlike an in-memory
  counter.
- **Parameterized queries** throughout via the Supabase client (no raw SQL
  string interpolation anywhere in application code).
- **Encryption**: Supabase encrypts at rest by default; all traffic is TLS.
- **No raw IP storage**: leads store a salted hash of the submitting IP
  (`lib/security/hash.ts`), not the address itself.
- **Stripe webhook signature verification** (`STRIPE_WEBHOOK_SECRET`) before
  trusting any billing event.
- React auto-escapes all rendered chat/lead content — no
  `dangerouslySetInnerHTML` is used anywhere, which is the actual XSS
  defense for user-authored text; `dompurify` is included for the one place
  rich text might later be rendered from a trusted CMS field.

## Getting started

1. **Supabase**: create a project, then run the migrations in
   `supabase/migrations/` in order (via `supabase db push` with the CLI, or
   paste them into the SQL editor in order). Optionally run
   `supabase/seed.sql` for sample facilities.
2. **Copy env vars**: `cp .env.example .env.local` and fill in Supabase,
   Anthropic, Stripe, and Upstash credentials.
3. **Create a facility account** at `/facility/signup`, or an admin account
   by signing up and then inserting a row into `admin_users` for that
   user's id (see the comment at the bottom of `supabase/seed.sql`).
4. **Stripe**: create Products/Prices for the subscription tiers and set
   `NEXT_PUBLIC_STRIPE_PRICE_*`; point a webhook endpoint at
   `/api/stripe/webhook` for `checkout.session.completed`,
   `customer.subscription.*`, and `invoice.payment_succeeded`.
5. **Install and run**:
   ```
   npm install
   npm run dev
   ```
6. Visit `/intake` as a consumer, `/facility/login` as a buyer, `/admin/login`
   as the owner.

## Key routes

- `POST /api/intake` — one turn of the conversational intake agent; creates
  the draft lead on the first call, routes it once consent + required
  fields + `ready_to_submit` are all present.
- `POST /api/leads/dispatch` — admin-only manual re-routing (e.g. retry a
  lead that expired with no match).
- `POST /api/stripe/checkout` — starts a Stripe Checkout session for either
  a subscription plan or a single pay-per-lead purchase (verifies the
  facility holds the active lock before allowing purchase).
- `POST /api/stripe/webhook` — fulfills checkout sessions and keeps
  `subscriptions` in sync with Stripe.
- `POST /api/leads/claim` — spends a subscription lead-credit to unlock a
  held lead instead of paying per-lead.
