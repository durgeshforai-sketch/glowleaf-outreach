import { inr } from "./money";
import type { Classification, Invitation, ValidationIssue } from "./types";

type T = { subject: string; body: string };

const first = (inv: Invitation) => (inv.creator_name || "").split(/\s+/)[0] || "there";
const sign = `\n\nWarm regards,\nGlowleaf Creator Partnerships\nGlowleaf Skincare, Mumbai`;
const tag = (inv: Invitation) => `[${inv.invite_id}]`;
const terms = (inv: Invitation) =>
  `Campaign: ${inv.campaign_name}\nDeliverables: ${inv.deliverables}\nPosting deadline: ${inv.post_deadline}`;

export const tpl = {
  invite(inv: Invitation): T {
    return {
      subject: `${tag(inv)} Collaboration invite: ${inv.campaign_name}`,
      body:
        `Hi ${first(inv)},\n\nWe'd love to have you on Glowleaf's upcoming campaign.\n\n${terms(inv)}\nFee: ${inr(inv.standard_fee)}\n\n` +
        `Just reply "Yes" to confirm at ${inr(inv.standard_fee)}, or tell us if you have something else in mind. ` +
        `Please keep ${tag(inv)} in the subject so we can find your reply.` +
        sign,
    };
  },
  reminder(inv: Invitation): T {
    return {
      subject: `${tag(inv)} Reminder: ${inv.campaign_name} collaboration`,
      body:
        `Hi ${first(inv)},\n\nJust following up on our invitation for ${inv.campaign_name} at ${inr(inv.offered_fee)}.\n\n${terms(inv)}\n\n` +
        `Could you reply "Yes" to confirm, or let us know if you'd rather pass? This is our only reminder.` +
        sign,
    };
  },
  clarify(inv: Invitation, wantsFee: boolean): T {
    const ask = wantsFee
      ? `Could you tell us the exact fee you have in mind for this?`
      : `Could you confirm in one line whether you'd like to go ahead at ${inr(inv.offered_fee)}? A simple "Yes" or "No" is perfect.`;
    return {
      subject: `${tag(inv)} Quick clarification: ${inv.campaign_name}`,
      body: `Hi ${first(inv)},\n\nThanks for getting back to us! We want to make sure we understood you correctly. ${ask}\n\n${terms(inv)}` + sign,
    };
  },
  counter(inv: Invitation, asked: number | null): T {
    return {
      subject: `${tag(inv)} Our best offer: ${inv.campaign_name}`,
      body:
        `Hi ${first(inv)},\n\nThank you for sharing your rate${asked ? ` of ${inr(asked)}` : ""}. We really value your work. ` +
        `The most we're able to offer for this campaign is ${inr(inv.max_fee)}, and this is our final offer.\n\n${terms(inv)}\n\n` +
        `Reply "Yes" to confirm at ${inr(inv.max_fee)}.` +
        sign,
    };
  },
  confirm(inv: Invitation, fee: number): T {
    return {
      subject: `${tag(inv)} Confirmed: ${inv.campaign_name} at ${inr(fee)}`,
      body:
        `Hi ${first(inv)},\n\nWonderful, you're confirmed! Here's what we agreed:\n\n${terms(inv)}\nAgreed fee: ${inr(fee)}\n\n` +
        `Our brand manager will follow up with the product and posting details.` +
        sign,
    };
  },
  declinedAck(inv: Invitation): T {
    return {
      subject: `${tag(inv)} Thanks for letting us know`,
      body: `Hi ${first(inv)},\n\nThanks for letting us know. We completely understand, and we hope to work together on a future campaign.` + sign,
    };
  },
  politeNo(inv: Invitation): T {
    return {
      subject: `${tag(inv)} ${inv.campaign_name}: we can't go higher`,
      body:
        `Hi ${first(inv)},\n\nThank you for considering this. Unfortunately we aren't able to go above ${inr(inv.max_fee)} for this campaign, ` +
        `so we'll have to pass this time. We'd love to stay in touch for future collaborations.` +
        sign,
    };
  },
  unclearClose(inv: Invitation): T {
    return {
      subject: `${tag(inv)} Closing this invitation`,
      body:
        `Hi ${first(inv)},\n\nThanks for your reply. As we couldn't confirm the collaboration, we'll close this invitation for now. ` +
        `We hope to work with you on a future campaign.` +
        sign,
    };
  },
  holding(inv: Invitation, items: string): T {
    return {
      subject: `${tag(inv)} Checking with our team`,
      body:
        `Hi ${first(inv)},\n\nThanks for your reply. Your request about ${items} needs a decision from our brand manager, ` +
        `so we've passed it on. She'll get back to you directly.` +
        sign,
    };
  },
  escalation(inv: Invitation, items: string, reply: string, ai: Classification): T {
    return {
      subject: `ESCALATION [${inv.invite_id}]`,
      body:
        `Invitation ${inv.invite_id} needs your decision.\n\n` +
        `Creator: ${inv.creator_name} (${inv.creator_id}, ${inv.creator_email})\n${terms(inv)}\n` +
        `Standard fee: ${inr(inv.standard_fee)} | Approved max: ${inr(inv.max_fee)} | Currently offered: ${inr(inv.offered_fee)}\n` +
        (ai.fee ? `Fee mentioned by creator: ${inr(ai.fee)}\n` : "") +
        `\nWhy escalated: the creator asked for ${items}, which the brief does not cover. ` +
        `We have not agreed to it or turned it down; the creator was told you will get back to them.\n\n` +
        `Creator's reply:\n"""\n${reply.trim()}\n"""\n\n` +
        `To decide, reply to this email with one of:\n` +
        `  APPROVE ${inv.offered_fee ?? inv.standard_fee}   (agree to the request and confirm at that fee, up to ${inr(inv.max_fee)})\n` +
        `  REFUSE   (say no to the request, keep the original offer open)\n` +
        `  DECLINE  (politely end the conversation)\n` +
        `or use the buttons on the dashboard.\n\n— Glowleaf outreach assistant`,
    };
  },
  summary(lines: string[], updated = false): T {
    return { subject: updated ? "Creator outreach summary (updated)" : "Creator outreach summary", body: lines.join("\n") };
  },
  managerApproved(inv: Invitation, fee: number, items: string, note: string): T {
    return {
      subject: `${tag(inv)} Confirmed: ${inv.campaign_name} at ${inr(fee)}`,
      body:
        `Hi ${first(inv)},\n\nGood news: our brand manager has approved your request for ${items}. You're confirmed! Here's what we agreed:\n\n` +
        `${terms(inv)}\nIncludes: ${items}\nAgreed fee: ${inr(fee)}\n` +
        managerNote(note) +
        `\nOur brand manager will follow up with the product and posting details.` +
        sign,
    };
  },
  managerRefusedRequest(inv: Invitation, items: string, note: string): T {
    return {
      subject: `${tag(inv)} Update on your request: ${inv.campaign_name}`,
      body:
        `Hi ${first(inv)},\n\nThanks for your patience. Our brand manager has looked at your request, and we aren't able to include ${items} in this campaign. ` +
        `We'd still love to work with you on the original terms:\n\n${terms(inv)}\nFee: ${inr(inv.offered_fee)}\n` +
        managerNote(note) +
        `\nJust reply "Yes" to confirm at ${inr(inv.offered_fee)}, or let us know if you'd rather pass.` +
        sign,
    };
  },
  managerDeclined(inv: Invitation, items: string, note: string): T {
    return {
      subject: `${tag(inv)} ${inv.campaign_name}: update from our team`,
      body:
        `Hi ${first(inv)},\n\nThanks for your patience. Our brand manager has reviewed your request for ${items}, and unfortunately we can't make it work for this campaign, ` +
        `so we'll pass this time.\n` +
        managerNote(note) +
        `\nWe'd love to stay in touch for future collaborations.` +
        sign,
    };
  },
  uploadRejected(fileName: string, errors: ValidationIssue[]): T {
    return {
      subject: `Roster upload rejected: ${errors.length} problem${errors.length === 1 ? "" : "s"} found`,
      body:
        `Your roster "${fileName}" could not be processed, so no emails were sent to any creator.\n\n` +
        `Please fix the following and upload it again:\n\n` +
        errors.map((e, i) => `${i + 1}. ${e.message}`).join("\n") +
        `\n\n— Glowleaf outreach assistant`,
    };
  },
};

function managerNote(note: string) {
  const n = (note || "").trim();
  return n ? `\nA note from our brand manager: ${n}\n` : "";
}

export function describeSpecial(s: string[]): string {
  const map: Record<string, string> = { exclusivity: "exclusivity", usage_rights: "rights to reuse their content in ads" };
  return s.map((x) => map[x] || x).join(" and ");
}
