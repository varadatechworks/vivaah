import { cookies } from "next/headers";
import { currentAdmin } from "@/lib/server/admin";
import { query, transaction } from "@/lib/server/db";
import { hashSessionToken } from "@/lib/server/security";
import { generateRecoveryCodes, hashRecoveryCode } from "@/lib/server/admin-mfa";
import { hasTrustedOrigin } from "@/lib/server/origin";
import { jsonError, jsonOk } from "@/lib/server/http";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!hasTrustedOrigin(request)) return jsonError(403, "UNTRUSTED_ORIGIN", "This request could not be verified.");
  const admin = await currentAdmin("support");
  if (!admin) return jsonError(403, "MFA_REQUIRED", "Complete administrator MFA before rotating recovery codes.");
  const token = (await cookies()).get("vivaah_session")?.value;
  if (!token) return jsonError(401, "UNAUTHENTICATED", "Sign in first.");
  const recentStepUp = await query(
    "SELECT 1 FROM auth_session WHERE token_hash=$1 AND user_id=$2 AND revoked_at IS NULL AND expires_at>now() AND admin_mfa_verified_at>now()-interval '5 minutes'",
    [hashSessionToken(token), admin.user.id],
  );
  if (!recentStepUp.rows.length) return jsonError(403, "FRESH_MFA_REQUIRED", "Verify a fresh authenticator code before rotating recovery codes.");
  const recoveryCodes = generateRecoveryCodes();
  try {
    await transaction(async client => {
      const factor = await client.query(
        "SELECT user_id FROM admin_mfa_factor WHERE user_id=$1 AND enabled_at IS NOT NULL FOR UPDATE",
        [admin.user.id],
      );
      if (!factor.rows.length) throw new Error("MFA factor unavailable");
      await client.query("UPDATE admin_mfa_recovery_code SET used_at=COALESCE(used_at,now()) WHERE user_id=$1", [admin.user.id]);
      for (const code of recoveryCodes) {
        await client.query("INSERT INTO admin_mfa_recovery_code(user_id,code_hash) VALUES($1,$2)", [admin.user.id, hashRecoveryCode(code)]);
      }
    });
    return jsonOk({ recoveryCodes, warning: "All previous recovery codes have been invalidated. Save these new codes securely; they are shown once." });
  } catch {
    return jsonError(503, "RECOVERY_CODE_ROTATION_FAILED", "Recovery codes could not be rotated. Please try again.");
  }
}
