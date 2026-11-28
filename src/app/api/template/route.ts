import { buildSample } from "@/lib/samples";


/** Download an input file: ?kind=blank | sample | scenario | broken, optional &manager=you@x.com */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const m = p.get("manager") || "";
  const manager = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(m) ? m : "manager@example.com";
  const { name, buf } = buildSample(p.get("kind") || "sample", manager);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${name}"`,
    },
  });
}
