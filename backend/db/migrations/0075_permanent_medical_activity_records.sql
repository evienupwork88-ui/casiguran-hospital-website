-- Preserve every medical activity registration permanently.
UPDATE public.medical_activity_registrations
SET expires_at = 'infinity'::timestamptz;

CREATE OR REPLACE FUNCTION public.keep_medical_activity_registrations_permanently()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  NEW.expires_at := 'infinity'::timestamptz;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS medical_activity_permanent_retention
  ON public.medical_activity_registrations;
CREATE TRIGGER medical_activity_permanent_retention
  BEFORE INSERT OR UPDATE ON public.medical_activity_registrations
  FOR EACH ROW EXECUTE FUNCTION public.keep_medical_activity_registrations_permanently();

-- Keep this RPC as a no-op so older running API instances cannot purge records.
CREATE OR REPLACE FUNCTION public.purge_expired_medical_activity_registrations()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
BEGIN
  RETURN 0;
END;
$$;

COMMENT ON COLUMN public.medical_activity_registrations.expires_at
  IS 'Set to PostgreSQL infinity; medical activity registration records do not expire.';
COMMENT ON TABLE public.medical_activity_retention_policy
  IS 'Legacy table retained for compatibility. Medical activity registration retention is permanent; this policy is no longer read.';
