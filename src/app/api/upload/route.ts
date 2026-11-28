import { options, safe } from "@/lib/http";
import { handleUpload } from "@/lib/upload";

export const maxDuration = 300;

export const POST = safe(async (req: Request) => handleUpload(req));
export const OPTIONS = options;
