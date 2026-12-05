import { query } from "@/lib/server/db";
import { jsonError, jsonOk, readJsonLimited } from "@/lib/server/http";
import { hasTrustedOrigin } from "@/lib/server/origin";
import { currentUser } from "@/lib/server/session";

export const runtime = "nodejs";
const FIELDS = new Set(["age", "city", "countryCode", "profession", "education"]);

function isInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value);
}

function validPreferenceSet(value: unknown): value is Record<string, unknown> {
  const serialized = JSON.stringify(value);
  if (!value || typeof value !== "object" || Array.isArray(value) || !serialized || serialized.length > 4000) return false;
  for (const [field, criterion] of Object.entries(value)) {
    if (!FIELDS.has(field)) return false;
    if (field === "age") {
      if (!criterion || typeof criterion !== "object" || Array.isArray(criterion)) return false;
      const range = criterion as { min?: unknown; max?: unknown };
      if (range.min !== undefined && (!isInteger(range.min) || range.min < 18 || range.min > 100)) return false;
      if (range.max !== undefined && (!isInteger(range.max) || range.max < 18 || range.max > 100)) return false;
      if (range.min === undefined && range.max === undefined) return false;
      if (range.min !== undefined && range.max !== undefined && range.min > range.max) return false;
      continue;
    }
    const values = Array.isArray(criterion) ? criterion : [criterion];
    if (values.length < 1 || values.length > 10 || values.some(item => typeof item !== "string" || !item.trim() || item.length > 100)) return false;
  }
  return true;
}

export async function GET() {
  try {
    const user = await currentUser();
    if (!user) return jsonError(401, "UNAUTHENTICATED", "Please sign in to view your preferences.");
    const result = await query(
      "SELECT must_have, flexible, updated_at FROM partner_preference WHERE user_id = $1 LIMIT 1",
      [user.id],
    );
    return jsonOk({ preferences: result.rows[0] ?? { must_have: {}, flexible: {} } });
  } catch {
    return jsonError(503, "PREFERENCES_UNAVAILABLE", "Your preferences are temporarily unavailable.");
  }
}

export async function PUT(request: Request) {
  if (!hasTrustedOrigin(request)) return jsonError(403, "UNTRUSTED_ORIGIN", "This request could not be verified.");
  const user = await currentUser();
  if (!user) return jsonError(401, "UNAUTHENTICATED", "Please sign in to update your preferences.");
  if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) return jsonError(415, "UNSUPPORTED_MEDIA_TYPE", "Submit the request as JSON.");
  const parsed = await readJsonLimited<{ mustHave?: unknown; flexible?: unknown }>(request, 8192);
  if (!parsed.ok) return jsonError(parsed.tooLarge ? 413 : 400, parsed.tooLarge ? "REQUEST_TOO_LARGE" : "INVALID_JSON", "Submit valid preferences.");
  const body = parsed.value;
  if (!validPreferenceSet(body.mustHave ?? {}) || !validPreferenceSet(body.flexible ?? {})) {
    return jsonError(400, "INVALID_PREFERENCES", "Use supported preference fields and valid values.");
  }
  try {
    const result = await query(
      `INSERT INTO partner_preference(user_id, must_have, flexible, updated_at)
       VALUES ($1, $2::jsonb, $3::jsonb, now())
       ON CONFLICT (user_id) DO UPDATE SET
         must_have = EXCLUDED.must_have,
         flexible = EXCLUDED.flexible,
         updated_at = now()
       RETURNING must_have, flexible, updated_at`,
      [user.id, JSON.stringify(body.mustHave ?? {}), JSON.stringify(body.flexible ?? {})],
    );
    return jsonOk({ preferences: result.rows[0], message: "Your preferences have been saved." });
  } catch {
    return jsonError(503, "PREFERENCES_SAVE_FAILED", "Your preferences could not be saved.");
  }
}
