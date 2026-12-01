import { classifyReply } from "./classifier";
import { config } from "./config";
import { db, must } from "./db";
import { recordInbound, sendEmail } from "./mailer";
import { parseFee, plainFee } from "./money";
import { parseRoster } from "./roster";
import { decideEscalation, decideReply, decideTimeout, MANAGER_CHOICES, type Decision, type ManagerChoice } from "./rules";
import { tpl } from "./templates";
import { STATUS_LABEL, TERMINAL, type Campaign, type Classification, type EmailRecord, type Invitation, type ValidationIssue } from "./types";

// ----------------------------------------------------------------------------
// Events (activity log shown on the dashboard)
// ----------------------------------------------------------------------------
async function logEvent(campaignId: string, type: string, message: string, inviteId?: string | null, data?: unknown) {
  await db().from("events").insert({ campaign_id: campaignId, invite_id: inviteId ?? null, type, message, data: data ?? null });
}

// ----------------------------------------------------------------------------
// Upload
// ----------------------------------------------------------------------------
export interface UploadResult {
  ok: boolean;
  campaign_id: string | null;
  status: "active" | "complete" | "rejected";
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  manager_notified: boolean;
  invitations: { invite_id: string; creator_id: string; status: string; fee: number | null }[];
  emails_sent: number;
  summary: string | null;
}

export async function createCampaignFromUpload(buf: ArrayBuffer | Buffer, fileName: string): Promise<UploadResult> {
  const parsed = parseRoster(buf, fileName);

  if (!parsed.ok) {
    const campaign = must(
      await db()
        .from("campaigns")
        .insert({ file_name: fileName, status: "rejected", manager_emails: parsed.managerEmails, validation_errors: parsed.errors, warnings: parsed.warnings })
        .select()
        .single(),
      "save rejected upload",
    ) as Campaign;
    await logEvent(campaign.id, "upload_rejected", `Upload rejected with ${parsed.errors.length} problem(s). Nothing was sent to creators.`, null, parsed.errors);
    let notified = false;
    for (const m of parsed.managerEmails) {
      const t = tpl.uploadRejected(fileName, parsed.errors);
      const e = await sendEmail({ campaignId: campaign.id, kind: "validation_error", to: m, ...t });
      notified = notified || e.delivery !== "failed";
    }
    if (!parsed.managerEmails.length)
      await logEvent(campaign.id, "manager_not_notified", "No valid manager email in the file, so the problems are reported here only.");
    return {
      ok: false,
      campaign_id: campaign.id,
      status: "rejected",
      errors: parsed.errors,
      warnings: parsed.warnings,
      manager_notified: notified,
      invitations: [],
      emails_sent: 0,
      summary: null,
    };
  }

  const campaign = must(
    await db()
      .from("campaigns")
      .insert({
        file_name: fileName,
        status: "active",
        manager_emails: [...new Set(parsed.invitations.map((i) => i.manager_email))],
        warnings: parsed.warnings,
        simulated: parsed.replies.length > 0,
      })
      .select()
      .single(),
    "save campaign",
  ) as Campaign;

  const byId = new Map(parsed.creators.map((c) => [c.creator_id.toUpperCase(), c]));
  must(
    await db().from("creators").insert(parsed.creators.map((c) => ({ ...c, campaign_id: campaign.id }))),
    "save creators",
  );
  const firstDue = new Date(Date.now() + config.reminderAfterMin * 60_000).toISOString();
  const rows = parsed.invitations.map((i, idx) => {
    const c = byId.get(i.creator_id.toUpperCase())!;
    return {
      campaign_id: campaign.id,
      position: idx,
      invite_id: i.invite_id,
      creator_id: c.creator_id,
      creator_name: c.name,
      creator_email: c.email,
      niche: c.niche,
      campaign_name: i.campaign,
      deliverables: i.deliverables,
      post_deadline: i.post_deadline,
      manager_email: i.manager_email,
      standard_fee: c.standard_fee,
      max_fee: c.max_fee,
      offered_fee: c.standard_fee,
      state: "awaiting_reply",
      stage: "invite",
      next_action_at: firstDue,
    };
  });
  const invs = must(await db().from("invitations").insert(rows).select(), "save invitations") as Invitation[];
  await logEvent(campaign.id, "upload_accepted", `Roster accepted: ${parsed.creators.length} creators, ${invs.length} invitations.`, null, { warnings: parsed.warnings });

  let sent = 0;
  for (const inv of invs.sort((a, b) => a.position - b.position)) {
    const t = tpl.invite(inv);
    await sendEmail({ campaignId: campaign.id, invitationId: inv.id, inviteId: inv.invite_id, kind: "invite", to: inv.creator_email!, ...t });
    sent++;
    await logEvent(campaign.id, "invited", `Invited ${inv.creator_name} at the standard fee of ${inv.standard_fee}.`, inv.invite_id);
  }

  // Optional scripted replies (simulation / automated testing): play them in order, then let time run out.
  if (parsed.replies.length) {
    // Replies for the same invitation run in order; different invitations run in parallel.
    const groups = new Map<string, string[]>();
    for (const r of parsed.replies) {
      const k = r.invite_id.toUpperCase();
      groups.set(k, [...(groups.get(k) || []), r.message]);
    }
    await Promise.all(
      [...groups.entries()].map(async ([inviteId, msgs]) => {
        for (const message of msgs) await handleReply({ campaignId: campaign.id, inviteId, message });
      }),
    );
    await runToCompletion(campaign.id);
  }

  return buildUploadResult(campaign.id, parsed.warnings, sent);
}

async function buildUploadResult(campaignId: string, warnings: ValidationIssue[], sent: number): Promise<UploadResult> {
  const detail = await getCampaignDetail(campaignId);
  return {
    ok: true,
    campaign_id: campaignId,
    status: detail.campaign.status,
    errors: [],
    warnings,
    manager_notified: false,
    invitations: detail.invitations.map((i) => ({
      invite_id: i.invite_id,
      creator_id: i.creator_id,
      status: STATUS_LABEL[i.state],
      fee: i.state === "confirmed" ? i.agreed_fee : null,
    })),
    emails_sent: sent,
    summary: detail.campaign.summary_text,
  };
}

// ----------------------------------------------------------------------------
// Applying decisions (with optimistic locking so a reply and a timer can't both act)
// ----------------------------------------------------------------------------
async function applyDecision(inv: Invitation, d: Decision, source: string): Promise<boolean> {
  if (d.action === "ignored") return true;
  const now = new Date().toISOString();
  const res = await db()
    .from("invitations")
    .update({ ...d.patch, last_activity_at: now })
    .eq("id", inv.id)
    .eq("last_activity_at", inv.last_activity_at)
    .select();
  const updated = must(res, "update invitation") as Invitation[];
  if (!updated.length) return false; // someone else changed it first
  const fresh = updated[0];
  for (const e of d.emails) {
    const to = e.to === "manager" ? fresh.manager_email! : fresh.creator_email!;
    await sendEmail({ campaignId: inv.campaign_id, invitationId: inv.id, inviteId: inv.invite_id, kind: e.kind, to, subject: e.subject, body: e.body });
  }
  await logEvent(inv.campaign_id, d.action, d.note, inv.invite_id, { source });
  return true;
}

async function loadInvitation(id: string) {
  return must(await db().from("invitations").select().eq("id", id).single(), "load invitation") as Invitation;
}

// ----------------------------------------------------------------------------
// Creator replies
// ----------------------------------------------------------------------------
export class AppError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export interface ReplyResult {
  invite_id: string;
  campaign_id: string;
  status: string;
  action: Decision["action"];
  note: string;
  fee: number | null;
  ai: Classification;
  emails_sent: { kind: string; to: string; subject: string }[];
  campaign_complete: boolean;
  summary: string | null;
}

export async function handleReply(a: { campaignId?: string | null; inviteId: string; message: string; from?: string; messageId?: string | null; subject?: string }): Promise<ReplyResult> {
  const inviteId = (a.inviteId || "").trim();
  if (!inviteId) throw new AppError(400, "invite_id is required.");
  if (typeof a.message !== "string") throw new AppError(400, "message must be text.");

  let q = db().from("invitations").select().ilike("invite_id", inviteId).order("created_at", { ascending: false }).limit(1);
  if (a.campaignId) q = q.eq("campaign_id", a.campaignId);
  const found = must(await q, "find invitation") as Invitation[];
  if (!found.length) throw new AppError(404, `No invitation ${inviteId} found${a.campaignId ? " in this campaign" : ""}.`);
  let inv = found[0];

  const lastOut = must(
    await db().from("emails").select("subject, body").eq("invitation_id", inv.id).eq("direction", "outbound").order("created_at", { ascending: false }).limit(1),
    "load thread",
  ) as { subject: string; body: string }[];

  const ai = await classifyReply(a.message, {
    creatorName: inv.creator_name || "",
    campaign: inv.campaign_name || "",
    deliverables: inv.deliverables || "",
    offeredFee: inv.offered_fee ?? inv.standard_fee,
    stage: inv.stage,
    lastMessageFromBrand: lastOut[0]?.body || "",
  });

  await recordInbound({
    campaignId: inv.campaign_id,
    invitationId: inv.id,
    inviteId: inv.invite_id,
    from: a.from || inv.creator_email || "creator",
    subject: a.subject || `Re: ${lastOut[0]?.subject || `[${inv.invite_id}]`}`,
    body: a.message,
    ai,
    messageId: a.messageId ?? null,
  });

  let decision = decideReply(inv, ai, a.message);
  for (let attempt = 0; attempt < 3; attempt++) {
    if (await applyDecision(inv, decision, "reply")) break;
    inv = await loadInvitation(inv.id);
    decision = decideReply(inv, ai, a.message);
  }
  if (decision.action === "ignored") await logEvent(inv.campaign_id, "ignored", decision.note, inv.invite_id);

  const completed = await checkCompletion(inv.campaign_id);
  const after = await loadInvitation(inv.id);
  const campaign = must(await db().from("campaigns").select().eq("id", inv.campaign_id).single(), "load campaign") as Campaign;
  return {
    invite_id: after.invite_id,
    campaign_id: after.campaign_id,
    status: STATUS_LABEL[after.state],
    action: decision.action,
    note: decision.note,
    fee: after.state === "confirmed" ? after.agreed_fee : null,
    ai,
    emails_sent: decision.emails.map((e) => ({ kind: e.kind, to: e.to === "manager" ? after.manager_email! : after.creator_email!, subject: e.subject })),
    campaign_complete: completed || campaign.status === "complete",
    summary: campaign.summary_text,
  };
}

// ----------------------------------------------------------------------------
// Timers: reminders and no-response
// ----------------------------------------------------------------------------
export async function processDue(campaignId?: string): Promise<number> {
  let q = db().from("invitations").select().eq("state", "awaiting_reply").lte("next_action_at", new Date().toISOString());
  if (campaignId) q = q.eq("campaign_id", campaignId);
  const due = must(await q, "load due invitations") as Invitation[];
  const touched = new Set<string>();
  let n = 0;
  for (const inv of due) {
    if (await applyDecision(inv, decideTimeout(inv), "timer")) {
      n++;
      touched.add(inv.campaign_id);
    }
  }
  for (const c of touched) await checkCompletion(c);
  return n;
}

/** Demo/test helper: pretend the wait time has passed for every open invitation, then run the timers once. */
export async function fastForward(campaignId: string): Promise<number> {
  must(
    await db().from("invitations").update({ next_action_at: new Date(Date.now() - 1000).toISOString() }).eq("campaign_id", campaignId).eq("state", "awaiting_reply").select("id"),
    "fast-forward",
  );
  await logEvent(campaignId, "fast_forward", "Time fast-forwarded: waiting periods treated as elapsed.");
  return processDue(campaignId);
}

/** Fast-forward until every invitation is closed (at most reminder + no-response). */
export async function runToCompletion(campaignId: string) {
  for (let i = 0; i < 3; i++) {
    const open = must(await db().from("invitations").select("id").eq("campaign_id", campaignId).eq("state", "awaiting_reply"), "count open") as unknown[];
    if (!open.length) break;
    await fastForward(campaignId);
  }
  await checkCompletion(campaignId);
}

// ----------------------------------------------------------------------------
// Completion + summary
// ----------------------------------------------------------------------------
export function summaryLines(invs: Invitation[]): string[] {
  return [...invs]
    .sort((a, b) => a.position - b.position)
    .map((i) => `${i.invite_id} | ${STATUS_LABEL[i.state]} | ${i.state === "confirmed" ? plainFee(i.agreed_fee) : "-"}`);
}

export async function checkCompletion(campaignId: string): Promise<boolean> {
  const invs = must(await db().from("invitations").select().eq("campaign_id", campaignId), "load invitations") as Invitation[];
  if (!invs.length || invs.some((i) => !TERMINAL.includes(i.state))) return false;
  const all = summaryLines(invs);
  const text = all.join("\n");
  // Claim the summary so it is only ever sent once.
  const claimed = must(
    await db()
      .from("campaigns")
      .update({ status: "complete", completed_at: new Date().toISOString(), summary_sent_at: new Date().toISOString(), summary_text: text })
      .eq("id", campaignId)
      .is("summary_sent_at", null)
      .select(),
    "complete campaign",
  ) as Campaign[];
  let updated = false;
  if (!claimed.length) {
    // Already summarised. Only a manager decision on an escalation can change a closed invitation,
    // so if the lines differ, send the manager one updated summary (claimed the same way).
    const camp = must(await db().from("campaigns").select().eq("id", campaignId).single(), "load campaign") as Campaign;
    if (camp.status !== "complete") await db().from("campaigns").update({ status: "complete" }).eq("id", campaignId);
    // Unchanged, or the manager is still working through escalations: wait and send one update at the end.
    if (camp.summary_text === text || invs.some((i) => i.state === "escalated")) return false;
    let q = db().from("campaigns").update({ completed_at: new Date().toISOString(), summary_text: text }).eq("id", campaignId);
    q = camp.summary_text === null ? q.is("summary_text", null) : q.eq("summary_text", camp.summary_text);
    const again = must(await q.select(), "update summary") as Campaign[];
    if (!again.length) return false;
    updated = true;
  }
  const managers = [...new Set(invs.map((i) => i.manager_email!).filter(Boolean))];
  for (const m of managers) {
    const lines = summaryLines(invs.filter((i) => i.manager_email === m));
    await sendEmail({ campaignId, kind: "summary", to: m, ...tpl.summary(lines, updated) });
  }
  await logEvent(
    campaignId,
    "summary_sent",
    updated
      ? `Statuses changed after the manager's decision. Updated summary emailed to ${managers.join(", ")}.`
      : `All ${invs.length} invitations accounted for. Summary emailed to ${managers.join(", ")}.`,
  );
  return true;
}

// ----------------------------------------------------------------------------
// Manager decisions on escalations (human gate)
// ----------------------------------------------------------------------------
export async function resolveEscalation(a: { campaignId: string; inviteId: string; decision: string; fee?: unknown; note?: unknown }) {
  const choice = String(a.decision || "").trim().toLowerCase() as ManagerChoice;
  if (!MANAGER_CHOICES.includes(choice)) throw new AppError(400, `decision must be one of: ${MANAGER_CHOICES.join(", ")}.`);
  const inviteId = String(a.inviteId || "").trim();
  if (!inviteId) throw new AppError(400, "invite_id is required.");
  let fee: number | null = null;
  if (a.fee !== undefined && a.fee !== null && a.fee !== "") {
    fee = parseFee(a.fee);
    if (fee === null) throw new AppError(400, "fee must be a number, e.g. 12000.");
  }
  const note = typeof a.note === "string" ? a.note.slice(0, 1000) : "";

  const found = must(
    await db().from("invitations").select().eq("campaign_id", a.campaignId).ilike("invite_id", inviteId).limit(1),
    "find invitation",
  ) as Invitation[];
  if (!found.length) throw new AppError(404, `No invitation ${inviteId} in this campaign.`);
  let inv = found[0];
  if (inv.state !== "escalated") throw new AppError(409, `${inv.invite_id} is ${STATUS_LABEL[inv.state]}, not waiting on a manager decision.`);

  let decision: Decision;
  try {
    decision = decideEscalation(inv, choice, fee, note);
  } catch (e) {
    throw new AppError(422, (e as Error).message);
  }
  let applied = false;
  for (let attempt = 0; attempt < 3 && !applied; attempt++) {
    applied = await applyDecision(inv, decision, "manager");
    if (!applied) {
      inv = await loadInvitation(inv.id);
      if (inv.state !== "escalated") throw new AppError(409, `${inv.invite_id} changed while deciding; it is now ${STATUS_LABEL[inv.state]}.`);
      decision = decideEscalation(inv, choice, fee, note);
    }
  }
  if (!applied) throw new AppError(409, "Could not save the decision, please try again.");

  if (choice === "refuse_request") {
    await db().from("campaigns").update({ status: "active", completed_at: null }).eq("id", inv.campaign_id).eq("status", "complete");
  }
  const summarySent = await checkCompletion(inv.campaign_id);
  const after = await loadInvitation(inv.id);
  const campaign = must(await db().from("campaigns").select().eq("id", inv.campaign_id).single(), "load campaign") as Campaign;
  return {
    invite_id: after.invite_id,
    campaign_id: after.campaign_id,
    status: STATUS_LABEL[after.state],
    action: decision.action,
    note: decision.note,
    fee: after.state === "confirmed" ? after.agreed_fee : null,
    emails_sent: decision.emails.map((e) => ({ kind: e.kind, to: after.creator_email!, subject: e.subject })),
    summary_sent: summarySent,
    campaign_complete: campaign.status === "complete",
    summary: campaign.summary_text,
  };
}

// ----------------------------------------------------------------------------
// Reads
// ----------------------------------------------------------------------------
export interface CampaignDetail {
  campaign: Campaign;
  invitations: Invitation[];
  emails: EmailRecord[];
  events: { id: number; created_at: string; invite_id: string | null; type: string; message: string }[];
  summary_lines: string[];
}

export async function getCampaignDetail(id: string): Promise<CampaignDetail> {
  const c = await db().from("campaigns").select().eq("id", id).maybeSingle();
  const campaign = must(c, "load campaign") as Campaign | null;
  if (!campaign) throw new AppError(404, "Campaign not found.");
  const [invs, emails, events] = await Promise.all([
    db().from("invitations").select().eq("campaign_id", id).order("position"),
    db().from("emails").select().eq("campaign_id", id).order("created_at"),
    db().from("events").select().eq("campaign_id", id).order("created_at"),
  ]);
  const invitations = must(invs, "load invitations") as Invitation[];
  return {
    campaign,
    invitations,
    emails: must(emails, "load emails") as EmailRecord[],
    events: must(events, "load events") as CampaignDetail["events"],
    summary_lines: summaryLines(invitations),
  };
}

export async function listCampaigns() {
  const campaigns = must(await db().from("campaigns").select().order("created_at", { ascending: false }).limit(100), "list campaigns") as Campaign[];
  const ids = campaigns.map((c) => c.id);
  const invs = ids.length
    ? (must(await db().from("invitations").select("campaign_id, state, agreed_fee, standard_fee, max_fee").in("campaign_id", ids), "list invitations") as Pick<
        Invitation,
        "campaign_id" | "state" | "agreed_fee" | "standard_fee" | "max_fee"
      >[])
    : [];
  return campaigns.map((c) => {
    const mine = invs.filter((i) => i.campaign_id === c.id);
    const count = (s: string) => mine.filter((i) => i.state === s).length;
    return {
      ...c,
      totals: {
        invitations: mine.length,
        confirmed: count("confirmed"),
        declined: count("declined"),
        escalated: count("escalated"),
        no_response: count("no_response"),
        in_progress: count("awaiting_reply"),
        confirmed_spend: mine.reduce((s, i) => s + (i.state === "confirmed" ? Number(i.agreed_fee || 0) : 0), 0),
        standard_budget: mine.reduce((s, i) => s + Number(i.standard_fee || 0), 0),
        max_budget: mine.reduce((s, i) => s + Number(i.max_fee || 0), 0),
      },
    };
  });
}
