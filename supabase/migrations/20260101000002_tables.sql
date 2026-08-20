-- ============================================================================
-- facilities: the buyer side of the marketplace (assisted living, memory
-- care, home care, independent living agencies).
-- ============================================================================
create table facilities (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  facility_type care_type not null,
  price_tier price_tier not null default 'standard',

  -- Coverage area: a facility is eligible for a lead if the lead's zip is in
  -- service_zips OR the lead's state is in service_states (zip is the
  -- precise match; state is a coarse fallback for wide-radius buyers).
  service_states text[] not null default '{}',
  service_zips text[] not null default '{}',

  capacity_available integer not null default 0,
  pay_per_lead_rate_cents integer not null default 0,

  contact_name text,
  contact_email text not null,
  contact_phone text,

  stripe_customer_id text unique,
  active boolean not null default true,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table facilities is 'Buyer accounts: assisted living / memory care / home care / independent living agencies purchasing leads.';
comment on column facilities.service_zips is 'Precise coverage match against leads.location_zip.';
comment on column facilities.capacity_available is 'Decremented as leads are sold; used by the routing agent to skip full facilities.';

-- ============================================================================
-- facility_members: links Supabase auth users to a facility (the buyer-side
-- login). A facility can have multiple staff logins.
-- ============================================================================
create table facility_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  facility_id uuid not null references facilities (id) on delete cascade,
  role facility_member_role not null default 'staff',
  created_at timestamptz not null default now()
);

create index facility_members_facility_id_idx on facility_members (facility_id);

-- ============================================================================
-- admin_users: allowlist of Supabase auth users who can see the owner/CEO
-- dashboard (cross-facility revenue, conversion, system health).
-- ============================================================================
create table admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ============================================================================
-- leads: the consumer side. Created by the AI intake agent via the service
-- role (consumers never get a Supabase auth account for intake).
-- ============================================================================
create table leads (
  id uuid primary key default gen_random_uuid(),
  status lead_status not null default 'draft',

  care_type care_type,
  urgency urgency_level,
  budget_min integer,
  budget_max integer,
  special_needs text[] not null default '{}',

  care_recipient_name text,
  relationship_to_seeker text,

  location_city text,
  location_state text,
  location_zip text,
  location_lat double precision,
  location_lng double precision,

  contact_name text,
  contact_phone text,
  contact_email text,

  -- Consent is captured plainly at intake (not a buried checkbox) and the
  -- exact language shown is snapshotted alongside the timestamp so we can
  -- prove what the consumer agreed to even if the copy changes later.
  consent_given boolean not null default false,
  consent_text text,
  consent_at timestamptz,

  intake_transcript jsonb not null default '[]'::jsonb,
  score jsonb,
  source text not null default 'ai_intake',
  ip_hash text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint leads_contact_method_required check (
    status = 'draft' or contact_phone is not null or contact_email is not null
  ),
  constraint leads_consent_required_to_submit check (
    status = 'draft' or consent_given = true
  )
);

create index leads_status_idx on leads (status);
create index leads_created_at_idx on leads (created_at desc);
create index leads_location_zip_idx on leads (location_zip);

comment on table leads is 'Consumer intake records. Never expose directly to facilities except through the lead_locks join (see RLS).';
comment on constraint leads_consent_required_to_submit on leads is 'Belt-and-suspenders: the API also refuses to submit without consent, but this makes it impossible even via a bug or direct DB access.';

-- ============================================================================
-- lead_locks: the exclusivity ledger. A partial unique index on
-- (lead_id) WHERE released_at IS NULL guarantees, at the database level,
-- that a lead can never be actively locked to more than one facility at a
-- time -- this is the enforcement point for "every lead sold to exactly one
-- buyer", not just application logic.
-- ============================================================================
create table lead_locks (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads (id) on delete cascade,
  facility_id uuid not null references facilities (id),

  locked_at timestamptz not null default now(),
  locked_by text not null default 'routing_agent',

  -- If a facility doesn't act within the contact window, the lock can be
  -- released and the lead re-routed. Releasing does NOT create a second
  -- simultaneous buyer -- the partial unique index only allows one row per
  -- lead_id with released_at is null at any given moment.
  expires_at timestamptz,
  released_at timestamptz,
  release_reason text,

  created_at timestamptz not null default now()
);

create unique index lead_locks_active_unique on lead_locks (lead_id) where released_at is null;
create index lead_locks_facility_id_idx on lead_locks (facility_id);
create index lead_locks_lead_id_idx on lead_locks (lead_id);

comment on index lead_locks_active_unique is 'THE exclusivity guarantee: at most one active (unreleased) lock per lead, enforced by Postgres, not application code.';

-- ============================================================================
-- subscriptions: recurring plans (lead-credit bundles) billed via Stripe.
-- ============================================================================
create table subscriptions (
  id uuid primary key default gen_random_uuid(),
  facility_id uuid not null references facilities (id) on delete cascade,

  stripe_subscription_id text unique,
  stripe_price_id text,
  plan_tier text not null default 'starter',
  status subscription_status not null default 'incomplete',

  lead_credits_per_period integer not null default 0,
  lead_credits_remaining integer not null default 0,

  current_period_start timestamptz,
  current_period_end timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index subscriptions_facility_id_idx on subscriptions (facility_id);

-- ============================================================================
-- transactions: every dollar moved -- pay-per-lead charges and the
-- subscription-credit "spend" of a lead against a plan's allotment.
-- ============================================================================
create table transactions (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads (id),
  facility_id uuid not null references facilities (id),

  type transaction_type not null,
  amount_cents integer not null default 0,
  currency text not null default 'usd',

  stripe_payment_intent_id text unique,
  stripe_checkout_session_id text,
  status transaction_status not null default 'pending',

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index transactions_facility_id_idx on transactions (facility_id);
create index transactions_lead_id_idx on transactions (lead_id);

-- ============================================================================
-- lead_events: append-only audit trail for every state transition, used by
-- the CEO dashboard and for debugging routing decisions.
-- ============================================================================
create table lead_events (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references leads (id) on delete cascade,
  event_type text not null,
  actor text not null default 'system',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index lead_events_lead_id_idx on lead_events (lead_id);
create index lead_events_created_at_idx on lead_events (created_at desc);
