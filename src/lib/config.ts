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
  /** Gmail / Google Workspace mailbox the agent sends from and reads replies in (SMTP + IMAP, app password). */
  gmailUser: (process.env.GMAIL_USER || "").trim(),
  gmailAppPassword: (process.env.GMAIL_APP_PASSWORD || "").replace(/\s+/g, ""),
  senderName: process.env.SENDER_NAME || "Glowleaf Creator Partnerships",
  /** How far back to look in the inbox for creator replies. */
  inboxLookbackDays: num(process.env.INBOX_LOOKBACK_DAYS, 3),
  emailFrom: process.env.EMAIL_FROM || "Glowleaf Outreach <onboarding@resend.dev>",
  /**
   * Which emails are actually delivered through Resend. Every email is always
   * recorded in the app's inbox regardless.
   *  none    – log only
   *  manager – deliver manager emails (escalations, summary, upload errors)
   *  all     – deliver every email to the address in the roster (default when Gmail is configured)
   */
  deliveryMode: (process.env.EMAIL_DELIVERY_MODE || (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD ? "all" : "manager")) as "none" | "manager" | "all",
  cronSecret: process.env.CRON_SECRET || "",
};
