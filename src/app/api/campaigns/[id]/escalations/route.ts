import { getCampaignDetail, resolveEscalation } from "@/lib/engine";
import { json, options, readBody, safe } from "@/lib/http";

export const maxDuration = 60;

/** List the invitations waiting on the manager. */
export const GET = safe(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ ok: false, error: "Campaign not found." }, 404);
  const d = await getCampaignDetail(id);
  const pending = d.invitations
    .filter((i) => i.state === "escalated")
    .map((i) => ({ invite_id: i.invite_id, creator: i.creator_name, reason: i.escalation_reason, offered_fee: i.offered_fee, max_fee: i.max_fee }));
  return json({ ok: true, pending });
});

/**
 * The manager's decision on an escalated invitation.
 * {"invite_id":"INV-004","decision":"approve"|"refuse_request"|"decline","fee":9000,"note":"optional"}
 */
export const POST = safe(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ ok: false, error: "Campaign not found." }, 404);
  const b = await readBody(req);
  const r = await resolveEscalation({ campaignId: id, inviteId: String(b.invite_id ?? b.inviteId ?? ""), decision: String(b.decision ?? b.action ?? ""), fee: b.fee, note: b.note });
  return json({ ok: true, ...r });
});
export const OPTIONS = options;
