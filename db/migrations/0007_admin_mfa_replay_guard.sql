BEGIN;
ALTER TABLE admin_mfa_factor
  ADD COLUMN IF NOT EXISTS last_used_counter bigint;
CREATE INDEX IF NOT EXISTS admin_mfa_lock_expiry_idx
  ON admin_mfa_factor(locked_until) WHERE locked_until IS NOT NULL;
COMMIT;
