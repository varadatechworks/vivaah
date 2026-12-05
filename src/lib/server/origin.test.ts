import { describe, expect, it } from "vitest";
import { hasTrustedOrigin } from "@/lib/server/origin";

describe("hasTrustedOrigin", () => {
  it("accepts a matching browser origin and host", () => {
    const request = new Request("https://vivaah.example/api", {
      headers: { origin: "https://vivaah.example", host: "vivaah.example" },
    });
    expect(hasTrustedOrigin(request)).toBe(true);
  });

  it("rejects missing, malformed and cross-site origins", () => {
    const missing = new Request("https://vivaah.example/api", {
      headers: { host: "vivaah.example" },
    });
    const malformed = new Request("https://vivaah.example/api", {
      headers: { origin: "not-a-url", host: "vivaah.example" },
    });
    const crossSite = new Request("https://vivaah.example/api", {
      headers: { origin: "https://attacker.example", host: "vivaah.example" },
    });
    expect(hasTrustedOrigin(missing)).toBe(false);
    expect(hasTrustedOrigin(malformed)).toBe(false);
    expect(hasTrustedOrigin(crossSite)).toBe(false);
  });

  it("uses the first forwarded host when behind a proxy", () => {
    const request = new Request("https://internal.example/api", {
      headers: {
        origin: "https://vivaah.example",
        host: "internal.example",
        "x-forwarded-host": "vivaah.example, internal.example",
      },
    });
    expect(hasTrustedOrigin(request)).toBe(true);
  });
});
