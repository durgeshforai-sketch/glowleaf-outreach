export type FinalStatus = "CONFIRMED" | "DECLINED" | "NO_RESPONSE" | "ESCALATED";
export type InvitationState = "awaiting_reply" | "confirmed" | "declined" | "no_response" | "escalated";
export type Stage = "invite" | "counter" | "clarification" | "manager_terms";

export const TERMINAL: InvitationState[] = ["confirmed", "declined", "no_response", "escalated"];

export const STATUS_LABEL: Record<InvitationState, string> = {
  awaiting_reply: "IN_PROGRESS",
  confirmed: "CONFIRMED",
  declined: "DECLINED",
  no_response: "NO_RESPONSE",
  escalated: "ESCALATED",
};

export interface CreatorRow {
  creator_id: string;
  name: string;
  email: string;
  niche: string;
  standard_fee: number;
  max_fee: number;
}

export interface InvitationRow {
  invite_id: string;
  creator_id: string;
  campaign: string;
  deliverables: string;
  post_deadline: string;
  manager_email: string;
}

export interface ScriptedReply {
  invite_id: string;
  message: string;
}

export interface ValidationIssue {
  code: string;
  message: string;
  sheet?: string;
  row?: number;
  field?: string;
}

export interface Invitation {
  id: string;
  campaign_id: string;
  position: number;
  invite_id: string;
  creator_id: string;
  creator_name: string | null;
  creator_email: string | null;
  niche: string | null;
  campaign_name: string | null;
  deliverables: string | null;
  post_deadline: string | null;
  manager_email: string | null;
  standard_fee: number;
  max_fee: number;
  state: InvitationState;
  stage: Stage;
  offered_fee: number | null;
  agreed_fee: number | null;
  countered: boolean;
  clarification_asked: boolean;
  reminder_sent: boolean;
  opted_out: boolean;
  escalation_reason: string | null;
  outcome_reason: string | null;
  next_action_at: string | null;
  last_activity_at: string;
  created_at: string;
}

export interface Campaign {
  id: string;
  created_at: string;
  file_name: string | null;
  status: "active" | "complete" | "rejected";
  manager_emails: string[];
  validation_errors: ValidationIssue[];
  warnings: ValidationIssue[];
  simulated: boolean;
  summary_text: string | null;
  summary_sent_at: string | null;
  completed_at: string | null;
}

export interface EmailRecord {
  id: string;
  created_at: string;
  campaign_id: string | null;
  invitation_id: string | null;
  invite_id: string | null;
  direction: "outbound" | "inbound";
  kind: string;
  from_address: string | null;
  to_address: string | null;
  subject: string;
  body: string;
  delivery: "logged" | "sent" | "failed" | "received";
  provider_id: string | null;
  error: string | null;
  ai: Classification | null;
}

export type Intent = "accept" | "counter" | "decline" | "unclear" | "opt_out";
export type SpecialRequest = "exclusivity" | "usage_rights";

export interface Classification {
  intent: Intent;
  fee: number | null;
  wants_more_unspecified: boolean;
  special_requests: SpecialRequest[];
  other_request: string | null;
  confidence: number;
  reasoning: string;
  source: "ai" | "rules" | "ai+rules";
}
