CREATE TABLE public.emergency_department_occupancy_sync (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  occupied_beds integer NOT NULL CHECK (occupied_beds >= 0),
  synced_at timestamptz NOT NULL
);

ALTER TABLE public.emergency_department_occupancy_sync ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.emergency_department_occupancy_sync FROM anon, authenticated;
GRANT ALL ON TABLE public.emergency_department_occupancy_sync TO service_role;

COMMENT ON TABLE public.emergency_department_occupancy_sync IS
  'Stores only the latest de-identified Emergency Department occupancy count received from the private Google Sheets integration.';
