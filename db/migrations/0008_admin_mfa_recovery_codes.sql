BEGIN;
CREATE TABLE IF NOT EXISTS admin_mfa_recovery_code (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  code_hash bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  used_at timestamptz,
  UNIQUE(user_id, code_hash)
);
CREATE INDEX IF NOT EXISTS admin_mfa_recovery_unused_idx
  ON admin_mfa_recovery_code(user_id, created_at)
  WHERE used_at IS NULL;
COMMIT;
