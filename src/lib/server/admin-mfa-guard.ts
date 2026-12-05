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
    `UPDATE admin_mfa_factor
        SET failed_attempts = LEAST(failed_attempts + 1, 10),
            locked_until = CASE WHEN failed_attempts + 1 >= 5 THEN now() + interval '10 minutes' ELSE locked_until END,
            updated_at = now()
      WHERE user_id = $1`,
    [userId],
  );
}
