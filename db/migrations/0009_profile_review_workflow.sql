BEGIN;
ALTER TABLE member_profile
  ADD COLUMN IF NOT EXISTS submitted_at timestamptz,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES app_user(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS review_note text;
CREATE TABLE IF NOT EXISTS profile_review_event (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES member_profile(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES app_user(id) ON DELETE SET NULL,
  action text NOT NULL CHECK (action IN ('submitted','approved','changes_requested','paused','rejected')),
  note text,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS profile_review_queue_idx
  ON member_profile(lifecycle_state, submitted_at DESC)
  WHERE lifecycle_state = 'under_review';
CREATE INDEX IF NOT EXISTS profile_review_event_profile_idx
  ON profile_review_event(profile_id, occurred_at DESC);
COMMIT;
