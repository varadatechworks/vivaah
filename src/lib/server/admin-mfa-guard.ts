import { query } from "@/lib/server/db";

export async function isMfaLocked(userId: string): Promise<boolean> {
  const result = await query<{ locked: boolean }>(
    "SELECT locked_until IS NOT NULL AND locked_until > now() AS locked FROM admin_mfa_factor WHERE user_id=$1",
    [userId],
  );
  return result.rows[0]?.locked ?? true;
}

export async function recordMfaFailure(userId: string): Promise<void> {
  await query(
    \`UPDATE admin_mfa_factor
        SET failed_attempts = CASE
              WHEN locked_until IS NOT NULL AND locked_until <= now() THEN 1
              ELSE LEAST(failed_attempts + 1, 10)
            END,
            locked_until = CASE
              WHEN (CASE WHEN locked_until IS NOT NULL AND locked_until <= now() THEN 1 ELSE failed_attempts + 1 END) >= 5
                THEN now() + interval '10 minutes'
              ELSE NULL
            END,
            updated_at = now()
      WHERE user_id = $1\`,
    [userId],
  );
}
