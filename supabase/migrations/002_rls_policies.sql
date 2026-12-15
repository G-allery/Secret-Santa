-- Supabase Row Level Security Policies
-- Apply on Supabase PostgreSQL deployments (requires Supabase auth schema).

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE events ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE draw_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitation_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE reveal_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION is_global_owner() RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM users
    WHERE supabase_auth_id = auth.uid()
      AND role = 'global_owner'
      AND is_active = TRUE
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

CREATE OR REPLACE FUNCTION is_event_admin(target_event_id UUID) RETURNS BOOLEAN AS $$
  SELECT is_global_owner() OR EXISTS (
    SELECT 1
    FROM event_admins ea
    JOIN users u ON u.id = ea.user_id
    WHERE ea.event_id = target_event_id
      AND u.supabase_auth_id = auth.uid()
      AND u.is_active = TRUE
  );
$$ LANGUAGE sql STABLE SECURITY DEFINER;

DROP POLICY IF EXISTS events_admin_select ON events;
CREATE POLICY events_admin_select ON events
  FOR SELECT USING (is_event_admin(id));

DROP POLICY IF EXISTS event_admins_select ON event_admins;
CREATE POLICY event_admins_select ON event_admins
  FOR SELECT USING (is_event_admin(event_id));

DROP POLICY IF EXISTS event_participants_admin_all ON event_participants;
CREATE POLICY event_participants_admin_all ON event_participants
  FOR ALL USING (is_event_admin(event_id));

DROP POLICY IF EXISTS draw_runs_admin_select ON draw_runs;
CREATE POLICY draw_runs_admin_select ON draw_runs
  FOR SELECT USING (is_event_admin(event_id));

DROP POLICY IF EXISTS assignments_admin_select ON assignments;
CREATE POLICY assignments_admin_select ON assignments
  FOR SELECT USING (is_event_admin(event_id));

DROP POLICY IF EXISTS invitation_tokens_admin_select ON invitation_tokens;
CREATE POLICY invitation_tokens_admin_select ON invitation_tokens
  FOR SELECT USING (is_event_admin(event_id));

DROP POLICY IF EXISTS audit_logs_admin_select ON admin_audit_logs;
CREATE POLICY audit_logs_admin_select ON admin_audit_logs
  FOR SELECT USING (event_id IS NOT NULL AND is_event_admin(event_id));

DROP POLICY IF EXISTS reveal_jobs_admin_select ON reveal_jobs;
CREATE POLICY reveal_jobs_admin_select ON reveal_jobs
  FOR SELECT USING (is_event_admin(event_id));

DROP POLICY IF EXISTS event_history_admin_select ON event_history;
CREATE POLICY event_history_admin_select ON event_history
  FOR SELECT USING (is_event_admin(event_id));
