import { cookies } from "next/headers";
import { query } from "@/lib/server/db";
import { currentUser } from "@/lib/server/session";
import { hashSessionToken } from "@/lib/server/security";
import { decryptTotpSecret, totpCounterForCode } from "@/lib/server/admin-mfa";
import { jsonError, jsonOk, readJsonLimited } from "@/lib/server/http";
import { hasTrustedOrigin } from "@/lib/server/origin";
import { isMfaLocked, recordMfaFailure } from "@/lib/server/admin-mfa-guard";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) return jsonError(403, "UNTRUSTED_ORIGIN", "This request could not be verified.");
  const user = await currentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED", "Sign in first.");
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return jsonError(415, "UNSUPPORTED_MEDIA_TYPE", "Submit the request as JSON.");
  const parsed = await readJsonLimited<{code?:unknown}>(request, 1024);
  if (!parsed.ok) return jsonError(parsed.tooLarge ? 413 : 400, "INVALID_REQUEST", "Submit a valid verification code.");
  const factorResult = await query<{secret_ciphertext:string;secret_iv:string;secret_tag:string;last_used_counter:string|null}>(
    "SELECT secret_ciphertext,secret_iv,secret_tag,last_used_counter FROM admin_mfa_factor WHERE user_id=$1 AND enabled_at IS NOT NULL", [user.id]);
  const factor = factorResult.rows[0];
  if (!factor) return jsonError(403, "MFA_NOT_ENROLLED", "Admin MFA enrollment is required.");
  if (await isMfaLocked(user.id)) return jsonError(429, "MFA_TEMPORARILY_LOCKED", "Too many attempts. Try again in 10 minutes.");
  const token = (await cookies()).get("vivaah_session")?.value;
  if (!token) return jsonError(401, "UNAUTHENTICATED", "Sign in first.");
  try {
    const counter = totpCounterForCode(decryptTotpSecret(factor), parsed.value.code);
    if (counter === null) { await recordMfaFailure(user.id); return jsonError(401, "INVALID_MFA_CODE", "The authenticator code is invalid."); }
    const session = await query(
      `UPDATE auth_session SET admin_mfa_verified_at=now()
        WHERE token_hash=$1 AND user_id=$2 AND revoked_at IS NULL AND expires_at>now()
        AND EXISTS (SELECT 1 FROM admin_mfa_factor f WHERE f.user_id=$2 AND f.enabled_at IS NOT NULL
          AND (f.last_used_counter IS NULL OR f.last_used_counter<$3))
        RETURNING token_hash`,
      [hashSessionToken(token), user.id, counter]);
    if (!session.rows.length) return jsonError(409, "MFA_CODE_REPLAYED_OR_SESSION_INVALID", "Use a fresh authenticator code and active session.");
    const consumed = await query(
      "UPDATE admin_mfa_factor SET last_used_counter=$2,failed_attempts=0,locked_until=NULL,updated_at=now() WHERE user_id=$1 AND (last_used_counter IS NULL OR last_used_counter<$2) RETURNING user_id",
      [user.id, counter]);
    if (!consumed.rows.length) return jsonError(409, "MFA_CODE_REPLAYED", "This authenticator code has already been used.");
    return jsonOk({ verified: true, validForHours: 12 });
  } catch {
    return jsonError(503, "MFA_UNAVAILABLE", "MFA verification is temporarily unavailable.");
  }
}
