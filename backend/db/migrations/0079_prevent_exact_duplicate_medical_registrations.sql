DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.medical_activity_registrations
    WHERE duplicate_fingerprint IS NOT NULL
      AND status IN ('pending_verification', 'approved')
    GROUP BY activity_id, duplicate_fingerprint
    HAVING count(*) > 1
  ) THEN
    RAISE EXCEPTION 'Resolve existing exact duplicate pending/approved medical registrations before applying migration 0079.';
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS medical_activity_registrations_active_duplicate_idx
  ON public.medical_activity_registrations (activity_id, duplicate_fingerprint)
  WHERE duplicate_fingerprint IS NOT NULL
    AND status IN ('pending_verification', 'approved');
