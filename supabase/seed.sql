-- Sample facilities for local development. Not run in production.
insert into facilities (name, facility_type, price_tier, service_states, service_zips, capacity_available, pay_per_lead_rate_cents, contact_email, active)
values
  ('Willow Creek Assisted Living', 'assisted_living', 'standard', array['CA'], array['94110','94103','94107'], 5, 8000, 'leads@willowcreek.example', true),
  ('Sunrise Memory Care', 'memory_care', 'premium', array['CA'], array['94110','94015'], 3, 15000, 'leads@sunrisememory.example', true),
  ('HomeHeart Care Services', 'home_care', 'budget', array['CA','NV'], array[]::text[], 10, 4000, 'leads@homeheart.example', true);

-- To grant yourself owner-console access after signing up an account via
-- /admin/login's underlying auth user (create one first via the Supabase
-- dashboard or /facility/signup, then run):
--   insert into admin_users (user_id) values ('<your-auth-user-uuid>');
