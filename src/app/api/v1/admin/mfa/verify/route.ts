import { cookies } from "next/headers";
import { transaction } from "@/lib/server/db";
import { currentUser } from "@/lib/server/session";
import { hashSessionToken } from "@/lib/server/security";
import { decryptTotpSecret, hashRecoveryCode, totpCounterForCode } from "@/lib/server/admin-mfa";
import { jsonError, jsonOk, readJsonLimited } from "@/lib/server/http";
import { hasTrustedOrigin } from "@/lib/server/origin";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) return jsonError(403, "UNTRUSTED_ORIGIN", "This request could not be verified.");
  const user = await currentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED", "Sign in first.");
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return jsonError(415, "UNSUPPORTED_MEDIA_TYPE", "Submit the request as JSON.");
  const parsed = await readJsonLimited<{code?:unknown}>(request, 1024);
  if (!parsed.ok) return jsonError(parsed.tooLarge ? 413 : 400, "INVALID_REQUEST", "Submit a valid verification code.");
  const token = (await cookies()).get("vivaah_session")?.value;
  if (!token) return jsonError(401, "UNAUTHENTICATED", "Sign in first.");
  try {
    const outcome = await transaction(async client => {
      const locked = await client.query<{
        secret_ciphertext:string; secret_iv:string; secret_tag:string;
        last_used_counter:string|null; locked_until:Date|null;
      }>(
        "SELECT secret_ciphertext,secret_iv,secret_tag,last_used_counter,locked_until FROM admin_mfa_factor WHERE user_id=$1 AND enabled_at IS NOT NULL FOR UPDATE",
        [user.id],
      );
      const factor = locked.rows[0];
      if (!factor) return "not_enrolled" as const;
      if (factor.locked_until && new Date(factor.locked_until).getTime() > Date.now()) return "locked" as const;

      const isRecoveryCode = typeof parsed.value.code === "string" && /^[0-9a-f]{48}$/i.test(parsed.value.code);
      let counter: number | null = null;
      let recoveryId: string | null = null;
      if (isRecoveryCode) {
        const recovery = await client.query<{id:string}>(
          "SELECT id FROM admin_mfa_recovery_code WHERE user_id=$1 AND code_hash=$2 AND used_at IS NULL FOR UPDATE",
          [user.id, hashRecoveryCode(parsed.value.code as string)],
        );
        recoveryId = recovery.rows[0]?.id ?? null;
        if (!recoveryId) {
          await client.query(
            \`UPDATE admin_mfa_factor SET failed_attempts=CASE WHEN locked_until IS NOT NULL AND locked_until<=now() THEN 1 ELSE LEAST(failed_attempts+1,10) END,
              locked_until=CASE WHEN (CASE WHEN locked_until IS NOT NULL AND locked_until<=now() THEN 1 ELSE failed_attempts+1 END)>=5 THEN now()+interval '10 minutes' ELSE NULL END,
              updated_at=now() WHERE user_id=$1\`,
            [user.id],
          );
          return "invalid" as const;
        }
      } else {
        counter = totpCounterForCode(decryptTotpSecret(factor), parsed.value.code);
        if (counter === null) {
          await client.query(
            \`UPDATE admin_mfa_factor SET failed_attempts=CASE WHEN locked_until IS NOT NULL AND locked_until<=now() THEN 1 ELSE LEAST(failed_attempts+1,10) END,
              locked_until=CASE WHEN (CASE WHEN locked_until IS NOT NULL AND locked_until<=now() THEN 1 ELSE failed_attempts+1 END)>=5 THEN now()+interval '10 minutes' ELSE NULL END,
              updated_at=now() WHERE user_id=$1\`,
            [user.id],
          );
          return "invalid" as const;
        }
        if (factor.last_used_counter !== null && BigInt(factor.last_used_counter) >= BigInt(counter)) return "replayed" as const;
      }

      const session = await client.query(
        \`UPDATE auth_session SET admin_mfa_verified_at=now()
          WHERE token_hash=$1 AND user_id=$2 AND revoked_at IS NULL AND expires_at>now()
          RETURNING token_hash\`,
        [hashSessionToken(token), user.id],
      );
      if (!session.rows.length) return "session_invalid" as const;

      if (recoveryId) {
        await client.query("UPDATE admin_mfa_recovery_code SET used_at=now() WHERE id=$1 AND used_at IS NULL", [recoveryId]);
      } else {
        await client.query("UPDATE admin_mfa_factor SET last_used_counter=$2,failed_attempts=0,locked_until=NULL,updated_at=now() WHERE user_id=$1", [user.id, counter]);
      }
      await client.query("UPDATE admin_mfa_factor SET failed_attempts=0,locked_until=NULL,updated_at=now() WHERE user_id=$1", [user.id]);
      return recoveryId ? "recovery_verified" as const : "verified" as const;
    });
    if (outcome === "not_enrolled") return jsonError(403, "MFA_NOT_ENROLLED", "Admin MFA enrollment is required.");
    if (outcome === "locked") return jsonError(429, "MFA_TEMPORARILY_LOCKED", "Too many attempts. Try again in 10 minutes.");
    if (outcome === "invalid") return jsonError(401, "INVALID_MFA_CODE", "The authenticator or recovery code is invalid.");
    if (outcome === "replayed") return jsonError(409, "MFA_CODE_REPLAYED", "This authenticator code has already been used.");
    if (outcome === "session_invalid") return jsonError(401, "UNAUTHENTICATED", "Your session is no longer active.");
    return jsonOk({ verified: true, method: outcome === "recovery_verified" ? "recovery_code" : "authenticator", validForHours: 12 });
  } catch {
    return jsonError(503, "MFA_UNAVAILABLE", "MFA verification is temporarily unavailable.");
  }
}
