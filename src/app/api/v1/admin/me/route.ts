import { cookies } from "next/headers";
import { query } from "@/lib/server/db";
import { currentUser } from "@/lib/server/session";
import { hashSessionToken } from "@/lib/server/security";
import { jsonError, jsonOk } from "@/lib/server/http";
export const runtime = "nodejs";
export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Please sign in first.");
    const roles = await query<{role:string}>(
      "SELECT role FROM admin_role_assignment WHERE user_id=$1 AND revoked_at IS NULL AND role IN ('super_admin','moderator') ORDER BY CASE role WHEN 'super_admin' THEN 3 WHEN 'moderator' THEN 2 ELSE 1 END DESC LIMIT 1",
      [user.id],
    );
    if (!roles.rows[0]) return jsonError(403, "ADMIN_ACCESS_REQUIRED", "This account does not have an administrator role.");
    const factor = await query<{enabled_at:Date|null}>(
      "SELECT enabled_at FROM admin_mfa_factor WHERE user_id=$1",
      [user.id],
    );
    const token = (await cookies()).get("vivaah_session")?.value;
    const stepUp = token ? await query(
      "SELECT 1 FROM auth_session WHERE token_hash=$1 AND user_id=$2 AND revoked_at IS NULL AND expires_at>now() AND admin_mfa_verified_at>now()-interval '12 hours'",
      [hashSessionToken(token), user.id],
    ) : { rows: [] };
    return jsonOk({ administrator:true, role:roles.rows[0].role, mfaEnabled:Boolean(factor.rows[0]?.enabled_at), mfaVerified:stepUp.rows.length>0 });
  } catch {
    return jsonError(503, "ADMIN_STATUS_UNAVAILABLE", "Administrator status is temporarily unavailable.");
  }
}
