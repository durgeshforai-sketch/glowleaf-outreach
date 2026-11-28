import { Resend } from "resend";
import { config } from "./config";
import { db, must } from "./db";
import type { Classification, EmailRecord } from "./types";

const MANAGER_KINDS = new Set(["escalation", "summary", "validation_error"]);
let resend: Resend | null = null;
let lastSend = 0;

function fromAddress() {
  const m = config.emailFrom.match(/<([^>]+)>/);
  return m ? m[1] : config.emailFrom;
}

async function deliver(to: string, subject: string, body: string): Promise<{ id?: string; error?: string }> {
  if (!config.resendKey) return { error: "RESEND_API_KEY not set" };
  resend ??= new Resend(config.resendKey);
  // Resend free tier allows ~2 requests/second.
  const wait = lastSend + 600 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastSend = Date.now();
  const target = config.redirectTo || to;
  const text = config.redirectTo && config.redirectTo !== to ? `${body}\n\n---\n(Test copy. Intended recipient: ${to})` : body;
  try {
    const { data, error } = await resend.emails.send({ from: config.emailFrom, to: [target], subject, text });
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

/** Record an outbound email in the inbox and deliver it through Resend when the delivery mode allows. Never throws on delivery failure. */
export async function sendEmail(a: SendArgs): Promise<EmailRecord> {
  const shouldDeliver = config.deliveryMode === "all" || (config.deliveryMode === "manager" && MANAGER_KINDS.has(a.kind));
  let delivery: EmailRecord["delivery"] = "logged";
  let providerId: string | null = null;
  let error: string | null = null;
  if (shouldDeliver) {
    const r = await deliver(a.to, a.subject, a.body);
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
        ai: a.ai,
      })
      .select()
      .single(),
    "save reply",
  );
}
