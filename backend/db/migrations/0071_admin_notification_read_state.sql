CREATE TABLE public.admin_notification_read_states (
  admin_user_id uuid PRIMARY KEY REFERENCES public.admin_users(id) ON DELETE CASCADE,
  read_through timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.admin_notification_read_states ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.admin_notification_read_states FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.admin_notification_read_states TO service_role;

CREATE TRIGGER database_audit_row_change
  AFTER INSERT OR UPDATE OR DELETE ON public.admin_notification_read_states
  FOR EACH ROW EXECUTE FUNCTION public.audit_public_table_change();

CREATE OR REPLACE FUNCTION public.mark_admin_notifications_read(p_admin_user_id uuid)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  marked_at timestamptz := clock_timestamp();
  result_read_through timestamptz;
BEGIN
  INSERT INTO public.admin_notification_read_states AS state
    (admin_user_id, read_through, updated_at)
  VALUES (p_admin_user_id, marked_at, marked_at)
  ON CONFLICT (admin_user_id) DO UPDATE
    SET read_through = greatest(state.read_through, EXCLUDED.read_through),
        updated_at = EXCLUDED.updated_at
  RETURNING read_through INTO result_read_through;

  RETURN result_read_through;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.mark_admin_notifications_read(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_admin_notifications_read(uuid) TO service_role;
