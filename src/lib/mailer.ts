import nodemailer, { type Transporter } from "nodemailer";
import { Resend } from "resend";
import { config } from "./config";
import { db, must } from "./db";
import { renderEmailHtml } from "./emailHtml";
import type { Classification, EmailRecord } from "./types";

/**
 * OUTPUT STEP — every email goes to the address that came from the uploaded roster.
 * No recipient is hard-coded. Transport: the Gmail / Workspace mailbox when
 * GMAIL_USER + GMAIL_APP_PASSWORD are set (replies then land in the same inbox
 * and are read by inbound.ts), otherwise Resend.
 */
const MANAGER_KINDS = new Set(["escalation", "summary", "validation_error"]);
// RFC 2606 / 6761 reserved names: these can never receive mail, so we log instead of bouncing.
const RESERVED = /@(?:[^@\s]+\.)?(?:example\.(?:com|net|org)|example|test|invalid|localhost)$/i;

let resend: Resend | null = null;
let smtp: Transporter | null = null;
let lastSend = 0;

export const usingGmail = () => !!(config.gmailUser && config.gmailAppPassword);

export function fromAddress() {
  if (usingGmail()) return config.gmailUser.toLowerCase();
  const m = config.emailFrom.match(/<([^>]+)>/);
  return (m ? m[1] : config.emailFrom).toLowerCase();
}

async function deliver(to: string, subject: string, body: string, kind: string, headers: { inReplyTo?: string | null }): Promise<{ id?: string; error?: string }> {
  const target = to;
  const text = body;
  const html = renderEmailHtml(kind, subject, body);
  // Keep a gentle pace so providers don't throttle us.
  const wait = lastSend + 600 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastSend = Date.now();

  if (usingGmail()) {
    smtp ??= nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user: config.gmailUser, pass: config.gmailAppPassword },
    });
    try {
      const info = await smtp.sendMail({
        from: { name: config.senderName, address: config.gmailUser },
        to: target,
        subject,
        text,
        html,
        ...(headers.inReplyTo ? { inReplyTo: headers.inReplyTo, references: headers.inReplyTo } : {}),
      });
      if (info.rejected?.length) return { error: `Rejected by the mail server: ${info.rejected.join(", ")}` };
      return { id: info.messageId };
    } catch (e) {
      return { error: (e as Error).message };
    }
  }

  if (!config.resendKey) return { error: "No email provider configured (set GMAIL_USER + GMAIL_APP_PASSWORD, or RESEND_API_KEY)" };
  resend ??= new Resend(config.resendKey);
  try {
    const { data, error } = await resend.emails.send({ from: config.emailFrom, to: [target], subject, text, html });
    if (error) return { error: error.message };
    return { id: data?.id };
  } catch (e) {
    return { error: (e as Error).message };
  }
}

export interface SendArgs {
  campaignId: string | null;
  invitationId?: string | null;
  inviteId?: string | null;
  kind: string;
  to: string;
  subject: string;
  body: string;
}

/** The latest message id the creator sent us in this thread, so our answer threads under it. */
async function threadParent(invitationId: string | null | undefined) {
  if (!invitationId) return null;
  const r = await db()
    .from("emails")
    .select("provider_id")
    .eq("invitation_id", invitationId)
    .eq("direction", "inbound")
    .not("provider_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(1);
  return (r.data?.[0]?.provider_id as string | undefined) || null;
}

/** Record an outbound email in the inbox and deliver it when the delivery mode allows. Never throws on delivery failure. */
export async function sendEmail(a: SendArgs): Promise<EmailRecord> {
  const allowed = config.deliveryMode === "all" || (config.deliveryMode === "manager" && MANAGER_KINDS.has(a.kind));
  let delivery: EmailRecord["delivery"] = "logged";
  let providerId: string | null = null;
  let error: string | null = null;
  if (allowed && RESERVED.test(a.to.trim())) {
    error = "Reserved test domain (e.g. example.com) can't receive mail, so this one was logged only.";
  } else if (allowed) {
    const r = await deliver(a.to, a.subject, a.body, a.kind, { inReplyTo: MANAGER_KINDS.has(a.kind) ? null : await threadParent(a.invitationId) });
    if (r.id) {
      delivery = "sent";
      providerId = r.id;
    } else {
      delivery = "failed";
      error = r.error || "unknown error";
    }
  }
  return must(
    await db()
      .from("emails")
      .insert({
        campaign_id: a.campaignId,
        invitation_id: a.invitationId ?? null,
        invite_id: a.inviteId ?? null,
        direction: "outbound",
        kind: a.kind,
        from_address: fromAddress(),
        to_address: a.to,
        subject: a.subject,
        body: a.body,
        delivery,
        provider_id: providerId,
        error,
      })
      .select()
      .single(),
    "save email",
  );
}

export async function recordInbound(a: {
  campaignId: string;
  invitationId: string;
  inviteId: string;
  from: string;
  subject: string;
  body: string;
  ai: Classification | null;
  messageId?: string | null;
}): Promise<EmailRecord> {
  return must(
    await db()
      .from("emails")
      .insert({
        campaign_id: a.campaignId,
        invitation_id: a.invitationId,
        invite_id: a.inviteId,
        direction: "inbound",
        kind: "creator_reply",
        from_address: a.from,
        to_address: fromAddress(),
        subject: a.subject,
        body: a.body,
        delivery: "received",
        provider_id: a.messageId ?? null,
        ai: a.ai,
      })
      .select()
      .single(),
    "save reply",
  );
}
