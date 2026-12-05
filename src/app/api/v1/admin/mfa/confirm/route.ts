import { transaction } from "@/lib/server/db";
import { currentUser } from "@/lib/server/session";
import { jsonError, jsonOk, readJsonLimited } from "@/lib/server/http";
import { decryptTotpSecret, generateRecoveryCodes, hashRecoveryCode, totpCounterForCode } from "@/lib/server/admin-mfa";
import { hasTrustedOrigin } from "@/lib/server/origin";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) return jsonError(403, "UNTRUSTED_ORIGIN", "This request could not be verified.");
  const user = await currentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED", "Sign in before configuring admin MFA.");
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return jsonError(415, "UNSUPPORTED_MEDIA_TYPE", "Submit the request as JSON.");
  const parsed = await readJsonLimited<{code?:unknown}>(request, 1024);
  if (!parsed.ok) return jsonError(parsed.tooLarge ? 413 : 400, "INVALID_REQUEST", "Submit a valid verification code.");
  try {
    const recoveryCodes = generateRecoveryCodes();
    const outcome = await transaction(async client => {
      const result = await client.query<{
        secret_ciphertext:string; secret_iv:string; secret_tag:string; enabled_at:Date|null;
        enrollment_expires_at:Date; last_used_counter:string|null; locked_until:Date|null;
      }>(
        "SELECT secret_ciphertext,secret_iv,secret_tag,enabled_at,enrollment_expires_at,last_used_counter,locked_until FROM admin_mfa_factor WHERE user_id=$1 FOR UPDATE",
        [user.id],
      );
      const factor = result.rows[0];
      if (!factor || factor.enabled_at || new Date(factor.enrollment_expires_at).getTime() <= Date.now()) return { status: "expired" as const };
      if (factor.locked_until && new Date(factor.locked_until).getTime() > Date.now()) return { status: "locked" as const };
      const counter = totpCounterForCode(decryptTotpSecret(factor), parsed.value.code);
      if (counter === null) {
        await client.query(
          \`UPDATE admin_mfa_factor SET failed_attempts=CASE WHEN locked_until IS NOT NULL AND locked_until<=now() THEN 1 ELSE LEAST(failed_attempts+1,10) END,
            locked_until=CASE WHEN (CASE WHEN locked_until IS NOT NULL AND locked_until<=now() THEN 1 ELSE failed_attempts+1 END)>=5 THEN now()+interval '10 minutes' ELSE NULL END,
            updated_at=now() WHERE user_id=$1\`,
          [user.id],
        );
        return { status: "invalid" as const };
      }
      if (factor.last_used_counter !== null && BigInt(factor.last_used_counter) >= BigInt(counter)) return { status: "replayed" as const };
      await client.query(
        "UPDATE admin_mfa_factor SET enabled_at=now(),last_used_counter=$2,failed_attempts=0,locked_until=NULL,updated_at=now() WHERE user_id=$1",
        [user.id, counter],
      );
      for (const code of recoveryCodes) {
        await client.query("INSERT INTO admin_mfa_recovery_code(user_id,code_hash) VALUES($1,$2)", [user.id, hashRecoveryCode(code)]);
      }
      return { status: "enabled" as const };
    });
    if (outcome.status === "expired") return jsonError(409, "MFA_ENROLLMENT_EXPIRED", "Start a new MFA enrollment.");
    if (outcome.status === "locked") return jsonError(429, "MFA_TEMPORARILY_LOCKED", "Too many attempts. Try again in 10 minutes.");
    if (outcome.status === "invalid") return jsonError(400, "INVALID_MFA_CODE", "The authenticator code is invalid.");
    if (outcome.status === "replayed") return jsonError(409, "MFA_CODE_REPLAYED", "Use a fresh authenticator code or restart enrollment.");
    return jsonOk({ enabled: true, recoveryCodes, recoveryCodesWarning: "Save these codes securely now. They are shown once and cannot be retrieved later." });
  } catch {
    return jsonError(503, "MFA_UNAVAILABLE", "MFA verification is temporarily unavailable.");
  }
}
