import { ImageResponse } from "next/og";

const SIZES = [180, 192, 512];

export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const n = Number((await params).size);
  if (!SIZES.includes(n)) return new Response("Not found", { status: 404 });
  const bar = (h: number, o: number) => (
    <div style={{ width: n * 0.14, height: n * h, background: "#fff", opacity: o, borderRadius: n * 0.03 }} />
  );
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "flex-end", justifyContent: "center", gap: n * 0.07, paddingBottom: n * 0.24, background: "#13795b" }}>
        {bar(0.22, 0.7)}
        {bar(0.36, 0.85)}
        {bar(0.52, 1)}
      </div>
    ),
    { width: n, height: n, headers: { "Cache-Control": "public, max-age=604800" } },
  );
}
