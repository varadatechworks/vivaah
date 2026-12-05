import { query } from "@/lib/server/db";
import { currentUser } from "@/lib/server/session";
import { jsonError, jsonOk, readJsonLimited } from "@/lib/server/http";
import { decryptTotpSecret, verifyTotp } from "@/lib/server/admin-mfa";
import { hasTrustedOrigin } from "@/lib/server/origin";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) return jsonError(403,"UNTRUSTED_ORIGIN","This request could not be verified.");
  const user = await currentUser();
  if (!user) return jsonError(401,"UNAUTHENTICATED","Sign in before configuring admin MFA.");
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return jsonError(415,"UNSUPPORTED_MEDIA_TYPE","Submit the request as JSON.");
  const parsed = await readJsonLimited<{code?:unknown}>(request,1024);
  if (!parsed.ok) return jsonError(parsed.tooLarge?413:400,"INVALID_REQUEST","Submit a valid verification code.");
  const result = await query<{secret_ciphertext:string;secret_iv:string;secret_tag:string;enabled_at:Date|null}>(
    "SELECT secret_ciphertext,secret_iv,secret_tag,enabled_at FROM admin_mfa_factor WHERE user_id=$1",[user.id]);
  const factor = result.rows[0];
  if (!factor || factor.enabled_at) return jsonError(409,"MFA_ENROLLMENT_NOT_PENDING","Start a new MFA enrollment.");
  try {
    if (!verifyTotp(decryptTotpSecret(factor),parsed.value.code)) return jsonError(400,"INVALID_MFA_CODE","The authenticator code is invalid.");
    await query("UPDATE admin_mfa_factor SET enabled_at=now(),updated_at=now() WHERE user_id=$1 AND enabled_at IS NULL",[user.id]);
    return jsonOk({ enabled:true, message:"Admin MFA is enabled. Verify a code to activate this session." });
  } catch {
    return jsonError(503,"MFA_UNAVAILABLE","MFA verification is temporarily unavailable.");
  }
}
