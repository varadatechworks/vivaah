BEGIN;
ALTER TABLE auth_session ADD COLUMN IF NOT EXISTS admin_mfa_verified_at timestamptz;
CREATE TABLE IF NOT EXISTS admin_mfa_factor (
  user_id uuid PRIMARY KEY REFERENCES app_user(id) ON DELETE CASCADE,
  secret_ciphertext text NOT NULL,
  secret_iv text NOT NULL,
  secret_tag text NOT NULL,
  enabled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
