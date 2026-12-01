import { db } from "@/lib/db";
import { renderEmailHtml } from "@/lib/emailHtml";

/** The designed HTML version of a stored email, exactly as the recipient sees it. */
export const GET = async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const r = await db().from("emails").select("kind, subject, body, direction").eq("id", id).single();
  if (r.error || !r.data) return new Response("Not found", { status: 404 });
  const e = r.data as { kind: string; subject: string; body: string; direction: string };
  const html =
    e.direction === "inbound"
      ? `<pre style="font:14px/1.6 -apple-system,Segoe UI,sans-serif;white-space:pre-wrap;padding:24px">${e.body.replace(/[<&>]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]!)}</pre>`
      : renderEmailHtml(e.kind, e.subject, e.body);
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
};
