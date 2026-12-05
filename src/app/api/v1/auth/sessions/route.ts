import { NextResponse } from "next/server";
import { query, transaction } from "@/lib/server/db";
import { jsonError, jsonOk } from "@/lib/server/http";
import { hasTrustedOrigin } from "@/lib/server/origin";
import { hashSessionToken } from "@/lib/server/security";
import { COOKIE_NAME, currentUser, sessionCookieOptions } from "@/lib/server/session";
import { cookies } from "next/headers";

export const runtime = "nodejs";

export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Please sign in to continue.");
    const token = (await cookies()).get(COOKIE_NAME)?.value;
    if (!token) return jsonError(401, "UNAUTHENTICATED", "Please sign in to continue.");
    const result = await query(
      `SELECT id, created_at, last_seen_at, expires_at,
              (token_hash = $2) AS current
         FROM auth_session
        WHERE user_id = $1 AND revoked_at IS NULL AND expires_at > now()
        ORDER BY last_seen_at DESC
        LIMIT 20`,
      [user.id, hashSessionToken(token)],
    );
    return jsonOk({ sessions: result.rows });
  } catch {
    return jsonError(503, "SESSION_LIST_UNAVAILABLE", "Your sessions could not be loaded.");
  }
}

export async function DELETE(request: Request) {
  if (!hasTrustedOrigin(request)) return jsonError(403, "UNTRUSTED_ORIGIN", "This request could not be verified.");
  try {
    const user = await currentUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Please sign in to continue.");
    const revokedCount = await transaction(async client => {
      const revoked = await client.query(
        `UPDATE auth_session SET revoked_at = now(), revoke_reason = 'member_revoke_all'
          WHERE user_id = $1 AND revoked_at IS NULL
          RETURNING id`,
        [user.id],
      );
      if (revoked.rowCount) {
        await client.query(
          `INSERT INTO auth_security_event(actor_user_id, subject_user_id, event_type, metadata)
           SELECT $1, $1, 'session_revoked', jsonb_build_object('reason', 'member_revoke_all')
           FROM generate_series(1, $2)`,
          [user.id, revoked.rowCount],
        );
      }
      return revoked.rowCount ?? 0;
    });
    const response = NextResponse.json(
      { authenticated: false, revokedCount, message: "All active sessions have been revoked." },
      { headers: { "Cache-Control": "no-store", "Pragma": "no-cache" } },
    );
    response.cookies.set(COOKIE_NAME, "", { ...sessionCookieOptions(), maxAge: 0 });
    return response;
  } catch {
    return jsonError(503, "SESSION_REVOKE_UNAVAILABLE", "We could not safely revoke your sessions.");
  }
}
