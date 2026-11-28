import { getCampaignDetail, processDue } from "@/lib/engine";
import { json, options, safe } from "@/lib/http";


export const GET = safe(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return json({ ok: false, error: "Campaign not found." }, 404);
  await processDue(id);
  const d = await getCampaignDetail(id);
  const text = d.campaign.summary_text ?? d.summary_lines.join("\n");
  if (new URL(req.url).searchParams.get("format") === "text") {
    return new Response(text, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  }
  return json({
    ok: true,
    status: d.campaign.status,
    complete: d.campaign.status === "complete",
    subject: "Creator outreach summary",
    summary: text,
    lines: d.summary_lines,
    sent_at: d.campaign.summary_sent_at,
    errors: d.campaign.validation_errors,
  });
});
export const OPTIONS = options;
