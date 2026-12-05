import { beforeAll, describe, expect, it } from "vitest";
import { decryptTotpSecret, encryptTotpSecret, generateRecoveryCodes, hashRecoveryCode, newTotpSecret, totpCounterForCode } from "./admin-mfa";

beforeAll(() => {
  process.env.ADMIN_MFA_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
});

describe("admin MFA TOTP", () => {
  it("matches the RFC 6238 SHA-1 six-digit test vector", () => {
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    expect(totpCounterForCode(secret, "287082", 59_000)).toBe(1);
  });

  it("accepts only the adjacent 30-second drift window", () => {
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    expect(totpCounterForCode(secret, "287082", 89_000)).toBe(1);
    expect(totpCounterForCode(secret, "287082", 149_000)).toBeNull();
  });

  it("rejects malformed codes", () => {
    expect(totpCounterForCode("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", "12ab56", 59_000)).toBeNull();
    expect(totpCounterForCode("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", "12345", 59_000)).toBeNull();
  });

  it("generates secrets and encrypts/decrypts them with authenticated encryption", () => {
    const secret = newTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]+$/);
    expect(decryptTotpSecret(encryptTotpSecret(secret))).toBe(secret);
  });

  it("rejects tampered ciphertext", () => {
    const encrypted = encryptTotpSecret(newTotpSecret());
    expect(() => decryptTotpSecret({ ...encrypted, secret_tag: Buffer.alloc(16).toString("base64") })).toThrow();
  });
});


describe("admin MFA recovery codes", () => {
  it("generates unique high-entropy one-time codes and stores only fixed-length hashes", () => {
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    expect(codes.every(code => /^[0-9a-f]{48}$/.test(code))).toBe(true);
    expect(hashRecoveryCode(codes[0])).toHaveLength(32);
    expect(hashRecoveryCode(codes[0]).equals(hashRecoveryCode(codes[1]))).toBe(false);
  });
});
