import { Bot, CheckCircle2, Cog, Database, FileInput, MailCheck, UploadCloud } from "lucide-react";
import { Card, PageHeader } from "@/components/ui";

const STAGES = [
  ["Trigger", "Manager uploads the roster (.xlsx) on the dashboard or via POST /api/upload."],
  ["Input", "The file is parsed: Creators sheet + Invitations sheet. Creator replies are read from the mailbox every minute (subject carries [INV-xxx], sender must be that creator), or sent through the reply simulator / API."],
  ["Context", "Each creator's standard fee, approved max, deliverables, deadline, conversation stage and the last email we sent."],
  ["Processing", "Validation rejects broken files before anything is sent. The rulebook decides every fee, counter, reminder and close-out. Timers handle reminders and no-response."],
  ["AI", "Gemini reads each reply and labels it: accept, counter (with fee), decline, unclear, opt-out, plus exclusivity / usage-rights asks. It never sees the max fee and never decides."],
  ["Output", "Real emails to the addresses in the sheet (subject starts [INV-xxx]), ESCALATION [INV-xxx] to the manager, and one Creator outreach summary when everything is closed."],
];

const RULES = [
  "Every creator is first offered the standard fee on file.",
  "Asks up to the approved max are agreed. Asks above it get one counter at the max. Still more after that: a polite no (DECLINED). Audience size or rival offers never move the max.",
  "A deal exists only when the creator clearly says yes to a specific fee.",
  "Exclusivity or ad-usage rights not in the brief: not agreed, not refused. The manager gets ESCALATION [INV-xxx] and the creator is told she'll get back to them.",
  "The manager then decides each escalation on the dashboard: approve at a fee up to the max, refuse the extra request but keep the offer open, or decline. The creator is told politely either way.",
  "Unclear reply: one clarification. Still unclear: treated as a no.",
  "No reply: one reminder. Still nothing: NO_RESPONSE, not contacted again.",
  "\"Don't email me\": no further emails, ever. Recorded as DECLINED.",
  "Broken file (missing sheet, unknown creator, creator with no email, invitation with no manager email, bad fees…): nothing is sent to creators and the manager is told exactly what's wrong.",
];

const API = [
  ["POST", "/api/upload", "multipart/form-data, field file = roster .xlsx. 201 with campaign_id + invitations, or 422 with errors[] (nothing sent). A raw .xlsx body also works."],
  ["POST", "/api/campaigns/{id}/replies", 'JSON {"invite_id":"INV-001","message":"I can do 12k"}: a creator reply. Returns the new status, the AI reading and the emails sent.'],
  ["POST", "/api/replies", "Same, without the campaign id (uses the latest invitation with that invite_id). Optional campaign_id in the body."],
  ["POST", "/api/campaigns/{id}/escalations", 'Manager decision on an escalation: {"invite_id":"INV-004","decision":"approve","fee":12000}. decision = approve (never above the max) | refuse_request (keep the original offer open) | decline.'],
  ["POST", "/api/campaigns/{id}/advance", "Simulates the wait passing: due reminders go out, then no-response. Add ?until=complete to close everything."],
  ["GET", "/api/campaigns/{id}/summary", "The summary lines (JSON). ?format=text returns exactly the email body: INV-001 | CONFIRMED | 12000"],
  ["GET", "/api/campaigns/{id}", "Everything: invitations, emails, AI readings, activity log."],
  ["GET", "/api/campaigns", "All uploads with totals."],
  ["GET", "/api/emails", "All emails (filters: campaign_id, invite_id, direction)."],
  ["GET", "/api/template?kind=blank|sample|scenario|broken", "Download input files. Add &manager=you@x.com to set the manager email."],
  ["GET", "/api/tick", "Runs due reminders / timeouts (called every minute by the scheduler)."],
  ["GET", "/api/health", "Service check."],
];

const STAGE_ICONS = [UploadCloud, FileInput, Database, Cog, Bot, MailCheck];

export default function HowItWorks() {
  return (
    <div className="space-y-5">
      <PageHeader
        crumbs={[{ label: "Dashboard", href: "/" }, { label: "How it works & API" }]}
        title="How it works"
        subtitle="The AI reads, the rules decide, the manager decides the exceptions. No fee decision is made by the model, so the approved max can never be exceeded."
      />

      <Card title="Flow: trigger to output" delay={60}>
        <ol className="relative grid md:grid-cols-3 xl:grid-cols-6 gap-4 mt-3">
          <span className="hidden xl:block absolute left-8 right-8 top-7 h-0.5 bg-gradient-to-r from-brand-200 via-navy-200 to-brand-200" />
          {STAGES.map(([s, d], i) => {
            const Icon = STAGE_ICONS[i];
            const ai = s === "AI";
            const proc = s === "Processing";
            return (
              <li
                key={s}
                style={{ animationDelay: `${120 + i * 80}ms` }}
                className={`relative rounded-3xl p-4 pt-3 animate-fade-up transition-all hover:-translate-y-1 hover:shadow-lg ${ai ? "bg-gradient-to-br from-brand-50 to-white ring-1 ring-brand-200" : proc ? "bg-gradient-to-br from-navy-50 to-white ring-1 ring-navy-100" : "bg-lav-50"}`}
              >
                <span className={`relative z-10 w-12 h-12 rounded-full grid place-items-center shadow-lg ${ai ? "bg-brand-500 text-white shadow-brand-500/30" : proc ? "bg-navy-600 text-white shadow-navy-600/30" : "bg-white text-navy-600"}`}>
                  <Icon size={20} />
                </span>
                <div className="text-[11px] text-muted mt-3">Stage {i + 1}</div>
                <div className="font-semibold text-ink">{s}</div>
                <p className="text-xs text-navy-600 mt-1 leading-relaxed">{d}</p>
              </li>
            );
          })}
        </ol>
        <p className="text-xs text-muted mt-4 rounded-2xl bg-amber-50 px-4 py-3">
          <b className="text-amber-800">Human review gate:</b> anything outside the brief (exclusivity, ad usage rights) stops at the manager through an ESCALATION email. The manager decides on the dashboard or by replying, and receives the final summary.
        </p>
      </Card>

      <Card title="Negotiation rules" delay={120}>
        <ul className="grid md:grid-cols-2 gap-3 mt-3">
          {RULES.map((r, i) => (
            <li key={r} className="flex gap-3 rounded-2xl bg-lav-50 p-4 text-sm text-navy-700 animate-fade-up" style={{ animationDelay: `${160 + i * 50}ms` }}>
              <CheckCircle2 size={18} className="shrink-0 text-brand-500 mt-0.5" />
              <span>{r}</span>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="API (for automated testing)" delay={180}>
        <div className="overflow-x-auto -mx-5 mt-2 scroll-thin">
          <table className="w-full text-sm">
            <tbody>
              {API.map(([m, p, d]) => (
                <tr key={p + m} className="border-b border-lav-100 align-top hover:bg-lav-50 transition-colors">
                  <td className="pl-5 pr-2 py-3">
                    <span className={`inline-block w-14 text-center rounded-full text-[11px] font-bold py-1 ${m === "GET" ? "bg-navy-100 text-navy-700" : "bg-brand-100 text-brand-700"}`}>{m}</span>
                  </td>
                  <td className="px-3 py-3 font-mono text-xs whitespace-nowrap text-ink">{p}</td>
                  <td className="px-5 py-3 text-navy-600">{d}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <pre className="mt-5 text-xs bg-navy-800 text-navy-50 rounded-2xl p-4 overflow-x-auto leading-6">{`curl -F "file=@Glowleaf_Input_Template.xlsx" https://<app>/api/upload
curl -X POST https://<app>/api/campaigns/<id>/replies \\
     -H "Content-Type: application/json" \\
     -d '{"invite_id":"INV-001","message":"I can do it for 12000"}'
curl "https://<app>/api/campaigns/<id>/summary?format=text"
# INV-001 | CONFIRMED | 12000`}</pre>
        <p className="text-xs text-muted mt-3">
          Optional for testing: add a third sheet named <b className="text-navy-700">Replies</b> (invite_id, message) to the roster. The replies are played in order and the run finishes immediately, including reminders and no-response.
        </p>
      </Card>
    </div>
  );
}
