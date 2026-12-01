import { Card } from "@/components/ui";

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

export default function HowItWorks() {
  return (
    <div className="space-y-5 max-w-5xl">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">How it works</h1>
        <p className="text-sm text-gray-600 mt-1">
          The AI reads, the rules decide, the manager decides the exceptions. The approved maximum can never be exceeded, because no fee decision is made by the model.
        </p>
      </div>

      <Card title="Flow: trigger to output">
        <ol className="grid md:grid-cols-3 lg:grid-cols-6 gap-3">
          {STAGES.map(([s, d], i) => (
            <li key={s} className={`rounded-lg border p-3 ${s === "AI" ? "border-violet-200 bg-violet-50/50" : s === "Processing" ? "border-leaf-200 bg-leaf-50/60" : "border-gray-200"}`}>
              <div className="text-[11px] text-gray-400">Stage {i + 1}</div>
              <div className="font-semibold text-sm text-gray-900">{s}</div>
              <p className="text-xs text-gray-600 mt-1">{d}</p>
            </li>
          ))}
        </ol>
        <p className="text-xs text-gray-500 mt-3">
          Human review gate: anything outside the brief (exclusivity, ad usage rights) stops at the manager via an ESCALATION email, and she receives the final summary before acting on it.
        </p>
      </Card>

      <Card title="Negotiation rules">
        <ul className="list-disc list-inside space-y-1.5 text-sm text-gray-800">
          {RULES.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </Card>

      <Card title="API (for automated testing)">
        <div className="overflow-x-auto -mx-4">
          <table className="w-full text-sm">
            <tbody>
              {API.map(([m, p, d]) => (
                <tr key={p + m} className="border-b border-gray-50 align-top">
                  <td className="px-4 py-2 font-mono text-xs font-semibold text-leaf-700">{m}</td>
                  <td className="px-4 py-2 font-mono text-xs whitespace-nowrap">{p}</td>
                  <td className="px-4 py-2 text-gray-700">{d}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <pre className="mt-4 text-xs bg-gray-900 text-gray-100 rounded-lg p-3 overflow-x-auto">{`curl -F "file=@Glowleaf_Input_Template.xlsx" https://<app>/api/upload
curl -X POST https://<app>/api/campaigns/<id>/replies \\
     -H "Content-Type: application/json" \\
     -d '{"invite_id":"INV-001","message":"I can do it for 12000"}'
curl "https://<app>/api/campaigns/<id>/summary?format=text"
# INV-001 | CONFIRMED | 12000`}</pre>
        <p className="text-xs text-gray-500 mt-2">
          Optional for testing: add a third sheet named <b>Replies</b> (invite_id, message) to the roster. The replies are played in order and the run finishes immediately, including reminders and no-response.
        </p>
      </Card>
    </div>
  );
}
