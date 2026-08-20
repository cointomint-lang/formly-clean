-- Extensions
create extension if not exists "pgcrypto"; -- gen_random_uuid()

-- Enumerated types keep invalid states out of the database, not just the UI.
create type care_type as enum (
  'assisted_living',
  'memory_care',
  'home_care',
  'independent_living'
);

create type urgency_level as enum (
  'immediate',
  'within_30_days',
  'within_90_days',
  'just_researching'
);

create type price_tier as enum ('budget', 'standard', 'premium');

create type lead_status as enum (
  'draft',       -- intake in progress, not yet submitted
  'submitted',   -- consumer finished intake, awaiting scoring
  'scoring',     -- routing agent is evaluating candidate buyers
  'locked',      -- exclusively assigned to one facility, pending sale confirmation
  'sold',        -- payment captured / credit consumed, lead delivered
  'expired',     -- no eligible buyer found or lock expired unclaimed
  'invalid'      -- failed validation / spam / test data
);

create type facility_member_role as enum ('owner', 'staff');

create type subscription_status as enum (
  'trialing', 'active', 'past_due', 'canceled', 'incomplete'
);

create type transaction_type as enum ('pay_per_lead', 'subscription_credit');

create type transaction_status as enum ('pending', 'succeeded', 'failed', 'refunded');
