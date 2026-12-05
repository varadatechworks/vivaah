import { query } from "@/lib/server/db";
import { currentUser } from "@/lib/server/session";

export type AdminRole = "super_admin" | "moderator" | "support";

const ROLE_RANK: Record<AdminRole, number> = {
  support: 1,
  moderator: 2,
  super_admin: 3,
};

export async function currentAdmin(minimum: AdminRole = "support") {
  const user = await currentUser();
  if (!user) return null;
  const result = await query<{ role: AdminRole }>(
    `SELECT role FROM admin_role_assignment
      WHERE user_id = $1 AND revoked_at IS NULL
      ORDER BY CASE role WHEN 'super_admin' THEN 3 WHEN 'moderator' THEN 2 ELSE 1 END DESC
      LIMIT 1`,
    [user.id],
  );
  const role = result.rows[0]?.role;
  if (!role || ROLE_RANK[role] < ROLE_RANK[minimum]) return null;
  return { user, role };
}
