import { handleReply } from "@/lib/engine";
import { json, options, readBody, safe } from "@/lib/http";

export const maxDuration = 60;

export const POST = safe(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const b = await readBody(req);
  const inviteId = String(b.invite_id ?? b.inviteId ?? "").trim();
  const message = b.message ?? b.reply ?? b.body ?? b.text;
  if (!inviteId) return json({ ok: false, error: "invite_id is required." }, 400);
  if (typeof message !== "string") return json({ ok: false, error: "message is required (the creator's reply text)." }, 400);
  const r = await handleReply({ campaignId: id, inviteId, message, from: typeof b.from === "string" ? b.from : undefined });
  return json({ ok: true, ...r });
});
export const OPTIONS = options;
