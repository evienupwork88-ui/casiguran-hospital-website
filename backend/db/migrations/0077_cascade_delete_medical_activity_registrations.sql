ALTER TABLE public.medical_activity_registrations
  DROP CONSTRAINT IF EXISTS medical_activity_registrations_activity_id_fkey;

ALTER TABLE public.medical_activity_registrations
  ADD CONSTRAINT medical_activity_registrations_activity_id_fkey
  FOREIGN KEY (activity_id)
  REFERENCES public.medical_activities(id)
  ON DELETE CASCADE;
