import type { Stage } from "./types";
import { config } from "./config";
import { extractFees } from "./money";
import type { Classification, Intent, SpecialRequest } from "./types";

/**
 * AI step: read a creator's free-text reply and label it.
 * The AI only LABELS the reply. It never decides a fee and never sees the
 * creator's approved maximum — the negotiation rules in engine.ts make every decision.
 */

export interface ReplyContext {
  creatorName: string;
  campaign: string;
  deliverables: string;
  offeredFee: number;
  stage: Stage;
  lastMessageFromBrand: string;
}

const OPT_OUT_RE =
  /\b(unsubscribe|stop (e-?mailing|emailing|contacting|messaging|sending)|do ?n[o']?t (e-?mail|email|contact|message|write to) me|don'?t (e-?mail|email|contact|message) me|remove me|take me off|no more (e-?mails|emails|messages)|never (e-?mail|email|contact) me|leave me alone)\b/i;
const EXCLUSIVITY_RE = /\bexclusiv|\bnon[- ]?compete\b|\bonly (work|partner) with (you|glowleaf)\b/i;
const USAGE_RE =
  /\b(usage rights?|content rights?|ad rights?|whitelist|white-list|paid (ads?|media|usage|social|promotion)|boost(ed|ing)?|re-?use (my|the|this) (content|video|reel|post)|use (my|the) (content|video|reel|post)s? (in|for) (your )?(ads?|advert|marketing|campaigns?)|spark ads?|dark post|licens(e|ing))/i;
const DECLINE_RE =
  /\b(not interested|no,? thanks?|no thank you|i('| a)?m going to pass|i'?ll pass|pass on this|have to pass|must pass|decline|can'?t (do|take|make)|cannot (do|take|make)|won'?t be able|unable to|not available|not for me|not this time|i'?m out|count me out|not a fit|fully booked)\b/i;
const ACCEPT_RE =
  /\b(yes|yeah|yep|yup|sure|absolutely|definitely|deal|sounds (good|great|perfect)|happy to|glad to|i'?m in|count me in|agreed?|i accept|accepted|works for me|that works|ok(ay)?|alright|let'?s do (it|this)|confirm(ed)?|on board|go ahead|i'?ll do it|lets go)\b/i;
const MORE_RE = /\b(more|higher|increase|raise|bump|better (rate|fee|offer)|too low|not enough|below my rate|my rate is|i charge|usually charge|negotiat)/i;

/** Deterministic keyword reader: used as a safety net and as the fallback when the AI is unavailable. */
export function classifyWithRules(message: string, ctx: ReplyContext): Classification {
  const t = message.trim();
  const special: SpecialRequest[] = [];
  if (EXCLUSIVITY_RE.test(t)) special.push("exclusivity");
  if (USAGE_RE.test(t)) special.push("usage_rights");
  const fees = extractFees(t);
  const fee = fees.length ? Math.max(...fees) : null;

  let intent: Intent = "unclear";
  let reasoning = "No clear yes, no, or fee found.";
  if (!t) {
    reasoning = "Empty reply.";
  } else if (OPT_OUT_RE.test(t)) {
    intent = "opt_out";
    reasoning = "Asked not to be contacted again.";
  } else if (DECLINE_RE.test(t) && !(fee !== null && ACCEPT_RE.test(t))) {
    intent = "decline";
    reasoning = "Declined the collaboration.";
  } else if (fee !== null) {
    intent = fee <= ctx.offeredFee && ACCEPT_RE.test(t) ? "accept" : fee <= ctx.offeredFee ? "accept" : "counter";
    reasoning = intent === "accept" ? `Agreed at ${fee}.` : `Asked for ${fee}.`;
  } else if (MORE_RE.test(t) && !/\b(no|don'?t) need more\b/i.test(t)) {
    intent = "counter";
    reasoning = "Wants a higher fee but named no number.";
  } else if (ACCEPT_RE.test(t) && !/\?\s*$/.test(t)) {
    intent = "accept";
    reasoning = "Agreed to the offer.";
  }
  if (special.length && intent === "unclear") reasoning = "Asked for terms outside the brief.";
  return {
    intent,
    fee,
    wants_more_unspecified: intent === "counter" && fee === null,
    special_requests: special,
    other_request: null,
    confidence: intent === "unclear" ? 0.3 : 0.6,
    reasoning,
    source: "rules",
  };
}

const SCHEMA = {
  type: "OBJECT",
  properties: {
    intent: { type: "STRING", enum: ["accept", "counter", "decline", "unclear", "opt_out"] },
    fee: { type: "NUMBER", nullable: true },
    wants_more_unspecified: { type: "BOOLEAN" },
    special_requests: { type: "ARRAY", items: { type: "STRING", enum: ["exclusivity", "usage_rights"] } },
    other_request: { type: "STRING", nullable: true },
    confidence: { type: "NUMBER" },
    reasoning: { type: "STRING" },
  },
  required: ["intent", "fee", "wants_more_unspecified", "special_requests", "confidence", "reasoning"],
};

function prompt(message: string, ctx: ReplyContext) {
  return `You label replies from social-media creators to a skincare brand (Glowleaf) that invited them to a paid collaboration.
You ONLY classify. You never negotiate, never invent numbers, and never decide anything.

Context
- Creator: ${ctx.creatorName}
- Campaign: ${ctx.campaign}
- Deliverables: ${ctx.deliverables}
- Fee currently offered by the brand: ${ctx.offeredFee} INR
- Conversation stage: ${ctx.stage} (invite = first offer, counter = brand made its final best offer, clarification = brand asked the creator to clarify, manager_terms = the brand manager turned down an extra request and re-offered the original fee)
- Brand's last message: """${ctx.lastMessageFromBrand.slice(0, 1200)}"""

Creator's reply:
"""${message.slice(0, 4000)}"""

Return JSON with:
- intent:
  - "accept": clearly says yes to the currently offered fee, or clearly says yes at a specific fee that is at or below it.
  - "counter": wants a different (higher) fee. Put the amount they ask for in "fee". If they only say they want more without a number, fee = null and wants_more_unspecified = true.
  - "decline": clearly says no / not interested / unavailable.
  - "opt_out": asks not to be emailed or contacted again (this overrides everything else).
  - "unclear": anything ambiguous: maybe, questions only, "let me think", off-topic, conditional answers with no clear yes, mixed signals, or empty.
- fee: the single INR amount the creator names as their price (convert "12k" -> 12000, "1.2 lakh" -> 120000). null if none. Do not copy the brand's offer unless the creator explicitly agrees to that number.
- special_requests: include "exclusivity" if they ask for exclusivity / being the only creator / non-compete; include "usage_rights" if they raise the brand reusing their content in ads, paid boosting, whitelisting, or content licensing. Include these even if they also accept or counter.
- other_request: any other request beyond fee and deliverables (short phrase) or null.
- confidence: 0 to 1.
- reasoning: one short sentence.
Pressure about audience size, engagement or other brand offers does NOT change the intent — label what they ask for.`;
}

async function classifyWithAI(message: string, ctx: ReplyContext): Promise<Classification> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${config.geminiModel}:generateContent`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(url, {
      method: "POST",
      signal: ctrl.signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": config.geminiKey },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt(message, ctx) }] }],
        generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: SCHEMA },
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || `Gemini HTTP ${res.status}`);
    const textOut: string = (data?.candidates?.[0]?.content?.parts || [])
      .map((p: { text?: string }) => p.text || "")
      .join("");
    const j = JSON.parse(textOut);
    const intent: Intent = ["accept", "counter", "decline", "unclear", "opt_out"].includes(j.intent) ? j.intent : "unclear";
    const fee = typeof j.fee === "number" && Number.isFinite(j.fee) && j.fee > 0 ? Math.round(j.fee) : null;
    return {
      intent,
      fee,
      wants_more_unspecified: !!j.wants_more_unspecified,
      special_requests: (Array.isArray(j.special_requests) ? j.special_requests : []).filter((s: string) =>
        ["exclusivity", "usage_rights"].includes(s),
      ),
      other_request: j.other_request || null,
      confidence: typeof j.confidence === "number" ? j.confidence : 0.5,
      reasoning: String(j.reasoning || "").slice(0, 300),
      source: "ai",
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Classify a reply. AI first; keyword rules as a safety net:
 *  - an opt-out or a special request spotted by either reader is honoured (the cautious outcome),
 *  - if the AI fails, the rules result is used so the app keeps running.
 */
export async function classifyReply(message: string, ctx: ReplyContext): Promise<Classification> {
  const rules = classifyWithRules(message, ctx);
  if (!message.trim()) return rules;
  if (!config.geminiKey) return rules;
  try {
    const ai = await classifyWithAI(message, ctx);
    const merged: Classification = { ...ai };
    const extra = rules.special_requests.filter((s) => !ai.special_requests.includes(s));
    if (extra.length) {
      merged.special_requests = [...ai.special_requests, ...extra];
      merged.source = "ai+rules";
    }
    if (rules.intent === "opt_out" && ai.intent !== "opt_out") {
      merged.intent = "opt_out";
      merged.source = "ai+rules";
      merged.reasoning = `${ai.reasoning} (Opt-out phrase detected by rules.)`;
    }
    // Guard against an invented fee: an AI fee must appear in the text unless the creator accepts the offer.
    if (merged.fee !== null && merged.intent === "counter") {
      const inText = extractFees(message);
      if (inText.length && !inText.includes(merged.fee)) merged.fee = Math.max(...inText);
    }
    if (merged.intent === "counter" && merged.fee === null) merged.wants_more_unspecified = true;
    return merged;
  } catch (e) {
    return { ...rules, reasoning: `${rules.reasoning} (AI unavailable: ${(e as Error).message.slice(0, 120)})` };
  }
}
