import { describe, expect, it } from "vitest";
import { readJsonLimited } from "@/lib/server/http";

describe("readJsonLimited", () => {
  it("parses a valid JSON body within the byte limit", async () => {
    const request = new Request("https://vivaah.example/api", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "member@example.com" }),
    });
    await expect(readJsonLimited(request, 2048)).resolves.toEqual({
      ok: true,
      value: { email: "member@example.com" },
    });
  });

  it("rejects a streamed body over the limit without relying on Content-Length", async () => {
    const request = new Request("https://vivaah.example/api", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ value: "x".repeat(4096) }),
    });
    await expect(readJsonLimited(request, 2048)).resolves.toEqual({
      ok: false,
      tooLarge: true,
    });
  });

  it("distinguishes malformed JSON from an oversized body", async () => {
    const request = new Request("https://vivaah.example/api", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{invalid",
    });
    await expect(readJsonLimited(request, 2048)).resolves.toEqual({
      ok: false,
      tooLarge: false,
    });
  });
});
