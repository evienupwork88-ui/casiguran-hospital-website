ALTER TABLE public.sessions
  ADD COLUMN IF NOT EXISTS last_activity_at timestamptz NOT NULL DEFAULT now();

COMMENT ON COLUMN public.sessions.last_activity_at IS
  'Last explicit user activity used to enforce the Admin session idle timeout.';
