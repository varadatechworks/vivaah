import { query } from "@/lib/server/db";
import { currentUser } from "@/lib/server/session";
import { cookies } from "next/headers";
import { hashSessionToken } from "@/lib/server/security";

export type AdminRole = "super_admin" | "moderator" | "support";
const ROLE_RANK: Record<AdminRole, number> = { support: 1, moderator: 2, super_admin: 3 };

export async function currentAdmin(minimum: AdminRole = "support") {
  const user = await currentUser();
  if (!user) return null;
  const roleResult = await query<{ role: AdminRole }>(
    `SELECT role FROM admin_role_assignment
      WHERE user_id = $1 AND revoked_at IS NULL
      ORDER BY CASE role WHEN 'super_admin' THEN 3 WHEN 'moderator' THEN 2 ELSE 1 END DESC
      LIMIT 1`, [user.id],
  );
  const role = roleResult.rows[0]?.role;
  if (!role || ROLE_RANK[role] < ROLE_RANK[minimum]) return null;
  const token = (await cookies()).get("vivaah_session")?.value;
  if (!token) return null;
  const mfa = await query(
    `SELECT 1 FROM admin_mfa_factor f JOIN auth_session s ON s.user_id = f.user_id
      WHERE f.user_id = $1 AND f.enabled_at IS NOT NULL
        AND s.token_hash = $2 AND s.revoked_at IS NULL
        AND s.expires_at > now()
        AND s.admin_mfa_verified_at > now() - interval '12 hours'
      LIMIT 1`, [user.id, hashSessionToken(token)],
  );
  if (!mfa.rows.length) return null;
  return { user, role };
}
