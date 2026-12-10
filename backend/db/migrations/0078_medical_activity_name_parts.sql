ALTER TABLE public.medical_activity_registrations
  ADD COLUMN IF NOT EXISTS first_name_ciphertext text,
  ADD COLUMN IF NOT EXISTS middle_name_ciphertext text,
  ADD COLUMN IF NOT EXISTS last_name_ciphertext text,
  ADD COLUMN IF NOT EXISTS name_extension_ciphertext text;

ALTER TABLE public.medical_activity_registrations
  ALTER COLUMN full_name_ciphertext DROP NOT NULL;
