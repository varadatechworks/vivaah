import { afterEach, describe, expect, it } from "vitest";
import { hasTrustedOrigin } from "@/lib/server/origin";

const originalAppOrigin = process.env.APP_ORIGIN;
afterEach(() => {
  if (originalAppOrigin === undefined) delete process.env.APP_ORIGIN;
  else process.env.APP_ORIGIN = originalAppOrigin;
});

describe("hasTrustedOrigin", () => {
  it("accepts an exact same-origin browser request", () => {
    delete process.env.APP_ORIGIN;
    const request = new Request("https://vivaah.example/api", {
      headers: { origin: "https://vivaah.example" },
    });
    expect(hasTrustedOrigin(request)).toBe(true);
  });

  it("rejects missing, malformed and cross-site origins", () => {
    delete process.env.APP_ORIGIN;
    const missing = new Request("https://vivaah.example/api");
    const malformed = new Request("https://vivaah.example/api", {
      headers: { origin: "not-a-url" },
    });
    const crossSite = new Request("https://vivaah.example/api", {
      headers: { origin: "https://attacker.example" },
    });
    expect(hasTrustedOrigin(missing)).toBe(false);
    expect(hasTrustedOrigin(malformed)).toBe(false);
    expect(hasTrustedOrigin(crossSite)).toBe(false);
  });

  it("does not trust a client-supplied forwarded-host value", () => {
    delete process.env.APP_ORIGIN;
    const request = new Request("https://vivaah.example/api", {
      headers: {
        origin: "https://attacker.example",
        "x-forwarded-host": "attacker.example",
      },
    });
    expect(hasTrustedOrigin(request)).toBe(false);
  });

  it("uses the configured public origin when the app runs behind a proxy", () => {
    process.env.APP_ORIGIN = "https://vivaah.example";
    const request = new Request("http://internal-service:3000/api", {
      headers: { origin: "https://vivaah.example" },
    });
    expect(hasTrustedOrigin(request)).toBe(true);
  });
});
