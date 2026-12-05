import { query } from "@/lib/server/db";
import { currentUser } from "@/lib/server/session";
import { jsonError, jsonOk } from "@/lib/server/http";
import { encryptTotpSecret, newTotpSecret } from "@/lib/server/admin-mfa";
export const runtime = "nodejs";
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return jsonError(401,"UNAUTHENTICATED","Sign in before configuring admin MFA.");
  const origin = request.headers.get("origin");
  const expected = process.env.APP_ORIGIN ?? new URL(request.url).origin;
  if (!origin || origin !== expected) return jsonError(403,"UNTRUSTED_ORIGIN","This request could not be verified.");
  const role = await query("SELECT 1 FROM admin_role_assignment WHERE user_id=$1 AND revoked_at IS NULL LIMIT 1",[user.id]);
  if (!role.rows.length) return jsonError(403,"FORBIDDEN","An administrator role is required.");
  const existing = await query("SELECT enabled_at FROM admin_mfa_factor WHERE user_id=$1",[user.id]);
  if (existing.rows[0]?.enabled_at) return jsonError(409,"MFA_ALREADY_ENABLED","Admin MFA is already enabled.");
  try {
    const secret = newTotpSecret();
    const encrypted = encryptTotpSecret(secret);
    await query(`INSERT INTO admin_mfa_factor(user_id,secret_ciphertext,secret_iv,secret_tag)
      VALUES($1,$2,$3,$4) ON CONFLICT(user_id) DO UPDATE SET secret_ciphertext=EXCLUDED.secret_ciphertext,
      secret_iv=EXCLUDED.secret_iv,secret_tag=EXCLUDED.secret_tag,enabled_at=NULL,updated_at=now()`,
      [user.id,encrypted.secret_ciphertext,encrypted.secret_iv,encrypted.secret_tag]);
    const label = encodeURIComponent(user.email);
    const issuer = encodeURIComponent("Vivaah AI Admin");
    return jsonOk({ secret, otpauthUri: `otpauth://totp/${issuer}:${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`, expiresInSeconds: 600 });
  } catch {
    return jsonError(503,"MFA_NOT_CONFIGURED","Admin MFA encryption is not configured.");
  }
}
