import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

function encryptionKey(): Buffer {
  const raw = process.env.ADMIN_MFA_ENCRYPTION_KEY;
  if (!raw) throw new Error("ADMIN_MFA_ENCRYPTION_KEY is not configured");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("ADMIN_MFA_ENCRYPTION_KEY must be a base64-encoded 32-byte key");
  return key;
}
function base32Encode(bytes: Buffer): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = 0, value = 0, output = "";
  for (const byte of bytes) { value = (value << 8) | byte; bits += 8; while (bits >= 5) { output += alphabet[(value >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) output += alphabet[(value << (5 - bits)) & 31];
  return output;
}
function base32Decode(input: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = 0, value = 0; const bytes: number[] = [];
  for (const char of input.replace(/=+$/, "").toUpperCase()) {
    const index = alphabet.indexOf(char); if (index < 0) throw new Error("Invalid base32 secret");
    value = (value << 5) | index; bits += 5;
    if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(bytes);
}
export function newTotpSecret(): string { return base32Encode(randomBytes(20)); }
export function encryptTotpSecret(secret: string) {
  const iv = randomBytes(12); const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return { secret_ciphertext: ciphertext.toString("base64"), secret_iv: iv.toString("base64"), secret_tag: cipher.getAuthTag().toString("base64") };
}
export function decryptTotpSecret(row: { secret_ciphertext: string; secret_iv: string; secret_tag: string }) {
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(row.secret_iv, "base64"));
  decipher.setAuthTag(Buffer.from(row.secret_tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(row.secret_ciphertext, "base64")), decipher.final()]).toString("utf8");
}
export function totpCounterForCode(secret: string, code: unknown, now = Date.now()): number | null {
  if (typeof code !== "string" || !/^\d{6}$/.test(code)) return null;
  const key = base32Decode(secret), counter = Math.floor(now / 30000);
  for (let drift = -1; drift <= 1; drift++) {
    const candidate = counter + drift; if (candidate < 0) continue;
    const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(candidate));
    const digest = createHmac("sha1", key).update(msg).digest(), offset = digest[digest.length - 1] & 15;
    const binary = ((digest[offset] & 127) << 24) | ((digest[offset + 1] & 255) << 16) | ((digest[offset + 2] & 255) << 8) | (digest[offset + 3] & 255);
    const expected = String(binary % 1000000).padStart(6, "0");
    if (timingSafeEqual(Buffer.from(expected), Buffer.from(code))) return candidate;
  }
  return null;
}
export function verifyTotp(secret: string, code: unknown, now = Date.now()): boolean {
  return totpCounterForCode(secret, code, now) !== null;
}


export function generateRecoveryCodes(count = 10): string[] {
  return Array.from({ length: count }, () => randomBytes(24).toString("hex"));
}
export function hashRecoveryCode(code: string): Buffer {
  return createHash("sha256").update(code.trim().toLowerCase()).digest();
}
