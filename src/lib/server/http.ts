import { NextResponse } from "next/server";

export function jsonError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, {
    status,
    headers: { "Cache-Control": "no-store", "Pragma": "no-cache" },
  });
}

export function jsonOk(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store", "Pragma": "no-cache" },
  });
}

export async function readJsonLimited<T>(request: Request, maxBytes: number): Promise<
  { ok: true; value: T } | { ok: false; tooLarge: boolean }
> {
  if (!request.body) return { ok: false, tooLarge: false };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return { ok: false, tooLarge: true };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, tooLarge: false };
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return { ok: true, value: JSON.parse(new TextDecoder().decode(bytes)) as T };
  } catch {
    return { ok: false, tooLarge: false };
  }
}

export function clientIp(request: Request): string | null {
  // Only consume a single-hop address supplied by a trusted edge/proxy that
  // overwrites the header. Never trust the client-controlled X-Forwarded-For chain.
  const address = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-real-ip");
  if (!address || address.length > 64 || !/^[0-9a-fA-F:.]+$/.test(address)) return null;
  return address;
}
