CREATE TABLE public.license_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  duration_days integer NOT NULL,
  expires_at timestamptz,
  used_at timestamptz,
  used_by uuid REFERENCES public.license_users(id) ON DELETE SET NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT license_keys_code_length_check CHECK (char_length(code) BETWEEN 8 AND 64),
  CONSTRAINT license_keys_duration_days_check CHECK (duration_days BETWEEN 1 AND 3650)
);

REVOKE ALL ON TABLE public.license_keys FROM anon, authenticated;
GRANT ALL ON TABLE public.license_keys TO service_role;

ALTER TABLE public.license_keys ENABLE ROW LEVEL SECURITY;

CREATE INDEX license_keys_created_at_id_idx ON public.license_keys (created_at DESC, id);
CREATE INDEX license_keys_used_by_idx ON public.license_keys (used_by);