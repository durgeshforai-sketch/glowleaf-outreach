import { config } from "./config";
import { describeSpecial, tpl } from "./templates";
import { TERMINAL, type Classification, type Invitation } from "./types";

/**
 * PROCESSING STEP — the negotiation rulebook. Pure functions, no AI, no I/O.
 * Given the invitation's current state and the AI's label of the reply,
 * decide what happens next. Every fee decision is made here, so the
 * approved maximum can never be exceeded.
 */

export interface OutEmail {
  kind: string;
  to: "creator" | "manager";
  subject: string;
  body: string;
}

export interface Decision {
  action:
    | "ignored"
    | "opted_out"
    | "declined"
    | "escalated"
    | "confirmed"
    | "countered"
    | "clarification"
    | "polite_no"
    | "unclear_close"
    | "reminder"
    | "no_response"
    | "manager_approved"
    | "manager_refused_request"
    | "manager_declined";
  patch: Partial<Invitation>;
  emails: OutEmail[];
  note: string;
}

const minutesFromNow = (m: number) => new Date(Date.now() + m * 60_000).toISOString();

/** Does the invitation's brief already cover this request? (Then it is not "outside the brief".) */
function coveredByBrief(inv: Invitation, req: string) {
  const d = `${inv.deliverables || ""} ${inv.campaign_name || ""}`.toLowerCase();
  if (req === "exclusivity") return /exclusiv/.test(d);
  if (req === "usage_rights") return /(usage|reuse|re-use|whitelist|paid ads?|ad rights|licens)/.test(d);
  return false;
}

export function decideReply(inv: Invitation, ai: Classification, replyText: string): Decision {
  if (TERMINAL.includes(inv.state)) {
    return { action: "ignored", patch: {}, emails: [], note: `Reply received after the invitation was closed (${inv.state}); no action taken.` };
  }
  const offered = inv.offered_fee ?? inv.standard_fee;

  if (ai.intent === "opt_out") {
    return {
      action: "opted_out",
      patch: { state: "declined", opted_out: true, next_action_at: null, outcome_reason: "Asked not to be emailed again" },
      emails: [],
      note: "Creator asked not to be contacted again. Marked DECLINED; no further emails will be sent.",
    };
  }

  if (ai.intent === "decline") {
    return {
      action: "declined",
      patch: { state: "declined", next_action_at: null, outcome_reason: "Creator declined" },
      emails: [{ kind: "decline", to: "creator", ...tpl.declinedAck(inv) }],
      note: "Creator declined the invitation.",
    };
  }

  const special = ai.special_requests.filter((s) => !coveredByBrief(inv, s));
  if (special.length) {
    const items = describeSpecial(special);
    return {
      action: "escalated",
      patch: { state: "escalated", next_action_at: null, escalation_reason: items, outcome_reason: `Asked for ${items}` },
      emails: [
        { kind: "escalation", to: "manager", ...tpl.escalation(inv, items, replyText, ai) },
        { kind: "holding", to: "creator", ...tpl.holding(inv, items) },
      ],
      note: `Creator asked for ${items}, which the brief doesn't cover. Escalated to the manager without agreeing or refusing.`,
    };
  }

  if (ai.intent === "accept") {
    const fee = ai.fee ?? offered;
    if (fee <= offered) return confirm(inv, fee);
    return counter(inv, fee);
  }

  if (ai.intent === "counter") {
    if (ai.fee !== null) return counter(inv, ai.fee);
    // Wants more but named no number.
    if (inv.countered) return politeNo(inv, "Still wanted more than the final offer");
    return unclear(inv, true);
  }

  return unclear(inv, false);
}

function confirm(inv: Invitation, fee: number): Decision {
  if (fee > inv.max_fee) throw new Error(`Refusing to confirm ${inv.invite_id} above approved maximum`);
  return {
    action: "confirmed",
    patch: { state: "confirmed", agreed_fee: fee, next_action_at: null, outcome_reason: `Agreed at ${fee}` },
    emails: [{ kind: "confirmation", to: "creator", ...tpl.confirm(inv, fee) }],
    note: `Deal confirmed at ${fee} (standard ${inv.standard_fee}, max ${inv.max_fee}).`,
  };
}

function counter(inv: Invitation, asked: number): Decision {
  if (asked <= inv.max_fee) return confirm(inv, asked);
  if (!inv.countered) {
    const next = { ...inv, offered_fee: inv.max_fee };
    return {
      action: "countered",
      patch: { countered: true, offered_fee: inv.max_fee, stage: "counter", next_action_at: minutesFromNow(config.reminderAfterMin) },
      emails: [{ kind: "counter", to: "creator", ...tpl.counter(next, asked) }],
      note: `Creator asked for ${asked}, above the approved max. Came back once with the max (${inv.max_fee}).`,
    };
  }
  return politeNo(inv, `Asked for ${asked} after the final offer of ${inv.max_fee}`);
}

function politeNo(inv: Invitation, reason: string): Decision {
  return {
    action: "polite_no",
    patch: { state: "declined", next_action_at: null, outcome_reason: reason },
    emails: [{ kind: "decline", to: "creator", ...tpl.politeNo(inv) }],
    note: `${reason}. Sent a polite no. Marked DECLINED.`,
  };
}

function unclear(inv: Invitation, wantsFee: boolean): Decision {
  if (!inv.clarification_asked) {
    return {
      action: "clarification",
      patch: { clarification_asked: true, stage: "clarification", next_action_at: minutesFromNow(config.reminderAfterMin) },
      emails: [{ kind: "clarification", to: "creator", ...tpl.clarify(inv, wantsFee) }],
      note: wantsFee ? "Creator wants more but gave no number. Asked once for their fee." : "Reply was unclear. Asked once for clarification.",
    };
  }
  return {
    action: "unclear_close",
    patch: { state: "declined", next_action_at: null, outcome_reason: "Still unclear after clarification" },
    emails: [{ kind: "decline", to: "creator", ...tpl.unclearClose(inv) }],
    note: "Reply still unclear after one clarification. Treated as a no.",
  };
}

/** No reply by the time next_action_at passed. */
export function decideTimeout(inv: Invitation): Decision {
  if (TERMINAL.includes(inv.state)) return { action: "ignored", patch: {}, emails: [], note: "" };
  if (!inv.reminder_sent) {
    return {
      action: "reminder",
      patch: { reminder_sent: true, next_action_at: minutesFromNow(config.noResponseAfterMin) },
      emails: [{ kind: "reminder", to: "creator", ...tpl.reminder({ ...inv, offered_fee: inv.offered_fee ?? inv.standard_fee }) }],
      note: "No reply yet. Sent the one reminder.",
    };
  }
  return {
    action: "no_response",
    patch: { state: "no_response", next_action_at: null, outcome_reason: "No reply after reminder" },
    emails: [],
    note: "Still no reply after the reminder. Marked NO_RESPONSE; will not be contacted again.",
  };
}

export type ManagerChoice = "approve" | "refuse_request" | "decline";
export const MANAGER_CHOICES: ManagerChoice[] = ["approve", "refuse_request", "decline"];

/**
 * HUMAN GATE — the manager's decision on an escalated invitation.
 * Even here the approved maximum is a hard limit: approving above it is refused.
 */
export function decideEscalation(inv: Invitation, choice: ManagerChoice, fee: number | null, note = ""): Decision {
  if (inv.state !== "escalated") throw new Error(`${inv.invite_id} is not waiting on a manager decision (status ${inv.state}).`);
  const items = inv.escalation_reason || "the extra request";
  const offered = inv.offered_fee ?? inv.standard_fee;

  if (choice === "approve") {
    const f = fee ?? offered;
    if (!Number.isFinite(f) || f <= 0) throw new Error("The fee must be a positive number.");
    if (f > inv.max_fee) throw new Error(`The fee ${f} is above ${inv.invite_id}'s approved maximum of ${inv.max_fee}.`);
    return {
      action: "manager_approved",
      patch: { state: "confirmed", agreed_fee: f, offered_fee: f, next_action_at: null, outcome_reason: `Manager approved ${items}; agreed at ${f}` },
      emails: [{ kind: "confirmation", to: "creator", ...tpl.managerApproved(inv, f, items, note) }],
      note: `Manager approved ${items}. Deal confirmed at ${f} (standard ${inv.standard_fee}, max ${inv.max_fee}).`,
    };
  }
  if (choice === "refuse_request") {
    return {
      action: "manager_refused_request",
      patch: {
        state: "awaiting_reply",
        stage: "manager_terms",
        reminder_sent: false,
        next_action_at: minutesFromNow(config.reminderAfterMin),
        outcome_reason: null,
      },
      emails: [{ kind: "manager_update", to: "creator", ...tpl.managerRefusedRequest({ ...inv, offered_fee: offered }, items, note) }],
      note: `Manager turned down ${items} but kept the offer of ${offered} open. Waiting for the creator's answer.`,
    };
  }
  return {
    action: "manager_declined",
    patch: { state: "declined", next_action_at: null, outcome_reason: `Manager declined ${items}` },
    emails: [{ kind: "decline", to: "creator", ...tpl.managerDeclined(inv, items, note) }],
    note: `Manager declined ${items}. Creator told politely. Marked DECLINED.`,
  };
}
