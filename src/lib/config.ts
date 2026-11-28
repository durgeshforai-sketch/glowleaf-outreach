function num(v: string | undefined, fallback: number) {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export const config = {
  /** Minutes to wait for a reply before sending the single reminder. */
  reminderAfterMin: num(process.env.REMINDER_AFTER_MINUTES, 30),
  /** Minutes to wait after the reminder before marking NO_RESPONSE. */
  noResponseAfterMin: num(process.env.NO_RESPONSE_AFTER_MINUTES, 30),
  geminiModel: process.env.GEMINI_MODEL || "gemini-3.8-flash",
  geminiKey: process.env.GEMINI_API_KEY || "",
  resendKey: process.env.RESEND_API_KEY || "",
  emailFrom: process.env.EMAIL_FROM || "Glowleaf Outreach <onboarding@resend.dev>",
  /**
   * Which emails are actually delivered through Resend. Every email is always
   * recorded in the app's inbox regardless.
   *  none    – log only
   *  manager – deliver manager emails (escalations, summary, upload errors)
   *  all     – deliver creator emails too (needs a verified Resend domain)
   */
  deliveryMode: (process.env.EMAIL_DELIVERY_MODE || "manager") as "none" | "manager" | "all",
  /** Optional: send every real email to this address instead (demo / testing). */
  redirectTo: process.env.EMAIL_REDIRECT_TO || "",
  cronSecret: process.env.CRON_SECRET || "",
};
