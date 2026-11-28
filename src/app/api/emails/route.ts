import { db, must } from "@/lib/db";
import { json, safe } from "@/lib/http";


export const GET = safe(async (req: Request) => {
  const p = new URL(req.url).searchParams;
  let q = db().from("emails").select().order("created_at", { ascending: false }).limit(Math.min(Number(p.get("limit")) || 300, 1000));
  if (p.get("campaign_id")) q = q.eq("campaign_id", p.get("campaign_id")!);
  if (p.get("invite_id")) q = q.ilike("invite_id", p.get("invite_id")!);
  if (p.get("direction")) q = q.eq("direction", p.get("direction")!);
  return json({ ok: true, emails: must(await q, "load emails") });
});
