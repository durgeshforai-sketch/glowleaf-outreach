import { ImapFlow } from "imapflow";
import { simpleParser, type ParsedMail } from "mailparser";
import { config } from "./config";
import { db, must } from "./db";
import { handleReply, resolveEscalation } from "./engine";
import { fromAddress, usingGmail } from "./mailer";
import type { Invitation } from "./types";

/**
 * INPUT STEP — real creator replies.
 * Reads the agent's mailbox over IMAP, picks out replies whose subject carries an
 * invite ID ([INV-001]) and whose sender is that invitation's creator (or its manager),
 * and feeds the reply text into the same pipeline as the API.
 * Every message is claimed in `inbound_messages` first, so it is handled exactly once.
 */

const INVITE_RE = /\b(INV-\d+)\b/i;

/** Keep only what the person wrote: drop quoted history and signatures added by mail clients. */
export function stripQuoted(text: string): string {
  let t0 = (text || "").replace(/\r\n/g, "\n");
  // "On <date>, <name> <address> wrote:" — mail clients wrap it over up to 4 lines.
  const attribution = t0.search(/(^|\n)[ \t>]*On\s[^\n]*(?:\n[^\n]*){0,3}?\s*wrote:\s*(\n|$)/i);
  if (attribution >= 0) t0 = t0.slice(0, attribution);
  const lines = t0.split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const t = l.trim();
    if (/^>/.test(t)) break;
    if (/^On .{0,200}wrote:\s*$/i.test(t)) break;
    if (/^On .{0,200}$/i.test(t) && /wrote:\s*$/i.test((lines[i + 1] || "").trim())) break;
    if (/^-{2,}\s*Original Message\s*-{2,}/i.test(t)) break;
    if (/^_{5,}$/.test(t)) break;
    if (/^From:\s.+/i.test(t) && out.length) break;
    if (/^Sent from my /i.test(t)) break;
    if (t === "--") break;
    out.push(l);
  }
  return out.join("\n").trim();
}

function decodeEntities(t: string) {
  return t
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

const STALE_CLAIM_MS = 5 * 60_000; // a claim older than this was cut off mid-way (e.g. a timeout) and is retried
const TIME_BUDGET_MS = 230_000; // stop starting new messages in time to finish inside the function limit

async function claim(messageId: string, from: string, subject: string, inviteId: string | null) {
  const r = await db().from("inbound_messages").insert({ message_id: messageId, from_address: from, subject, invite_id: inviteId });
  if (!r.error) return true;
  // Already there: take it over only if an earlier run claimed it and never finished.
  const retake = await db()
    .from("inbound_messages")
    .update({ created_at: new Date().toISOString(), note: "retrying an unfinished claim" })
    .eq("message_id", messageId)
    .eq("status", "claimed")
    .lt("created_at", new Date(Date.now() - STALE_CLAIM_MS).toISOString())
    .select("message_id");
  return !!retake.data?.length;
}

async function mark(messageId: string, status: string, note: string) {
  await db().from("inbound_messages").update({ status, note: note.slice(0, 500) }).eq("message_id", messageId);
}

/** Manager answering an ESCALATION email: approve [fee] / refuse (keep offer) / decline. */
function managerChoice(text: string): { decision: "approve" | "refuse_request" | "decline"; fee: number | null } | null {
  const t = text.toLowerCase();
  const feeMatch = t.match(/(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+|\d{3,7})(?:\s*(k))?/i);
  let fee: number | null = null;
  if (feeMatch) {
    fee = Number(feeMatch[1].replace(/,/g, ""));
    if (feeMatch[2]) fee *= 1000;
    if (fee < 500) fee = null;
  }
  if (/\b(refuse|keep (the )?(original )?offer|original terms|without (the )?(exclusiv|usage|ad))/.test(t)) return { decision: "refuse_request", fee: null };
  if (/^\s*no\b/.test(t) || /\b(decline|reject|don'?t proceed|do not proceed|drop (them|her|him)|not approved|no go)\b/.test(t)) return { decision: "decline", fee: null };
  if (/\b(approve|approved|go ahead|yes|ok(ay)?|fine|agreed?)\b/.test(t)) return { decision: "approve", fee };
  return null;
}

export interface PollResult {
  enabled: boolean;
  checked: number;
  processed: number;
  ignored: number;
  errors: string[];
}

let polling: Promise<PollResult> | null = null;

/** Poll the inbox once. Concurrent calls in the same instance share one run. */
export function pollInbox(): Promise<PollResult> {
  polling ??= doPoll().finally(() => {
    polling = null;
  });
  return polling;
}

async function doPoll(): Promise<PollResult> {
  const res: PollResult = { enabled: usingGmail(), checked: 0, processed: 0, ignored: 0, errors: [] };
  if (!res.enabled) return res;

  // Only bother connecting when some invitation could still receive a reply.
  const open = must(
    await db().from("invitations").select("id").in("state", ["awaiting_reply", "escalated"]).limit(1),
    "check open invitations",
  ) as unknown[];
  if (!open.length) return res;

  const me = fromAddress();
  const client = new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: config.gmailUser, pass: config.gmailAppPassword },
    logger: false,
  });
  const found: { uid: number; messageId: string; from: string; subject: string; date: Date }[] = [];
  try {
    await client.connect();
    const lock = await client.getMailboxLock("INBOX");
    try {
      const since = new Date(Date.now() - config.inboxLookbackDays * 86_400_000);
      let uids: number[] = [];
      try {
        uids = ((await client.search({ gmraw: `subject:INV newer_than:${Math.max(1, Math.ceil(config.inboxLookbackDays))}d` }, { uid: true })) || []) as number[];
      } catch {
        uids = ((await client.search({ since, subject: "INV-" }, { uid: true })) || []) as number[];
      }
      if (uids.length) {
        for await (const m of client.fetch(uids.slice(-200), { envelope: true, uid: true }, { uid: true })) {
          const env = m.envelope;
          const subject = env?.subject || "";
          const from = (env?.from?.[0]?.address || "").toLowerCase();
          if (!INVITE_RE.test(subject) || !from) continue;
          // Our own address: only a reply (Re: ...) can be someone answering; the rest are copies of what we sent.
          if (from === me && !/^\s*(re|aw|sv)\s*:/i.test(subject)) continue;
          found.push({ uid: m.uid, messageId: env?.messageId || `uid-${m.uid}-${from}-${subject}`, from, subject, date: env?.date ? new Date(env.date) : new Date() });
        }
      }
      res.checked = found.length;

      // Skip anything we have already claimed, and anything we sent ourselves (mail to our own address lands in the inbox too).
      const ids = found.map((f) => f.messageId);
      const seen = new Set<string>();
      for (let i = 0; i < ids.length; i += 100) {
        const chunk = ids.slice(i, i + 100);
        const r = await db().from("inbound_messages").select("message_id, status, created_at").in("message_id", chunk);
        (r.data || []).forEach((x: { message_id: string; status: string; created_at: string }) => {
          const stale = x.status === "claimed" && Date.now() - new Date(x.created_at).getTime() > STALE_CLAIM_MS;
          if (!stale) seen.add(x.message_id);
        });
        const o = await db().from("emails").select("provider_id").eq("direction", "outbound").in("provider_id", chunk);
        (o.data || []).forEach((x: { provider_id: string }) => seen.add(x.provider_id));
      }

      // Oldest first, so a creator's messages are handled in the order they were sent.
      const started = Date.now();
      for (const f of found.filter((x) => !seen.has(x.messageId)).sort((a, b) => a.date.getTime() - b.date.getTime())) {
        if (Date.now() - started > TIME_BUDGET_MS) break; // the rest are picked up by the next minute's run
        const inviteId = subjectInvite(f.subject);
        if (!(await claim(f.messageId, f.from, f.subject, inviteId))) continue;
        try {
          const dl = await client.download(String(f.uid), undefined, { uid: true });
          if (!dl?.content) throw new Error("Could not download the message.");
          const parsed: ParsedMail = await simpleParser(dl.content);
          const raw = decodeEntities(
            parsed.text ||
              (typeof parsed.html === "string"
                ? parsed.html.replace(/<(br|\/p|\/div|\/blockquote)[^>]*>/gi, "\n").replace(/<blockquote[\s\S]*$/i, "").replace(/<[^>]+>/g, "")
                : ""),
          );
          const body = stripQuoted(raw);
          const outcome = await route(f, inviteId!, body);
          await mark(f.messageId, outcome.status, outcome.note);
          if (outcome.status === "processed") res.processed++;
          else res.ignored++;
        } catch (e) {
          await mark(f.messageId, "failed", (e as Error).message);
          res.errors.push(`${f.subject}: ${(e as Error).message}`);
        }
      }
    } finally {
      lock.release();
    }
  } catch (e) {
    res.errors.push((e as Error).message);
  } finally {
    await client.logout().catch(() => {});
  }
  return res;
}

function subjectInvite(subject: string) {
  const m = subject.match(INVITE_RE);
  return m ? m[1].toUpperCase() : null;
}

async function route(f: { messageId: string; from: string; subject: string; date: Date }, inviteId: string, body: string) {
  // The creator of the latest invitation with this ID, sent before this reply arrived.
  const invs = must(
    await db().from("invitations").select().ilike("invite_id", inviteId).lte("created_at", f.date.toISOString()).order("created_at", { ascending: false }).limit(20),
    "find invitation",
  ) as Invitation[];
  const isEscalationThread = /ESCALATION/i.test(f.subject);
  const creatorInv = isEscalationThread ? undefined : invs.find((i) => (i.creator_email || "").toLowerCase() === f.from);
  if (creatorInv) {
    const r = await handleReply({ campaignId: creatorInv.campaign_id, inviteId, message: body, from: f.from, messageId: f.messageId, subject: f.subject });
    return { status: "processed", note: `${r.invite_id} → ${r.status} (${r.action})` };
  }
  const managerInv = invs.find((i) => (i.manager_email || "").toLowerCase() === f.from && i.state === "escalated");
  if (managerInv) {
    const choice = managerChoice(body);
    if (!choice) return { status: "ignored", note: "Manager reply did not say approve / refuse / decline; left for the dashboard." };
    const r = await resolveEscalation({ campaignId: managerInv.campaign_id, inviteId, decision: choice.decision, fee: choice.fee, note: "" });
    return { status: "processed", note: `Manager decision by email: ${r.invite_id} → ${r.status}` };
  }
  return { status: "ignored", note: invs.length ? "Sender is not this invitation's creator or manager." : "No invitation with this ID." };
}
