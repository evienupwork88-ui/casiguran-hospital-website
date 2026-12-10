CREATE TABLE IF NOT EXISTS public.medical_activity_retention_policy (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  retention_days integer CHECK (retention_days BETWEEN 1 AND 3650),
  approved_by uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,
  approved_at timestamptz,
  CHECK ((retention_days IS NULL) = (approved_at IS NULL))
);

INSERT INTO public.medical_activity_retention_policy (singleton, retention_days)
VALUES (true, NULL)
ON CONFLICT (singleton) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.medical_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  description text NOT NULL CHECK (length(description) BETWEEN 1 AND 5000),
  assigned_specialist text,
  activity_date date NOT NULL,
  capacity integer NOT NULL CHECK (capacity >= 0),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  registration_open boolean NOT NULL DEFAULT false,
  registration_opens_at timestamptz,
  registration_closes_at timestamptz,
  include_follow_ups_in_capacity boolean NOT NULL DEFAULT false,
  queue_management_enabled boolean NOT NULL DEFAULT false,
  created_by uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (registration_closes_at IS NULL OR registration_opens_at IS NULL OR registration_closes_at > registration_opens_at)
);

CREATE INDEX IF NOT EXISTS medical_activities_public_idx
  ON public.medical_activities (activity_date)
  WHERE status = 'published';

CREATE TABLE IF NOT EXISTS public.medical_activity_registrations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  activity_id uuid NOT NULL REFERENCES public.medical_activities(id) ON DELETE RESTRICT,
  participant_type text NOT NULL CHECK (participant_type IN ('new_online', 'hospital_follow_up')),
  status text NOT NULL CHECK (status IN ('pending_verification', 'approved', 'declined', 'cancelled')),
  reference_hash text UNIQUE,
  reference_ciphertext text,
  full_name_ciphertext text NOT NULL,
  date_of_birth_ciphertext text NOT NULL,
  sex_ciphertext text NOT NULL,
  address_ciphertext text NOT NULL,
  contact_number_ciphertext text NOT NULL,
  email_ciphertext text,
  email_consent boolean NOT NULL DEFAULT false,
  reason_ciphertext text,
  medical_concern_ciphertext text,
  search_tokens text[] NOT NULL DEFAULT '{}',
  duplicate_fingerprint text,
  duplicate_tokens text[] NOT NULL DEFAULT '{}',
  eligibility_confirmed boolean NOT NULL DEFAULT false,
  privacy_acknowledged boolean NOT NULL DEFAULT false,
  decline_reason text,
  administrative_remarks text,
  reviewed_by uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  added_by uuid REFERENCES public.admin_users(id) ON DELETE SET NULL,
  attendance_status text NOT NULL DEFAULT 'not_marked'
    CHECK (attendance_status IN ('not_marked', 'arrived', 'attended', 'absent')),
  attendance_at timestamptz,
  queue_number integer CHECK (queue_number IS NULL OR queue_number > 0),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (participant_type = 'new_online'
      AND reference_hash IS NOT NULL
      AND reference_ciphertext IS NOT NULL
      AND eligibility_confirmed
      AND privacy_acknowledged
      AND added_by IS NULL)
    OR
    (participant_type = 'hospital_follow_up'
      AND reference_hash IS NULL
      AND reference_ciphertext IS NULL
      AND status = 'approved'
      AND added_by IS NOT NULL)
  ),
  CHECK ((email_ciphertext IS NULL AND NOT email_consent) OR email_ciphertext IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS medical_activity_registrations_activity_status_idx
  ON public.medical_activity_registrations (activity_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS medical_activity_registrations_reference_hash_idx
  ON public.medical_activity_registrations (reference_hash)
  WHERE reference_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS medical_activity_registrations_search_tokens_idx
  ON public.medical_activity_registrations USING gin (search_tokens);
CREATE INDEX IF NOT EXISTS medical_activity_registrations_duplicate_tokens_idx
  ON public.medical_activity_registrations USING gin (duplicate_tokens);
CREATE INDEX IF NOT EXISTS medical_activity_registrations_expiration_idx
  ON public.medical_activity_registrations (expires_at);

CREATE TABLE IF NOT EXISTS public.medical_activity_audit_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  registration_id uuid,
  activity_id uuid,
  actor_id uuid,
  action text NOT NULL CHECK (action IN (
    'registration_submitted', 'registration_approved', 'registration_declined',
    'registration_cancelled', 'follow_up_added', 'attendance_updated'
  )),
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS medical_activity_audit_events_activity_idx
  ON public.medical_activity_audit_events (activity_id, occurred_at DESC);

CREATE OR REPLACE FUNCTION public.audit_medical_activity_registration()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  action_name text;
  actor uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    action_name := CASE WHEN NEW.participant_type = 'hospital_follow_up'
      THEN 'follow_up_added' ELSE 'registration_submitted' END;
    actor := NEW.added_by;
  ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
    action_name := CASE NEW.status
      WHEN 'approved' THEN 'registration_approved'
      WHEN 'declined' THEN 'registration_declined'
      WHEN 'cancelled' THEN 'registration_cancelled'
      ELSE NULL
    END;
    actor := NEW.reviewed_by;
  ELSIF OLD.attendance_status IS DISTINCT FROM NEW.attendance_status THEN
    action_name := 'attendance_updated';
    actor := NEW.reviewed_by;
  END IF;

  IF action_name IS NOT NULL THEN
    INSERT INTO public.medical_activity_audit_events (registration_id, activity_id, actor_id, action)
    VALUES (NEW.id, NEW.activity_id, actor, action_name);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS medical_activity_registrations_audit ON public.medical_activity_registrations;
CREATE TRIGGER medical_activity_registrations_audit
  AFTER INSERT OR UPDATE ON public.medical_activity_registrations
  FOR EACH ROW EXECUTE FUNCTION public.audit_medical_activity_registration();

CREATE OR REPLACE FUNCTION public.guard_follow_up_capacity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  activity_row public.medical_activities%ROWTYPE;
  approved_count integer;
BEGIN
  IF NEW.participant_type <> 'hospital_follow_up' THEN
    RETURN NEW;
  END IF;

  SELECT * INTO activity_row
  FROM public.medical_activities
  WHERE id = NEW.activity_id
  FOR UPDATE;

  IF activity_row.include_follow_ups_in_capacity THEN
    SELECT count(*)::integer INTO approved_count
    FROM public.medical_activity_registrations
    WHERE activity_id = NEW.activity_id
      AND status = 'approved'
      AND expires_at > now()
      AND (participant_type = 'new_online' OR activity_row.include_follow_ups_in_capacity);
    IF approved_count >= activity_row.capacity THEN
      RAISE EXCEPTION 'Activity capacity is full'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER medical_activity_follow_up_capacity_guard
  BEFORE INSERT ON public.medical_activity_registrations
  FOR EACH ROW EXECUTE FUNCTION public.guard_follow_up_capacity();

CREATE OR REPLACE FUNCTION public.approve_medical_activity_registration(
  p_registration_id uuid,
  p_actor_id uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  registration_row public.medical_activity_registrations%ROWTYPE;
  activity_row public.medical_activities%ROWTYPE;
  approved_count integer;
BEGIN
  SELECT * INTO registration_row
  FROM public.medical_activity_registrations
  WHERE id = p_registration_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Registration not found' USING ERRCODE = 'P0002';
  END IF;
  IF registration_row.status <> 'pending_verification' THEN
    RAISE EXCEPTION 'Registration is no longer pending' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO activity_row
  FROM public.medical_activities
  WHERE id = registration_row.activity_id
  FOR UPDATE;

  SELECT count(*)::integer INTO approved_count
  FROM public.medical_activity_registrations
  WHERE activity_id = activity_row.id
    AND status = 'approved'
    AND expires_at > now()
    AND (
      participant_type = 'new_online'
      OR activity_row.include_follow_ups_in_capacity
    );

  IF approved_count >= activity_row.capacity THEN
    RAISE EXCEPTION 'Activity capacity is full' USING ERRCODE = '23514';
  END IF;

  UPDATE public.medical_activity_registrations
  SET status = 'approved',
      reviewed_by = p_actor_id,
      reviewed_at = now(),
      updated_at = now()
  WHERE id = registration_row.id;

  RETURN 'approved';
END;
$$;

CREATE OR REPLACE FUNCTION public.purge_expired_medical_activity_registrations()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  deleted_count integer;
BEGIN
  UPDATE public.medical_activity_audit_events
  SET registration_id = NULL
  WHERE registration_id IN (
    SELECT id FROM public.medical_activity_registrations WHERE expires_at <= now()
  );
  DELETE FROM public.medical_activity_registrations
  WHERE expires_at <= now();
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.prevent_medical_activity_capacity_reduction()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
DECLARE
  approved_count integer;
BEGIN
  IF NEW.capacity < OLD.capacity
    OR (NEW.include_follow_ups_in_capacity AND NOT OLD.include_follow_ups_in_capacity)
  THEN
    SELECT count(*)::integer INTO approved_count
    FROM public.medical_activity_registrations
    WHERE activity_id = OLD.id
      AND status = 'approved'
      AND expires_at > now()
      AND (
        participant_type = 'new_online'
        OR NEW.include_follow_ups_in_capacity
      );
    IF NEW.capacity < approved_count THEN
      RAISE EXCEPTION 'Capacity cannot be lower than the number of confirmed registrations'
        USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER medical_activities_capacity_guard
  BEFORE UPDATE OF capacity, include_follow_ups_in_capacity ON public.medical_activities
  FOR EACH ROW EXECUTE FUNCTION public.prevent_medical_activity_capacity_reduction();

CREATE OR REPLACE FUNCTION public.prevent_medical_activity_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, public
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
    AND OLD.registration_id IS NOT NULL
    AND NEW.registration_id IS NULL
    AND (to_jsonb(OLD) - 'registration_id') = (to_jsonb(NEW) - 'registration_id')
  THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'Medical activity audit history is append-only.'
    USING ERRCODE = '42501';
END;
$$;

CREATE TRIGGER medical_activity_audit_prevent_row_mutation
  BEFORE UPDATE OR DELETE ON public.medical_activity_audit_events
  FOR EACH ROW EXECUTE FUNCTION public.prevent_medical_activity_audit_mutation();

CREATE TRIGGER medical_activity_audit_prevent_truncate
  BEFORE TRUNCATE ON public.medical_activity_audit_events
  FOR EACH STATEMENT EXECUTE FUNCTION public.prevent_medical_activity_audit_mutation();

ALTER TABLE public.medical_activity_retention_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medical_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medical_activity_registrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medical_activity_audit_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.medical_activity_retention_policy FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.medical_activities FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.medical_activity_registrations FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.medical_activity_audit_events FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.medical_activity_retention_policy TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.medical_activities TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.medical_activity_registrations TO service_role;
GRANT SELECT, INSERT ON public.medical_activity_audit_events TO service_role;
GRANT EXECUTE ON FUNCTION public.approve_medical_activity_registration(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.purge_expired_medical_activity_registrations() TO service_role;
REVOKE EXECUTE ON FUNCTION public.approve_medical_activity_registration(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.purge_expired_medical_activity_registrations() FROM PUBLIC, anon, authenticated;
