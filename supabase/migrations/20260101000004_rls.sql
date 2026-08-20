-- ============================================================================
-- Row-Level Security. General shape:
--   - The service role (used by API routes for intake, routing, webhooks)
--     bypasses RLS entirely, per Supabase default -- it's the only writer
--     for leads, lead_locks, transactions, and subscriptions.
--   - Authenticated facility users can only ever read rows tied to their
--     own facility_id, and can never read the raw `leads` table except
--     through an active lock they hold.
--   - Admins (admin_users allowlist) can read everything for the CEO
--     dashboard, but writes still go through the service role / RPCs above.
-- ============================================================================

alter table facilities enable row level security;
alter table facility_members enable row level security;
alter table admin_users enable row level security;
alter table leads enable row level security;
alter table lead_locks enable row level security;
alter table subscriptions enable row level security;
alter table transactions enable row level security;
alter table lead_events enable row level security;

-- facilities ------------------------------------------------------------
create policy "facility members can view own facility"
  on facilities for select
  using (id = current_facility_id() or is_admin());

create policy "facility owners can update own facility"
  on facilities for update
  using (
    id = current_facility_id()
    and exists (
      select 1 from facility_members
      where user_id = auth.uid() and facility_id = facilities.id and role = 'owner'
    )
  );

-- facility_members --------------------------------------------------------
create policy "members can view their own facility roster"
  on facility_members for select
  using (facility_id = current_facility_id() or is_admin());

-- admin_users ---------------------------------------------------------------
create policy "admins can view the admin allowlist"
  on admin_users for select
  using (is_admin());

-- leads -----------------------------------------------------------------
-- No general SELECT for facilities: a lead only becomes visible once an
-- active lock exists naming that facility. This is the read-side mirror of
-- the exclusivity guarantee -- a buyer literally cannot query leads they
-- were not assigned, locked or not.
create policy "facilities can view leads they hold an active lock on"
  on leads for select
  using (
    is_admin()
    or exists (
      select 1 from lead_locks
      where lead_locks.lead_id = leads.id
        and lead_locks.released_at is null
        and lead_locks.facility_id = current_facility_id()
    )
  );

-- lead_locks --------------------------------------------------------------
create policy "facilities can view their own locks"
  on lead_locks for select
  using (facility_id = current_facility_id() or is_admin());

-- subscriptions -------------------------------------------------------------
create policy "facilities can view their own subscription"
  on subscriptions for select
  using (facility_id = current_facility_id() or is_admin());

-- transactions ----------------------------------------------------------
create policy "facilities can view their own transactions"
  on transactions for select
  using (facility_id = current_facility_id() or is_admin());

-- lead_events -------------------------------------------------------------
create policy "facilities can view events for leads they hold"
  on lead_events for select
  using (
    is_admin()
    or exists (
      select 1 from lead_locks
      where lead_locks.lead_id = lead_events.lead_id
        and lead_locks.facility_id = current_facility_id()
    )
  );
