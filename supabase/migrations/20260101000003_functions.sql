-- ============================================================================
-- updated_at maintenance
-- ============================================================================
create or replace function set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger facilities_set_updated_at before update on facilities
  for each row execute function set_updated_at();
create trigger leads_set_updated_at before update on leads
  for each row execute function set_updated_at();
create trigger subscriptions_set_updated_at before update on subscriptions
  for each row execute function set_updated_at();
create trigger transactions_set_updated_at before update on transactions
  for each row execute function set_updated_at();

-- ============================================================================
-- Auth helpers used throughout RLS policies. STABLE + security definer so
-- they can read facility_members/admin_users regardless of the calling
-- role's own RLS visibility, without leaking anything (they only ever
-- return the caller's own facility_id / admin flag).
-- ============================================================================
create or replace function current_facility_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select facility_id from facility_members where user_id = auth.uid();
$$;

create or replace function is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from admin_users where user_id = auth.uid());
$$;

-- ============================================================================
-- lock_lead_for_facility: THE exclusivity enforcement point.
--
-- Called by the routing agent (service role) after scoring picks a single
-- best-fit facility for a lead. This function is the only supported way to
-- create a lead_locks row:
--   1. Row-locks the lead (FOR UPDATE) so two concurrent routing attempts on
--      the same lead can't both proceed.
--   2. Refuses to lock a lead that isn't in a lockable state, or that
--      already has an active lock.
--   3. Inserts into lead_locks, which is additionally guarded by the
--      partial unique index lead_locks_active_unique -- so even a bug that
--      bypasses this function (e.g. a second concurrent call after the
--      FOR UPDATE lock is released) still cannot create two active locks
--      for the same lead. Belt-and-suspenders: the transaction-level lock
--      prevents the race in the common case, the unique index makes it
--      impossible in every case.
-- ============================================================================
create or replace function lock_lead_for_facility(
  p_lead_id uuid,
  p_facility_id uuid,
  p_locked_by text default 'routing_agent'
)
returns lead_locks
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lead leads%rowtype;
  v_lock lead_locks;
begin
  select * into v_lead from leads where id = p_lead_id for update;

  if not found then
    raise exception 'lead % does not exist', p_lead_id;
  end if;

  if v_lead.status not in ('submitted', 'scoring') then
    raise exception 'lead % is not lockable (status=%)', p_lead_id, v_lead.status;
  end if;

  if exists (
    select 1 from lead_locks where lead_id = p_lead_id and released_at is null
  ) then
    raise exception 'lead % already has an active lock', p_lead_id;
  end if;

  insert into lead_locks (lead_id, facility_id, locked_by)
  values (p_lead_id, p_facility_id, p_locked_by)
  returning * into v_lock;

  update leads set status = 'locked' where id = p_lead_id;

  insert into lead_events (lead_id, event_type, actor, metadata)
  values (p_lead_id, 'locked', p_locked_by, jsonb_build_object('facility_id', p_facility_id));

  return v_lock;
end;
$$;

-- ============================================================================
-- release_lead_lock: frees a lead for re-routing (e.g. facility declined,
-- couldn't be reached, or a chargeback occurred). Never mutates an existing
-- lock row's facility -- it closes the row out (released_at) so the unique
-- index's "at most one row per lead_id where released_at is null" invariant
-- keeps holding, and a fresh lock_lead_for_facility call creates a new row.
-- ============================================================================
create or replace function release_lead_lock(
  p_lead_id uuid,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update lead_locks
  set released_at = now(), release_reason = p_reason
  where lead_id = p_lead_id and released_at is null;

  update leads set status = 'submitted' where id = p_lead_id and status = 'locked';

  insert into lead_events (lead_id, event_type, actor, metadata)
  values (p_lead_id, 'lock_released', 'system', jsonb_build_object('reason', p_reason));
end;
$$;

-- ============================================================================
-- mark_lead_sold: called once payment (pay-per-lead charge or subscription
-- credit) is confirmed. Requires an active lock owned by the paying
-- facility, so a lead can't be marked sold to a buyer that never held the
-- exclusive lock.
-- ============================================================================
create or replace function mark_lead_sold(
  p_lead_id uuid,
  p_facility_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from lead_locks
    where lead_id = p_lead_id and facility_id = p_facility_id and released_at is null
  ) then
    raise exception 'facility % does not hold an active lock on lead %', p_facility_id, p_lead_id;
  end if;

  update leads set status = 'sold' where id = p_lead_id;

  insert into lead_events (lead_id, event_type, actor, metadata)
  values (p_lead_id, 'sold', 'system', jsonb_build_object('facility_id', p_facility_id));
end;
$$;
