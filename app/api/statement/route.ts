// Сюди скрипт у Gmail надсилає виписку: POST, заголовок Authorization: Bearer <STATEMENT_TOKEN>, тіло JSON { filename, data (base64) }.
import { createHmac, timingSafeEqual } from "crypto";
import { importStatement } from "@/lib/cardops";

export const runtime = "nodejs";

const same = (a: string, b: string) => timingSafeEqual(createHmac("sha256", "cmp").update(a).digest(), createHmac("sha256", "cmp").update(b).digest());

export async function POST(req: Request) {
  const token = process.env.STATEMENT_TOKEN?.trim();
  if (!token) return Response.json({ ok: false, error: "STATEMENT_TOKEN не задано" }, { status: 503 });
  const auth = req.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ") || !same(auth.slice(7).trim(), token)) return Response.json({ ok: false, error: "unauthorized" }, { status: 401 });
  try {
    const body = (await req.json()) as { filename?: string; data?: string };
    const data = String(body.data ?? "");
    if (!/^[A-Za-z0-9+/=]+$/.test(data)) return Response.json({ ok: false, error: "Некоректний файл" }, { status: 422 });
    const result = await importStatement(new Uint8Array(Buffer.from(data, "base64")), String(body.filename ?? ""), "gmail");
    return Response.json({ ok: true, ...result });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.startsWith("Некоректн")) return Response.json({ ok: false, error: msg }, { status: 422 });
    console.error(e);
    return Response.json({ ok: false, error: "server error" }, { status: 500 });
  }
}
