import { config } from "@/lib/config";
import { json } from "@/lib/http";

export const GET = async () =>
  json({
    ok: true,
    service: "glowleaf-outreach",
    ai: config.geminiKey ? config.geminiModel : "rules-only",
    email_delivery: config.deliveryMode,
    reminder_after_minutes: config.reminderAfterMin,
    no_response_after_minutes: config.noResponseAfterMin,
  });
