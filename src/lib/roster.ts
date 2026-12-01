import * as XLSX from "xlsx";
import { parseFee } from "./money";
import type { CreatorRow, InvitationRow, ScriptedReply, ValidationIssue } from "./types";

export const CREATOR_COLUMNS = ["creator_id", "name", "email", "niche", "standard_fee", "max_fee"] as const;
export const INVITATION_COLUMNS = ["invite_id", "creator_id", "campaign", "deliverables", "post_deadline", "manager_email"] as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface ParsedRoster {
  ok: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  creators: CreatorRow[];
  invitations: InvitationRow[];
  replies: ScriptedReply[];
  /** Valid manager emails found in the file — used to report problems even when the file is rejected. */
  managerEmails: string[];
}

const norm = (s: unknown) =>
  String(s ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

/** Header spellings we accept for each template column (e.g. "Email IDs", "Max Fee (INR)", "Influencer Name"). */
const CREATOR_ALIASES: Record<string, string> = {
  email_id: "email", email_ids: "email", emailid: "email", emailids: "email", e_mail: "email", email_address: "email", mail: "email", mail_id: "email",
  creator_email: "email", creator_email_id: "email", influencer_email: "email", influencer_email_id: "email",
  creator_name: "name", influencer_name: "name", influencer: "name", full_name: "name",
  influencer_id: "creator_id", creatorid: "creator_id", id: "creator_id",
  category: "niche",
  standard_fee_inr: "standard_fee", standard_price: "standard_fee", standard_rate: "standard_fee", base_fee: "standard_fee", fee: "standard_fee",
  max_fee_inr: "max_fee", maximum_fee: "max_fee", max_price: "max_fee", maximum_price: "max_fee", max_rate: "max_fee", approved_max: "max_fee", maximum_fee_inr: "max_fee",
};
const INVITATION_ALIASES: Record<string, string> = {
  invite: "invite_id", inviteid: "invite_id", invitation_id: "invite_id",
  influencer_id: "creator_id", creatorid: "creator_id",
  campaign_name: "campaign",
  deliverable: "deliverables",
  deadline: "post_deadline", posting_deadline: "post_deadline", post_by: "post_deadline",
  manager_email_id: "manager_email", manager_email_ids: "manager_email", manager_mail: "manager_email", manager_emailid: "manager_email",
  manager: "manager_email", brand_manager_email: "manager_email", owner_email: "manager_email", owner_email_id: "manager_email",
};
const text = (v: unknown) => (v === null || v === undefined ? "" : String(v).trim());

function findSheet(wb: XLSX.WorkBook, wanted: string[]): string | undefined {
  return wb.SheetNames.find((n) => wanted.includes(norm(n)));
}

/** Read a sheet into objects keyed by normalised header. Returns header list and rows with their Excel row number. */
function readSheet(ws: XLSX.WorkSheet, aliases: Record<string, string> = {}) {
  const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null, blankrows: false });
  if (!grid.length) return { headers: [] as string[], rows: [] as { row: number; v: Record<string, unknown> }[] };
  const raw = (grid[0] || []).map(norm);
  // Map known alternative spellings onto the template's names, unless the template name is already present.
  const headers = raw.map((h) => (aliases[h] && !raw.includes(aliases[h]) ? aliases[h] : h));
  const rows = [];
  for (let i = 1; i < grid.length; i++) {
    const r = grid[i] || [];
    if (r.every((c) => c === null || String(c).trim() === "")) continue;
    const v: Record<string, unknown> = {};
    headers.forEach((h, j) => {
      if (h) v[h] = r[j] ?? null;
    });
    rows.push({ row: i + 1, v });
  }
  return { headers, rows };
}

function toDateString(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") {
    const d = XLSX.SSF.parse_date_code(v);
    if (!d || !d.y) return null;
    return `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}`;
  }
  if (v instanceof Date && !isNaN(v.getTime())) return v.toISOString().slice(0, 10);
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return valid(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/); // DD/MM/YYYY (India)
  if (m) return valid(+m[3], +m[2], +m[1]);
  const t = Date.parse(s);
  if (!isNaN(t)) return new Date(t).toISOString().slice(0, 10);
  return null;
}
function valid(y: number, mo: number, d: number) {
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function parseRoster(buf: ArrayBuffer | Buffer, fileName = "upload.xlsx"): ParsedRoster {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const result: ParsedRoster = { ok: false, errors, warnings, creators: [], invitations: [], replies: [], managerEmails: [] };

  const bytes = buf instanceof ArrayBuffer ? new Uint8Array(buf) : new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  if (!bytes.length) {
    errors.push({ code: "EMPTY_FILE", message: "The uploaded file is empty." });
    return result;
  }
  if (/\.(csv|txt|json|pdf|docx?)$/i.test(fileName)) {
    errors.push({ code: "WRONG_FILE_TYPE", message: `"${fileName}" is not an Excel workbook. Upload the roster as an .xlsx file with Creators and Invitations sheets.` });
    return result;
  }

  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b; // .xlsx
  const isOle = bytes[0] === 0xd0 && bytes[1] === 0xcf; // legacy .xls
  if (!isZip && !isOle) {
    errors.push({ code: "UNREADABLE_FILE", message: `"${fileName}" is not a valid Excel workbook. Upload the roster as an .xlsx file with Creators and Invitations sheets.` });
    return result;
  }

  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(bytes, { type: "array", cellDates: false });
  } catch {
    errors.push({ code: "UNREADABLE_FILE", message: "The file could not be read as an Excel workbook (.xlsx). It may be corrupted or in a different format." });
    return result;
  }

  const creatorsName = findSheet(wb, ["creators", "creator", "roster", "creator_roster"]);
  const invitesName = findSheet(wb, ["invitations", "invitation", "invites", "invite"]);
  if (!creatorsName) errors.push({ code: "MISSING_SHEET", sheet: "Creators", message: `The "Creators" sheet is missing. Sheets found: ${wb.SheetNames.join(", ") || "none"}.` });
  if (!invitesName) errors.push({ code: "MISSING_SHEET", sheet: "Invitations", message: `The "Invitations" sheet is missing. Sheets found: ${wb.SheetNames.join(", ") || "none"}.` });

  // ---- Invitations first, so we can still find manager emails if Creators is broken.
  const invitations: InvitationRow[] = [];
  let invRows: { row: number; v: Record<string, unknown> }[] = [];
  if (invitesName) {
    const { headers, rows } = readSheet(wb.Sheets[invitesName], INVITATION_ALIASES);
    invRows = rows;
    const missing = INVITATION_COLUMNS.filter((c) => !headers.includes(c));
    if (missing.length) errors.push({ code: "MISSING_COLUMNS", sheet: "Invitations", message: `The Invitations sheet is missing column(s): ${missing.join(", ")}.` });
    if (!rows.length) errors.push({ code: "NO_INVITATIONS", sheet: "Invitations", message: "The Invitations sheet has no invitations." });
    for (const { v } of rows) {
      const m = text(v.manager_email);
      if (EMAIL_RE.test(m) && !result.managerEmails.includes(m.toLowerCase())) result.managerEmails.push(m.toLowerCase());
    }
  }

  // ---- Creators
  const creators = new Map<string, CreatorRow>();
  let creatorsUsable = false;
  if (creatorsName) {
    const { headers, rows } = readSheet(wb.Sheets[creatorsName], CREATOR_ALIASES);
    const missing = CREATOR_COLUMNS.filter((c) => !headers.includes(c));
    if (missing.length) errors.push({ code: "MISSING_COLUMNS", sheet: "Creators", message: `The Creators sheet is missing column(s): ${missing.join(", ")}.` });
    if (!rows.length) errors.push({ code: "NO_CREATORS", sheet: "Creators", message: "The Creators sheet has no creators." });
    if (!missing.length) {
      creatorsUsable = true;
      for (const { row, v } of rows) {
        const id = text(v.creator_id);
        const where = { sheet: "Creators", row };
        const label = id || `row ${row}`;
        if (!id) {
          errors.push({ ...where, code: "MISSING_CREATOR_ID", field: "creator_id", message: `Creators row ${row} has no creator_id.` });
          continue;
        }
        if (creators.has(id.toUpperCase())) {
          errors.push({ ...where, code: "DUPLICATE_CREATOR", field: "creator_id", message: `Creator ${id} appears more than once in the Creators sheet (row ${row}).` });
          continue;
        }
        const email = text(v.email);
        const name = text(v.name);
        const standard = parseFee(v.standard_fee);
        const max = parseFee(v.max_fee);
        if (!email) errors.push({ ...where, code: "CREATOR_NO_EMAIL", field: "email", message: `Creator ${label}${name ? ` (${name})` : ""} has no email address.` });
        else if (!EMAIL_RE.test(email)) errors.push({ ...where, code: "CREATOR_BAD_EMAIL", field: "email", message: `Creator ${label} has an invalid email address: "${email}".` });
        if (!name) warnings.push({ ...where, code: "CREATOR_NO_NAME", field: "name", message: `Creator ${label} has no name; emails will greet them generically.` });
        if (standard === null) errors.push({ ...where, code: "BAD_STANDARD_FEE", field: "standard_fee", message: `Creator ${label} has a missing or non-numeric standard_fee (${JSON.stringify(v.standard_fee)}).` });
        else if (standard <= 0) errors.push({ ...where, code: "BAD_STANDARD_FEE", field: "standard_fee", message: `Creator ${label} has a standard_fee of ${standard}; it must be above 0.` });
        if (max === null) errors.push({ ...where, code: "BAD_MAX_FEE", field: "max_fee", message: `Creator ${label} has a missing or non-numeric max_fee (${JSON.stringify(v.max_fee)}).` });
        else if (max <= 0) errors.push({ ...where, code: "BAD_MAX_FEE", field: "max_fee", message: `Creator ${label} has a max_fee of ${max}; it must be above 0.` });
        if (standard !== null && max !== null && max < standard)
          errors.push({ ...where, code: "MAX_BELOW_STANDARD", field: "max_fee", message: `Creator ${label} has max_fee (${max}) lower than standard_fee (${standard}).` });
        creators.set(id.toUpperCase(), { creator_id: id, name, email, niche: text(v.niche), standard_fee: standard ?? 0, max_fee: max ?? 0 });
      }
    }
  }

  // ---- Invitation rows
  if (invitesName && !errors.some((e) => e.code === "MISSING_COLUMNS" && e.sheet === "Invitations")) {
    const seen = new Set<string>();
    const creatorInvites = new Map<string, string>();
    for (const { row, v } of invRows) {
      const where = { sheet: "Invitations", row };
      const inviteId = text(v.invite_id);
      const label = inviteId || `row ${row}`;
      if (!inviteId) {
        errors.push({ ...where, code: "MISSING_INVITE_ID", field: "invite_id", message: `Invitations row ${row} has no invite_id.` });
        continue;
      }
      if (seen.has(inviteId.toUpperCase())) {
        errors.push({ ...where, code: "DUPLICATE_INVITE", field: "invite_id", message: `Invite ${inviteId} appears more than once (row ${row}).` });
        continue;
      }
      seen.add(inviteId.toUpperCase());
      const creatorId = text(v.creator_id);
      const manager = text(v.manager_email);
      const deadlineRaw = v.post_deadline;
      const deadline = toDateString(deadlineRaw);

      if (!creatorId) errors.push({ ...where, code: "INVITE_NO_CREATOR", field: "creator_id", message: `Invite ${label} has no creator_id.` });
      else if (creatorsName && creatorsUsable && !creators.has(creatorId.toUpperCase()))
        errors.push({ ...where, code: "UNKNOWN_CREATOR", field: "creator_id", message: `Invite ${label} is for creator ${creatorId}, who is not on the Creators sheet.` });
      if (!manager) errors.push({ ...where, code: "INVITE_NO_MANAGER_EMAIL", field: "manager_email", message: `Invite ${label} has no manager email.` });
      else if (!EMAIL_RE.test(manager)) errors.push({ ...where, code: "INVITE_BAD_MANAGER_EMAIL", field: "manager_email", message: `Invite ${label} has an invalid manager email: "${manager}".` });
      if (!text(v.campaign)) errors.push({ ...where, code: "INVITE_NO_CAMPAIGN", field: "campaign", message: `Invite ${label} has no campaign name.` });
      if (!text(v.deliverables)) errors.push({ ...where, code: "INVITE_NO_DELIVERABLES", field: "deliverables", message: `Invite ${label} does not say what the creator must deliver.` });
      if (deadlineRaw === null || text(deadlineRaw) === "") errors.push({ ...where, code: "INVITE_NO_DEADLINE", field: "post_deadline", message: `Invite ${label} has no posting deadline.` });
      else if (!deadline) errors.push({ ...where, code: "INVITE_BAD_DEADLINE", field: "post_deadline", message: `Invite ${label} has an unreadable posting deadline: "${text(deadlineRaw)}". Use YYYY-MM-DD.` });
      else if (deadline < new Date().toISOString().slice(0, 10))
        warnings.push({ ...where, code: "DEADLINE_PASSED", field: "post_deadline", message: `Invite ${label} has a posting deadline (${deadline}) that has already passed.` });

      if (creatorId) {
        const prev = creatorInvites.get(creatorId.toUpperCase());
        if (prev) warnings.push({ ...where, code: "CREATOR_INVITED_TWICE", message: `Creator ${creatorId} is invited twice (${prev} and ${inviteId}).` });
        else creatorInvites.set(creatorId.toUpperCase(), inviteId);
      }
      invitations.push({
        invite_id: inviteId,
        creator_id: creatorId,
        campaign: text(v.campaign),
        deliverables: text(v.deliverables),
        post_deadline: deadline || text(deadlineRaw),
        manager_email: manager.toLowerCase(),
      });
    }
  }

  // ---- Optional: scripted creator replies (for testing/demo). Sheet "Replies": invite_id, message
  const repliesName = findSheet(wb, ["replies", "creator_replies", "responses"]);
  if (repliesName) {
    const { headers, rows } = readSheet(wb.Sheets[repliesName]);
    const msgCol = ["message", "reply", "response", "text", "body"].find((c) => headers.includes(c));
    if (!headers.includes("invite_id") || !msgCol) {
      warnings.push({ code: "REPLIES_SHEET_IGNORED", sheet: repliesName, message: `The "${repliesName}" sheet was ignored: it needs invite_id and message columns.` });
    } else {
      for (const { row, v } of rows) {
        const id = text(v.invite_id);
        const msg = text(v[msgCol]);
        if (!id || !msg) continue;
        if (!invitations.some((i) => i.invite_id.toUpperCase() === id.toUpperCase())) {
          warnings.push({ code: "REPLY_UNKNOWN_INVITE", sheet: repliesName, row, message: `Scripted reply on row ${row} is for ${id}, which is not an invitation; ignored.` });
          continue;
        }
        result.replies.push({ invite_id: id, message: msg });
      }
    }
  }

  result.creators = [...creators.values()];
  result.invitations = invitations;
  result.ok = errors.length === 0;
  return result;
}
