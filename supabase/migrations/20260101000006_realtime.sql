-- Powers the "CEO-style" live lead feed on the owner dashboard. RLS still
-- applies to realtime delivery, so only admins (is_admin()) actually
-- receive these change events for the leads table.
alter publication supabase_realtime add table leads;
