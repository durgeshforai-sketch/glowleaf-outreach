# Glowleaf Creator Outreach

An AI-assisted outreach agent for **Glowleaf Skincare**. The brand manager uploads a campaign roster (.xlsx). The assistant emails every creator, reads their replies, agrees fees inside the approved budget, escalates anything outside the brief, and sends the manager one summary once every creator is confirmed or accounted for.

> **The AI reads, the rules decide, the manager decides the exceptions.**
> The language model only *labels* replies. Every fee decision is made by deterministic code that never goes above the creator's approved maximum, and the model never even sees that maximum.

## What it does

| Creator reply | What the system does | Final status |
|---|---|---|
| Accepts the standard fee | Confirms | `CONFIRMED \| fee` |
| Asks for a fee up to their max | Agrees | `CONFIRMED \| that fee` |
| Asks for more than their max | Counters **once** at the max → accepts: confirmed; still more: polite no | `CONFIRMED` / `DECLINED` |
| Asks for exclusivity or ad-usage rights not in the brief | Neither agrees nor refuses; emails the manager `ESCALATION [INV-xxx]` | `ESCALATED` |
| Unclear | Asks once for clarification → still unclear: treated as a no | `DECLINED` |
| Says no | Thanks them | `DECLINED` |
| "Don't email me again" | No further emails, ever | `DECLINED` |
| No reply | One reminder → still nothing | `NO_RESPONSE` |

When all invitations are closed, the manager gets one email, **`Creator outreach summary`**:

```
INV-001 | CONFIRMED | 12000
INV-002 | DECLINED | -
INV-003 | NO_RESPONSE | -
INV-004 | ESCALATED | -
```

Every creator email subject starts with the invite ID, e.g. `[INV-001] Collaboration invite: Glow Serum Launch`.

**The manager decides the exceptions.** On the campaign page every escalated invite has three buttons: *Approve and confirm* (at a fee up to the max), *Refuse request, keep offer* (the creator gets the original terms again) or *Decline creator*. The creator is emailed politely either way. If the summary already went out, the manager gets one `Creator outreach summary (updated)` after the last escalation is settled.

**Broken files are rejected before anything is sent.** This covers a missing sheet or column, an invitation for a creator not on the list, a creator with no or an invalid email, an invitation with no or an invalid manager email, non-numeric or negative fees, max below standard, duplicate IDs, unreadable deadlines, empty sheets, and non-Excel files. The manager is emailed the full list of problems, and the dashboard and API show it too.

## Try it in one click

Open the dashboard and press **Run the full demo**. Seven creators are invited and reply with scripted messages (accept, counter above the max, exclusivity request, unclear, decline, opt-out, silence), and the run finishes in about 30 seconds. **Start a live campaign** sends the same seven invites without replies, so you can answer as each creator from the reply simulator on the campaign page. Enter a manager email first to receive the escalation and summary emails.

## Input format

`Creators` sheet: `creator_id, name, email, niche, standard_fee, max_fee`
`Invitations` sheet: `invite_id, creator_id, campaign, deliverables, post_deadline, manager_email`

Sheet and column names are matched case-insensitively. Fees like `₹10,000` or `10k` are accepted.
Optional `Replies` sheet (`invite_id, message`): scripted creator replies, played in order, after which the run finishes immediately. This is useful for demos and automated testing.

## API

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/upload` | Upload the roster (`multipart/form-data`, field `file`). `201` with `campaign_id`, or `422` with `errors[]` |
| POST | `/api/campaigns/{id}/replies` | Creator reply: `{"invite_id":"INV-001","message":"I can do 12k"}` |
| POST | `/api/replies` | Same, without the campaign id (latest invitation with that ID) |
| POST | `/api/campaigns/{id}/escalations` | Manager decision on an escalated invite: `{"invite_id":"INV-004","decision":"approve","fee":12000}`. `decision` is `approve` (confirm at `fee`, never above the max), `refuse_request` (say no to the extra, keep the fee offer open) or `decline` |
| POST | `/api/campaigns/{id}/advance` | Simulate waiting time passing (reminder → no-response). `?until=complete` closes everything |
| GET | `/api/campaigns/{id}/summary` | Summary lines; `?format=text` returns exactly the email body |
| GET | `/api/campaigns/{id}` | Full state: invitations, emails, AI readings, activity log |
| GET | `/api/campaigns`, `/api/emails` | Lists |
| GET | `/api/template?kind=blank\|sample\|scenario\|broken` | Download input files |
| GET | `/api/tick` | Run due reminders / timeouts (called every minute by a scheduler) |

```bash
curl -F "file=@Glowleaf_Input_Template.xlsx" https://<app>/api/upload
curl -X POST https://<app>/api/campaigns/<id>/replies -H "Content-Type: application/json" \
     -d '{"invite_id":"INV-001","message":"I can do it for 12000"}'
curl "https://<app>/api/campaigns/<id>/summary?format=text"
```

## Architecture (component map)

| Stage | Component |
|---|---|
| Trigger | Manager uploads the roster (dashboard or `POST /api/upload`) |
| Input | Roster parser (`src/lib/roster.ts`); creator replies read from the mailbox every minute (`src/lib/inbound.ts`), plus the `/replies` API and reply simulator |
| Context | Creator's fees, deliverables, deadline, conversation stage, last email sent (Supabase Postgres) |
| Processing | Validator (rejects bad files), negotiation rulebook (`src/lib/rules.ts`), timers for reminders and no-response (`/api/tick`) |
| AI | Gemini labels each reply: intent, fee asked, exclusivity/usage-rights asks (`src/lib/classifier.ts`), with a keyword safety net and fallback |
| Output | Real emails to the roster's addresses (Gmail SMTP) + inbox log, `ESCALATION [INV-xxx]` to the manager, `Creator outreach summary` |
| Human gate | Escalations stop at the manager; she gets the summary |

**Stack:** Next.js 16 (App Router) on Vercel · Supabase Postgres · Gemini (`gemini-3.8-flash`) · Gmail SMTP/IMAP (Resend fallback) · SheetJS.

### Email: real send and receive

- **Recipients come only from the uploaded sheet.** Creator emails go to the `email` column of the Creators sheet; escalations and the summary go to each invitation's `manager_email`. Nothing is hard-coded. Headers such as `Email IDs`, `Email ID`, `Manager Email ID` or `Max Price` are accepted as the template columns.
- **Sending:** through the agent's Gmail / Google Workspace mailbox over SMTP (`GMAIL_USER` + `GMAIL_APP_PASSWORD`). Without those, Resend is used.
- **Receiving:** every minute the scheduler calls `/api/tick`, which reads the same mailbox over IMAP. A message counts as a creator's reply when its subject contains the invite ID (`[INV-001]`, `Re: ...` is fine) and it comes from that invitation's creator. Quoted history is stripped, then the reply goes through the AI reader and the rulebook, and the answer is emailed back in the same thread. Each message is claimed once in `inbound_messages`, so nothing is answered twice.
- **Manager by email:** the manager can answer an `ESCALATION [INV-xxx]` email with `APPROVE 12000`, `REFUSE` or `DECLINE`, or use the dashboard buttons.
- Addresses on reserved test domains (`example.com`, `.test`) are logged but not sent, so the sample files never bounce.
- Every email in and out is stored and shown on the dashboard and in the Inbox.

## Running locally

```bash
npm install
cp .env.example .env.local   # fill in keys
npm run dev
python3 tests/api_test.py http://localhost:3000   # 34 end-to-end checks
```

Environment variables: see `.env.example`.
