import { getCampaignDetail, processDue } from "@/lib/engine";
import { json, options, safe } from "@/lib/http";


const UUID = /^[0-9a-f-]{36}$/i;

export const GET = safe(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return json({ ok: false, error: "Campaign not found." }, 404);
  await processDue(id); // timers catch up whenever anyone looks
  return json({ ok: true, ...(await getCampaignDetail(id)) });
});
export const OPTIONS = options;
