ALTER TABLE public.emergency_department_content
  ADD COLUMN occupied_beds integer NOT NULL DEFAULT 0
  CHECK (occupied_beds >= 0);
