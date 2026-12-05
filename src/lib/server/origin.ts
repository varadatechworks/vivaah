export function hasTrustedOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    const actual = new URL(origin);
    const configuredOrigin = process.env.APP_ORIGIN;
    const expected = configuredOrigin ? new URL(configuredOrigin) : new URL(request.url);
    if (actual.username || actual.password || expected.username || expected.password) return false;
    return actual.origin.toLowerCase() === expected.origin.toLowerCase();
  } catch {
    return false;
  }
}
