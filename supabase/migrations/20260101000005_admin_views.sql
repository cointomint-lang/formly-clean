-- ============================================================================
-- Aggregate views backing the owner/CEO dashboard. Views inherit RLS from
-- their underlying tables only for tables queried with the caller's
-- privileges; since these are meant for admins we gate them explicitly with
-- is_admin() via security_barrier + a policy-free but admin-checked
-- SECURITY INVOKER read path is not enough (views don't have their own RLS),
-- so we enforce is_admin() inside each view's WHERE clause instead.
-- ============================================================================

create view admin_facility_performance as
select
  f.id as facility_id,
  f.name,
  f.facility_type,
  f.active,
  count(ll.id) filter (where ll.released_at is null) as leads_assigned,
  count(l.id) filter (where l.status = 'sold') as leads_sold,
  count(l.id) filter (where l.status = 'sold')::numeric
    / nullif(count(ll.id) filter (where ll.released_at is null), 0) as close_rate,
  coalesce(sum(t.amount_cents) filter (where t.status = 'succeeded'), 0) as revenue_cents
from facilities f
left join lead_locks ll on ll.facility_id = f.id
left join leads l on l.id = ll.lead_id
left join transactions t on t.facility_id = f.id
where is_admin()
group by f.id, f.name, f.facility_type, f.active;

create view admin_revenue_daily as
select
  date_trunc('day', t.created_at) as day,
  sum(t.amount_cents) filter (where t.status = 'succeeded') as revenue_cents,
  count(*) filter (where t.status = 'succeeded') as transactions_count
from transactions t
where is_admin()
group by 1
order by 1 desc;

create view admin_lead_funnel as
select
  status,
  count(*) as lead_count
from leads
where is_admin()
group by status;

create view admin_system_health as
select
  (select count(*) from leads where status = 'submitted') as leads_awaiting_routing,
  (select count(*) from leads where status = 'locked') as leads_locked_unpaid,
  (select count(*) from leads where created_at > now() - interval '24 hours') as leads_last_24h,
  (select count(*) from lead_locks where released_at is null and expires_at < now()) as locks_overdue,
  (select count(*) from facilities where active) as active_facilities
where is_admin();
