-- Admin RBAC and auditable moderation workflow. Apply after 0004_member_safety.sql.
BEGIN;

CREATE TABLE IF NOT EXISTS admin_role_assignment (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('super_admin', 'moderator', 'support')),
  granted_by uuid REFERENCES app_user(id) ON DELETE SET NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 10 AND 500),
  CHECK (revoked_at IS NULL OR revoked_at >= granted_at)
);
CREATE UNIQUE INDEX IF NOT EXISTS admin_role_one_active_idx
  ON admin_role_assignment(user_id, role) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS admin_role_user_active_idx
  ON admin_role_assignment(user_id, role) WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS admin_audit_event (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES app_user(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN (
    'report_viewed', 'report_assigned', 'report_status_changed',
    'report_resolved', 'report_rejected', 'role_granted', 'role_revoked'
  )),
  resource_type text NOT NULL,
  resource_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS admin_audit_actor_idx
  ON admin_audit_event(actor_user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS admin_audit_resource_idx
  ON admin_audit_event(resource_type, resource_id, occurred_at DESC);

COMMIT;

-- Bootstrap is deliberately a separate, operator-controlled action.
-- After verifying the target account's email out-of-band, run:
-- INSERT INTO admin_role_assignment(user_id, role, granted_by, reason)
-- SELECT id, 'super_admin', id, 'Initial verified platform owner bootstrap'
-- FROM app_user WHERE lower(email) = lower('REPLACE_WITH_VERIFIED_ADMIN_EMAIL');
-- Verify exactly one row was inserted. Never expose role assignment via public APIs.
