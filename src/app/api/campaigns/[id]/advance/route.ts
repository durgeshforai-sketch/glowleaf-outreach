import { fastForward, getCampaignDetail, runToCompletion } from "@/lib/engine";
import { json, options, safe } from "@/lib/http";

export const maxDuration = 60;

/** Simulate time passing. ?until=complete runs reminders and no-response until every invitation is closed. */
export const POST = safe(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const d0 = await getCampaignDetail(id);
  if (d0.campaign.status === "rejected") return json({ ok: false, error: "This upload was rejected; there is nothing to advance." }, 409);
  const until = new URL(req.url).searchParams.get("until");
  let actions = 0;
  if (until === "complete") await runToCompletion(id);
  else actions = await fastForward(id);
  const d = await getCampaignDetail(id);
  return json({ ok: true, actions, status: d.campaign.status, summary: d.campaign.summary_text, summary_lines: d.summary_lines });
});
export const OPTIONS = options;
