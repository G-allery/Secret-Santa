-- Secret Santa Multi-Event Platform Schema (PostgreSQL / Supabase)
-- Strict multi-event isolation, atomic draws, hashed one-time invitation tokens,
-- scheduled reveals, and audit logging.

-- 1. Users (Global Owner and Event Administrators)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('global_owner', 'event_admin')),
  password_hash TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  supabase_auth_id UUID UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Platform Settings (Owner-controlled configuration & hashed lookup credential)
CREATE TABLE IF NOT EXISTS platform_settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Events
CREATE TABLE IF NOT EXISTS events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  exchange_at TIMESTAMPTZ NOT NULL,
  reveal_at TIMESTAMPTZ NOT NULL,
  timezone TEXT NOT NULL DEFAULT 'Africa/Cairo',
  gift_budget NUMERIC(12, 2),
  currency TEXT NOT NULL DEFAULT 'EGP',
  image_url TEXT,
  status TEXT NOT NULL DEFAULT 'registration_open'
    CHECK (status IN ('draft', 'registration_open', 'registration_closed', 'drawn', 'revealed', 'completed')),
  registration_open BOOLEAN NOT NULL DEFAULT TRUE,
  prevent_mutual_exchanges BOOLEAN NOT NULL DEFAULT FALSE,
  excluded_pairs JSONB NOT NULL DEFAULT '[]'::jsonb,
  registration_settings JSONB NOT NULL DEFAULT '{"allowDuplicateClarification": true}'::jsonb,
  revealed_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_status ON events(status);
CREATE INDEX IF NOT EXISTS idx_events_reveal_at ON events(reveal_at);

-- 4. Event Administrators (Event-scoped authorization)
CREATE TABLE IF NOT EXISTS event_admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_event_admins_user_id ON event_admins(user_id);

-- 5. Participants (Optional reusable participant identity profiles)
CREATE TABLE IF NOT EXISTS participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  full_name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Event Participants (Strictly isolated membership per event)
CREATE TABLE IF NOT EXISTS event_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  participant_id UUID REFERENCES participants(id) ON DELETE SET NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  display_name TEXT NOT NULL,
  normalized_name TEXT NOT NULL,
  clarification_note TEXT,
  duplicate_flagged BOOLEAN NOT NULL DEFAULT FALSE,
  source TEXT NOT NULL DEFAULT 'self_registered'
    CHECK (source IN ('self_registered', 'admin_added')),
  client_fingerprint TEXT,
  registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_event_participants_event_id ON event_participants(event_id);
CREATE INDEX IF NOT EXISTS idx_event_participants_norm ON event_participants(event_id, normalized_name);

-- 7. Draw Runs (Initial draw and redraw history per event)
CREATE TABLE IF NOT EXISTS draw_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  draw_number INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'retired')),
  restrictions_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  retired_at TIMESTAMPTZ,
  UNIQUE (event_id, draw_number)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_draw_runs_one_active_per_event
  ON draw_runs(event_id) WHERE status = 'active';

-- 8. Assignments (Giver -> Recipient within a specific event and draw run)
CREATE TABLE IF NOT EXISTS assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  draw_run_id UUID NOT NULL REFERENCES draw_runs(id) ON DELETE CASCADE,
  giver_participant_id UUID NOT NULL REFERENCES event_participants(id) ON DELETE CASCADE,
  recipient_participant_id UUID NOT NULL REFERENCES event_participants(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (giver_participant_id <> recipient_participant_id),
  UNIQUE (draw_run_id, giver_participant_id),
  UNIQUE (draw_run_id, recipient_participant_id)
);

CREATE INDEX IF NOT EXISTS idx_assignments_event_draw ON assignments(event_id, draw_run_id);

-- 9. Invitation Tokens (Hashed one-time private tokens)
CREATE TABLE IF NOT EXISTS invitation_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  draw_run_id UUID NOT NULL REFERENCES draw_runs(id) ON DELETE CASCADE,
  event_participant_id UUID NOT NULL REFERENCES event_participants(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  encrypted_token TEXT,
  session_token_hash TEXT,
  redeemed_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_invitation_tokens_event_draw ON invitation_tokens(event_id, draw_run_id);
CREATE INDEX IF NOT EXISTS idx_invitation_tokens_participant ON invitation_tokens(event_participant_id);

-- 10. Admin Audit Logs
CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID REFERENCES events(id) ON DELETE CASCADE,
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_event ON admin_audit_logs(event_id, created_at DESC);

-- 11. Reveal Jobs (Scheduled automatic reveal operations)
CREATE TABLE IF NOT EXISTS reveal_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL UNIQUE REFERENCES events(id) ON DELETE CASCADE,
  scheduled_for TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'published', 'failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  last_error TEXT,
  next_retry_at TIMESTAMPTZ,
  executed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reveal_jobs_due ON reveal_jobs(status, scheduled_for);

-- 12. Event History (Completed & revealed snapshots)
CREATE TABLE IF NOT EXISTS event_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  snapshot JSONB NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_event_history_event ON event_history(event_id, recorded_at DESC);

-- 13. Rate Limits (Server-side rate limiting for password verification & sensitive actions)
CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  blocked_until TIMESTAMPTZ
);

-- 14. Participant Notifications (Assignment change / readiness notices without revealing recipients)
CREATE TABLE IF NOT EXISTS participant_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  event_participant_id UUID NOT NULL REFERENCES event_participants(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('assignment_changed', 'assignment_ready')),
  message_ar TEXT NOT NULL,
  message_en TEXT NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_participant_notifications_participant
  ON participant_notifications(event_id, event_participant_id, created_at DESC);

-- 15. Guessing Tokens (Private per-participant link to guess who their Secret Santa is)
CREATE TABLE IF NOT EXISTS guessing_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  event_participant_id UUID NOT NULL REFERENCES event_participants(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  encrypted_token TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, event_participant_id)
);

CREATE INDEX IF NOT EXISTS idx_guessing_tokens_event ON guessing_tokens(event_id);

-- 16. Participant Guesses (Strictly one guess per participant per event, separate from assignments)
CREATE TABLE IF NOT EXISTS participant_guesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  guesser_participant_id UUID NOT NULL REFERENCES event_participants(id) ON DELETE CASCADE,
  guessed_santa_participant_id UUID NOT NULL REFERENCES event_participants(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (guesser_participant_id <> guessed_santa_participant_id),
  UNIQUE (event_id, guesser_participant_id)
);

CREATE INDEX IF NOT EXISTS idx_participant_guesses_event ON participant_guesses(event_id);
