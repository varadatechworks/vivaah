import { cookies } from "next/headers";
import { query } from "@/lib/server/db";
import { currentUser } from "@/lib/server/session";
import { hashSessionToken } from "@/lib/server/security";
import { decryptTotpSecret, verifyTotp } from "@/lib/server/admin-mfa";
import { jsonError, jsonOk, readJsonLimited } from "@/lib/server/http";
import { hasTrustedOrigin } from "@/lib/server/origin";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) return jsonError(403,"UNTRUSTED_ORIGIN","This request could not be verified.");
  const user = await currentUser();
  if (!user) return jsonError(401,"UNAUTHENTICATED","Sign in first.");
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return jsonError(415,"UNSUPPORTED_MEDIA_TYPE","Submit the request as JSON.");
  const parsed = await readJsonLimited<{code?:unknown}>(request,1024);
  if (!parsed.ok) return jsonError(parsed.tooLarge?413:400,"INVALID_REQUEST","Submit a valid verification code.");
  const factorResult = await query<{secret_ciphertext:string;secret_iv:string;secret_tag:string}>(
    "SELECT secret_ciphertext,secret_iv,secret_tag FROM admin_mfa_factor WHERE user_id=$1 AND enabled_at IS NOT NULL",[user.id]);
  const factor = factorResult.rows[0];
  if (!factor) return jsonError(403,"MFA_NOT_ENROLLED","Admin MFA enrollment is required.");
  const token = (await cookies()).get("vivaah_session")?.value;
  if (!token) return jsonError(401,"UNAUTHENTICATED","Sign in first.");
  try {
    if (!verifyTotp(decryptTotpSecret(factor),parsed.value.code)) return jsonError(401,"INVALID_MFA_CODE","The authenticator code is invalid.");
    await query("UPDATE auth_session SET admin_mfa_verified_at=now() WHERE token_hash=$1 AND user_id=$2 AND revoked_at IS NULL AND expires_at>now()",
      [hashSessionToken(token),user.id]);
    return jsonOk({ verified:true, validForHours:12 });
  } catch {
    return jsonError(503,"MFA_UNAVAILABLE","MFA verification is temporarily unavailable.");
  }
}
