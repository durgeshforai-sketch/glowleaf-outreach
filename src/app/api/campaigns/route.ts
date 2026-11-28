import { listCampaigns } from "@/lib/engine";
import { json, options, safe } from "@/lib/http";
import { handleUpload } from "@/lib/upload";

export const maxDuration = 300;

export const GET = safe(async () => json({ ok: true, campaigns: await listCampaigns() }));
export const POST = safe(async (req: Request) => handleUpload(req));
export const OPTIONS = options;
