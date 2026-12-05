import { query } from "@/lib/server/db";
import { cookies } from "next/headers";
import { hashSessionToken } from "@/lib/server/security";
import { currentUser } from "@/lib/server/session";
import { jsonError, jsonOk } from "@/lib/server/http";
import { encryptTotpSecret, newTotpSecret } from "@/lib/server/admin-mfa";
import { hasTrustedOrigin } from "@/lib/server/origin";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) return jsonError(403, "UNTRUSTED_ORIGIN", "This request could not be verified.");
  const user = await currentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED", "Sign in before configuring admin MFA.");
  const token = (await cookies()).get("vivaah_session")?.value;
  if (!token) return jsonError(401, "UNAUTHENTICATED", "Sign in first.");
  const role = await query("SELECT 1 FROM admin_role_assignment WHERE user_id=$1 AND revoked_at IS NULL LIMIT 1", [user.id]);
  if (!role.rows.length) return jsonError(403, "FORBIDDEN", "An administrator role is required.");
  const freshSession = await query(
    "SELECT 1 FROM auth_session WHERE token_hash=$1 AND user_id=$2 AND revoked_at IS NULL AND expires_at>now() AND created_at>now()-interval '15 minutes'",
    [hashSessionToken(token), user.id],
  );
  if (!freshSession.rows.length) return jsonError(403, "FRESH_SIGN_IN_REQUIRED", "Sign in again before enrolling administrator MFA.");
  const existing = await query<{ enabled_at: Date | null; enrollment_expires_at: Date }>("SELECT enabled_at,enrollment_expires_at FROM admin_mfa_factor WHERE user_id=$1", [user.id]);
  if (existing.rows[0]?.enabled_at) return jsonError(409, "MFA_ALREADY_ENABLED", "Admin MFA is already enabled.");
  if (existing.rows[0] && new Date(existing.rows[0].enrollment_expires_at).getTime() > Date.now()) {
    return jsonError(409, "MFA_ENROLLMENT_IN_PROGRESS", "Complete or wait for the current MFA enrollment to expire.");
  }
  try {
    const secret = newTotpSecret(), encrypted = encryptTotpSecret(secret);
    await query(`INSERT INTO admin_mfa_factor(user_id,secret_ciphertext,secret_iv,secret_tag,enrollment_expires_at,failed_attempts,locked_until,last_used_counter)
      VALUES($1,$2,$3,$4,now()+interval '10 minutes',0,NULL,NULL)
      ON CONFLICT(user_id) DO UPDATE SET secret_ciphertext=EXCLUDED.secret_ciphertext,
      secret_iv=EXCLUDED.secret_iv,secret_tag=EXCLUDED.secret_tag,enabled_at=NULL,
      enrollment_expires_at=EXCLUDED.enrollment_expires_at,failed_attempts=0,locked_until=NULL,last_used_counter=NULL,updated_at=now()`,
      [user.id, encrypted.secret_ciphertext, encrypted.secret_iv, encrypted.secret_tag]);
    const label = encodeURIComponent(user.email), issuer = encodeURIComponent("Vivaah AI Admin");
    return jsonOk({ secret, otpauthUri: `otpauth://totp/${issuer}:${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`, expiresInSeconds: 600 });
  } catch {
    return jsonError(503, "MFA_NOT_CONFIGURED", "Admin MFA encryption is not configured.");
  }
}
