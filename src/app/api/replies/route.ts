import { handleReply } from "@/lib/engine";
import { json, options, readBody, safe } from "@/lib/http";

export const maxDuration = 60;

/** Creator reply without a campaign id: goes to the most recent invitation with that invite_id. */
export const POST = safe(async (req: Request) => {
  const b = await readBody(req);
  const inviteId = String(b.invite_id ?? b.inviteId ?? "").trim();
  const message = b.message ?? b.reply ?? b.body ?? b.text;
  if (!inviteId) return json({ ok: false, error: "invite_id is required." }, 400);
  if (typeof message !== "string") return json({ ok: false, error: "message is required (the creator's reply text)." }, 400);
  const campaignId = typeof b.campaign_id === "string" && b.campaign_id ? b.campaign_id : null;
  const r = await handleReply({ campaignId, inviteId, message, from: typeof b.from === "string" ? b.from : undefined });
  return json({ ok: true, ...r });
});
export const OPTIONS = options;
