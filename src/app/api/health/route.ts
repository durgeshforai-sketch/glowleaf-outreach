import { config } from "@/lib/config";
import { json } from "@/lib/http";
import { usingGmail } from "@/lib/mailer";

export const GET = async () =>
  json({
    ok: true,
    service: "glowleaf-outreach",
    ai: config.geminiKey ? config.geminiModel : "rules-only",
    email_delivery: config.deliveryMode,
    mailbox: usingGmail() ? "gmail" : config.resendKey ? "resend" : "none",
    reads_replies: usingGmail(),
    reminder_after_minutes: config.reminderAfterMin,
    no_response_after_minutes: config.noResponseAfterMin,
  });
