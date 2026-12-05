BEGIN;
ALTER TABLE auth_session ADD COLUMN IF NOT EXISTS admin_mfa_verified_at timestamptz;
CREATE TABLE IF NOT EXISTS admin_mfa_factor (
  user_id uuid PRIMARY KEY REFERENCES app_user(id) ON DELETE CASCADE,
  secret_ciphertext text NOT NULL,
  secret_iv text NOT NULL,
  secret_tag text NOT NULL,
  enabled_at timestamptz,
  enrollment_expires_at timestamptz NOT NULL DEFAULT (now() + interval '10 minutes'),
  failed_attempts integer NOT NULL DEFAULT 0 CHECK (failed_attempts BETWEEN 0 AND 10),
  locked_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
