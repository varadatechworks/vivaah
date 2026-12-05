import { query } from "@/lib/server/db";
import { currentUser } from "@/lib/server/session";
import { jsonError, jsonOk, readJsonLimited } from "@/lib/server/http";
import { decryptTotpSecret, totpCounterForCode } from "@/lib/server/admin-mfa";
import { hasTrustedOrigin } from "@/lib/server/origin";
import { isMfaLocked, recordMfaFailure } from "@/lib/server/admin-mfa-guard";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) return jsonError(403, "UNTRUSTED_ORIGIN", "This request could not be verified.");
  const user = await currentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED", "Sign in before configuring admin MFA.");
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return jsonError(415, "UNSUPPORTED_MEDIA_TYPE", "Submit the request as JSON.");
  const parsed = await readJsonLimited<{ code?: unknown }>(request, 1024);
  if (!parsed.ok) return jsonError(parsed.tooLarge ? 413 : 400, "INVALID_REQUEST", "Submit a valid verification code.");
  const result = await query<{secret_ciphertext:string;secret_iv:string;secret_tag:string;enabled_at:Date|null;enrollment_expires_at:Date;last_used_counter:string|null}>(
    "SELECT secret_ciphertext,secret_iv,secret_tag,enabled_at,enrollment_expires_at,last_used_counter FROM admin_mfa_factor WHERE user_id=$1", [user.id]);
  const factor = result.rows[0];
  if (!factor || factor.enabled_at || new Date(factor.enrollment_expires_at).getTime() <= Date.now()) return jsonError(409, "MFA_ENROLLMENT_EXPIRED", "Start a new MFA enrollment.");
  if (await isMfaLocked(user.id)) return jsonError(429, "MFA_TEMPORARILY_LOCKED", "Too many attempts. Try again in 10 minutes.");
  try {
    const counter = totpCounterForCode(decryptTotpSecret(factor), parsed.value.code);
    if (counter === null) { await recordMfaFailure(user.id); return jsonError(400, "INVALID_MFA_CODE", "The authenticator code is invalid."); }
    const enabled = await query(
      `UPDATE admin_mfa_factor SET enabled_at=now(),last_used_counter=$2,failed_attempts=0,locked_until=NULL,updated_at=now()
        WHERE user_id=$1 AND enabled_at IS NULL AND enrollment_expires_at>now()
          AND (last_used_counter IS NULL OR last_used_counter<$2) RETURNING user_id`,
      [user.id, counter]);
    if (!enabled.rows.length) return jsonError(409, "MFA_CODE_REPLAYED", "Use a fresh authenticator code or restart enrollment.");
    return jsonOk({ enabled: true, message: "Admin MFA is enabled. Verify a fresh code to activate this session." });
  } catch {
    return jsonError(503, "MFA_UNAVAILABLE", "MFA verification is temporarily unavailable.");
  }
}
