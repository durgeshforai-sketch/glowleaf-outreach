"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowLeft, Bot, Check, CheckCircle2, Clock, Copy, FastForward, Flag, Hourglass, Inbox, IndianRupee, Loader2, Mail, MailOpen, RefreshCw, RotateCcw, Send, ShieldCheck, SkipForward, UserX, XCircle } from "lucide-react";
import { Badge, Card, DeliveryTag, IntentPill, KIND_LABEL, Kpi, STATE_TO_STATUS, ago, inr, time } from "@/components/ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const QUICK_REPLIES = [
  "Yes, count me in!",
  "I can do it for 12,000.",
  "My rate is 25k. I have 200k followers and other brands pay that.",
  "Sure, but I'd need 3 months exclusivity.",
  "Happy to, but paid ad usage of my reel costs extra.",
  "hmm maybe",
  "Not interested, thanks.",
  "Please stop emailing me.",
];

function nextActionLabel(inv: Any) {
  if (inv.state !== "awaiting_reply" || !inv.next_action_at) return null;
  const ms = new Date(inv.next_action_at).getTime() - Date.now();
  const what = inv.reminder_sent ? "No-response" : "Reminder";
  if (ms <= 0) return `${what} due now`;
  const m = Math.ceil(ms / 60000);
  return `${what} in ${m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`}`;
}

export default function CampaignPage() {
  const { id } = useParams<{ id: string }>();
  const [d, setD] = useState<Any>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [lastReply, setLastReply] = useState<Any>(null);
  const [copied, setCopied] = useState(false);
  const [mFee, setMFee] = useState("");
  const [mNote, setMNote] = useState("");
  const [mResult, setMResult] = useState<Any>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/campaigns/${id}`, { cache: "no-store" });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error || `HTTP ${r.status}`);
      setD(j);
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, 8000);
    // Check the mailbox for real replies while the page is open (the scheduler also does this every minute).
    const inbox = setInterval(() => {
      fetch("/api/tick").then(load).catch(() => {});
    }, 20000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
      clearInterval(inbox);
    };
  }, [load]);

  const invs: Any[] = useMemo(() => d?.invitations || [], [d]);
  const selected = invs.find((i) => i.id === sel) || null;
  const thread = (d?.emails || []).filter((e: Any) => selected && e.invitation_id === selected.id);
  const managerMail = (d?.emails || []).filter((e: Any) => ["escalation", "summary", "validation_error"].includes(e.kind));

  async function act(path: string, label: string) {
    setBusy(label);
    try {
      await fetch(path, { method: "POST" });
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function sendReply() {
    if (!selected) return;
    setBusy("reply");
    setLastReply(null);
    try {
      const r = await fetch(`/api/campaigns/${id}/replies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invite_id: selected.invite_id, message: reply }),
      });
      const j = await r.json();
      setLastReply(j);
      if (j.ok) setReply("");
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function decide(decision: "approve" | "refuse_request" | "decline") {
    if (!selected) return;
    setBusy(decision);
    setMResult(null);
    try {
      const r = await fetch(`/api/campaigns/${id}/escalations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invite_id: selected.invite_id, decision, fee: decision === "approve" ? mFee || null : null, note: mNote }),
      });
      const j = await r.json().catch(() => ({ ok: false, error: `Server returned ${r.status}` }));
      setMResult(j);
      if (j.ok) {
        setMNote("");
        setMFee("");
      }
      await load();
    } catch (e) {
      setMResult({ ok: false, error: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  function pick(invId: string) {
    setSel(invId);
    setLastReply(null);
    setMResult(null);
    setMFee("");
    setMNote("");
  }

  if (err && !d)
    return (
      <div className="space-y-4">
        <Link href="/" className="text-sm text-gray-600 inline-flex items-center gap-1 hover:text-gray-900">
          <ArrowLeft size={14} /> Dashboard
        </Link>
        <Card>
          <p className="text-sm text-rose-700">Could not load this campaign: {err}</p>
        </Card>
      </div>
    );
  if (!d)
    return (
      <div className="flex items-center gap-2 text-sm text-gray-500">
        <Loader2 size={16} className="animate-spin" /> Loading campaign…
      </div>
    );

  const c = d.campaign;
  const count = (s: string) => invs.filter((i) => i.state === s).length;
  const confirmedInvs = invs.filter((i) => i.state === "confirmed");
  const spend = confirmedInvs.reduce((s, i) => s + Number(i.agreed_fee), 0);
  const stdOfConfirmed = confirmedInvs.reduce((s, i) => s + Number(i.standard_fee), 0);
  const maxOfConfirmed = confirmedInvs.reduce((s, i) => s + Number(i.max_fee), 0);
  const maxBudget = invs.reduce((s, i) => s + Number(i.max_fee), 0);
  const closed = invs.length - count("awaiting_reply");
  const segments = [
    ["confirmed", "bg-emerald-500"],
    ["declined", "bg-rose-400"],
    ["escalated", "bg-amber-400"],
    ["no_response", "bg-gray-400"],
    ["awaiting_reply", "bg-sky-300"],
  ] as const;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/" className="text-sm text-gray-600 inline-flex items-center gap-1 hover:text-gray-900">
            <ArrowLeft size={14} /> Dashboard
          </Link>
          <h1 className="text-xl font-semibold text-gray-900 mt-1 flex items-center gap-3 flex-wrap">
            {c.file_name || "Upload"} <Badge value={c.status} />
            {c.simulated && <span className="text-[11px] font-medium text-violet-700 bg-violet-50 px-2 py-0.5 rounded-full">scripted replies</span>}
          </h1>
          <p className="text-xs text-gray-500 mt-1">
            Uploaded {time(c.created_at)} · Manager: {c.manager_emails?.join(", ") || "none"} · ID <span className="font-mono">{c.id}</span>
          </p>
        </div>
        {c.status === "active" && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => act(`/api/campaigns/${id}/advance`, "ff")}
              disabled={!!busy}
              title="Treat the waiting period as over: sends due reminders, or marks no-response after the reminder"
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-sm px-3 py-1.5 disabled:opacity-50"
            >
              {busy === "ff" ? <Loader2 size={14} className="animate-spin" /> : <FastForward size={14} />} Fast-forward time
            </button>
            <button
              onClick={() => act(`/api/campaigns/${id}/advance?until=complete`, "all")}
              disabled={!!busy}
              title="Skip ahead until every silent creator has had their reminder and been marked no-response"
              className="inline-flex items-center gap-1.5 rounded-lg bg-leaf-600 hover:bg-leaf-700 text-white text-sm px-3 py-1.5 disabled:opacity-50"
            >
              {busy === "all" ? <Loader2 size={14} className="animate-spin" /> : <SkipForward size={14} />} Run to completion
            </button>
          </div>
        )}
        <button onClick={load} className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-gray-900">
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {c.status === "rejected" ? (
        <Card title={<span className="flex items-center gap-2 text-rose-800"><AlertTriangle size={16} /> Upload rejected: nothing was sent to creators</span>}>
          <ol className="list-decimal list-inside space-y-1.5 text-sm text-gray-800">
            {c.validation_errors.map((e: Any, i: number) => (
              <li key={i}>
                {e.message}
                <span className="ml-2 text-[10px] font-mono text-gray-400">{e.code}</span>
              </li>
            ))}
          </ol>
          <p className="text-xs text-gray-500 mt-3">
            {managerMail.length
              ? `The manager was emailed this list (${managerMail.map((m: Any) => `${m.to_address}: ${m.delivery}`).join(", ")}).`
              : "There was no valid manager email in the file, so these problems are reported here and in the API response only."}
          </p>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <Kpi label="Confirmed" value={count("confirmed")} tone="text-emerald-700" icon={<CheckCircle2 size={14} />} accent="bg-emerald-500" />
            <Kpi label="Declined" value={count("declined")} tone="text-rose-700" icon={<XCircle size={14} />} accent="bg-rose-400" hint={`${invs.filter((i) => i.opted_out).length} asked not to be emailed`} />
            <Kpi label="Escalated" value={count("escalated")} tone="text-amber-700" hint="Waiting on manager" icon={<Flag size={14} />} accent="bg-amber-400" />
            <Kpi label="No response" value={count("no_response")} tone="text-gray-600" icon={<UserX size={14} />} accent="bg-gray-400" />
            <Kpi label="In progress" value={count("awaiting_reply")} tone="text-sky-700" icon={<Hourglass size={14} />} accent="bg-sky-400" hint={`${closed}/${invs.length} accounted for`} />
            <Kpi
              label="Confirmed spend"
              value={inr(spend)}
              icon={<IndianRupee size={14} />}
              accent="bg-leaf-600"
              hint={confirmedInvs.length ? `${inr(spend - stdOfConfirmed)} over standard · ${inr(maxOfConfirmed - spend)} under max` : `Max exposure ${inr(maxBudget)}`}
            />
          </div>

          <div className="bg-white/90 rounded-2xl border border-gray-200/80 shadow-[0_1px_2px_rgba(16,24,20,0.04)] p-4">
            <div className="flex flex-wrap gap-2 items-center justify-between text-xs text-gray-600 mb-2">
              <span>Every invitation, accounted for</span>
              <span className="flex flex-wrap gap-3">
                {segments.map(([s, col]) => (
                  <span key={s} className="inline-flex items-center gap-1">
                    <span className={`w-2.5 h-2.5 rounded-sm ${col}`} /> {STATE_TO_STATUS[s].replace("_", " ").toLowerCase()} {count(s)}
                  </span>
                ))}
              </span>
            </div>
            <div className="flex h-3 rounded-full overflow-hidden bg-gray-100">
              {segments.map(([s, col]) => (count(s) ? <div key={s} className={col} style={{ width: `${(count(s) / invs.length) * 100}%` }} /> : null))}
            </div>
          </div>
        </>
      )}

      {invs.some((i) => i.state === "escalated") && (
        <section className="rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50/40 p-4 fade-up">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
            <Flag size={16} /> Needs the manager&apos;s decision
          </div>
          <p className="text-xs text-amber-800/80 mt-0.5">
            These creators asked for something the brief doesn&apos;t cover. The assistant neither agreed nor refused, told them the manager will get back to them, and sent an ESCALATION email. Open one to approve, refuse the request, or decline.
          </p>
          <ul className="mt-3 grid md:grid-cols-2 gap-2">
            {invs
              .filter((i) => i.state === "escalated")
              .map((i) => (
                <li key={i.id}>
                  <button
                    onClick={() => pick(i.id)}
                    className="w-full text-left rounded-xl bg-white/80 border border-amber-100 hover:border-amber-300 px-3 py-2 text-sm"
                  >
                    <span className="font-mono text-xs text-gray-500 mr-2">{i.invite_id}</span>
                    <span className="font-medium text-gray-900">{i.creator_name}</span>
                    <span className="block text-xs text-amber-900 mt-0.5">{i.escalation_reason || i.outcome_reason}</span>
                  </button>
                </li>
              ))}
          </ul>
        </section>
      )}

      {!!c.warnings?.length && (
        <Card title="Warnings (upload still accepted)">
          <ul className="text-sm text-amber-800 list-disc list-inside space-y-1">
            {c.warnings.map((w: Any, i: number) => (
              <li key={i}>{w.message}</li>
            ))}
          </ul>
        </Card>
      )}

      {c.status !== "rejected" && (
        <div className="grid xl:grid-cols-5 gap-4 items-start">
          <Card title={`Invitations (${invs.length})`} className="xl:col-span-3" action={<span className="text-xs text-gray-500">Click a row to open the thread</span>}>
            <div className="overflow-x-auto -mx-4">
              <table className="w-full text-sm">
                <thead className="text-xs text-gray-500 text-left">
                  <tr className="border-b border-gray-100">
                    <th className="px-3 py-2 font-medium">Invite</th>
                    <th className="px-3 py-2 font-medium">Creator</th>
                    <th className="px-3 py-2 font-medium text-right">Standard</th>
                    <th className="px-3 py-2 font-medium text-right">Max</th>
                    <th className="px-3 py-2 font-medium text-right">Offered</th>
                    <th className="px-3 py-2 font-medium text-right">Agreed</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 font-medium">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {invs.map((i) => (
                    <tr
                      key={i.id}
                      onClick={() => pick(i.id)}
                      className={`border-b border-gray-50 cursor-pointer ${sel === i.id ? "bg-leaf-50" : "hover:bg-gray-50"}`}
                    >
                      <td className="px-3 py-2 font-mono text-xs whitespace-nowrap">{i.invite_id}</td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-gray-900 whitespace-nowrap">{i.creator_name || i.creator_id}</div>
                        <div className="text-[11px] text-gray-500">
                          {i.creator_id} · {i.niche || "—"}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-gray-600">{inr(i.standard_fee)}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-gray-600">{inr(i.max_fee)}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{inr(i.offered_fee)}</td>
                      <td className="px-3 py-2 text-right tabular-nums font-medium">{i.state === "confirmed" ? inr(i.agreed_fee) : "–"}</td>
                      <td className="px-3 py-2">
                        <Badge value={STATE_TO_STATUS[i.state]} />
                      </td>
                      <td className="px-3 py-2 text-[11px] text-gray-600 min-w-40">
                        <div className="flex flex-wrap gap-1">
                          {i.countered && <span className="bg-gray-100 px-1.5 rounded">final offer sent</span>}
                          {i.clarification_asked && <span className="bg-gray-100 px-1.5 rounded">clarified</span>}
                          {i.reminder_sent && <span className="bg-gray-100 px-1.5 rounded">reminded</span>}
                          {i.opted_out && <span className="bg-rose-50 text-rose-700 px-1.5 rounded">do not contact</span>}
                        </div>
                        <div className="mt-0.5">{i.outcome_reason || nextActionLabel(i)}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="xl:col-span-2 space-y-4">
            {!selected ? (
              <Card title="Conversation">
                <p className="text-sm text-gray-500">Select an invitation to see its email thread, the AI&apos;s reading of each reply, and to simulate a creator reply.</p>
              </Card>
            ) : (
              <Card
                title={
                  <span className="flex items-center gap-2">
                    <span className="font-mono text-xs">{selected.invite_id}</span> {selected.creator_name}
                    <Badge value={STATE_TO_STATUS[selected.state]} />
                  </span>
                }
              >
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs mb-3">
                  <dt className="text-gray-500">Email</dt>
                  <dd className="truncate">{selected.creator_email}</dd>
                  <dt className="text-gray-500">Campaign</dt>
                  <dd>{selected.campaign_name}</dd>
                  <dt className="text-gray-500">Deliverables</dt>
                  <dd>{selected.deliverables}</dd>
                  <dt className="text-gray-500">Post by</dt>
                  <dd>{selected.post_deadline}</dd>
                  <dt className="text-gray-500">Fee rules</dt>
                  <dd>
                    standard {inr(selected.standard_fee)} · max {inr(selected.max_fee)}
                  </dd>
                  {selected.escalation_reason && (
                    <>
                      <dt className="text-gray-500">Escalated for</dt>
                      <dd className="text-amber-800">{selected.escalation_reason}</dd>
                    </>
                  )}
                </dl>
                {selected.state === "escalated" && (
                  <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                    <div className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                      <Flag size={13} /> Manager decision: {selected.escalation_reason}
                    </div>
                    <p className="text-[11px] text-amber-800/80 mt-0.5">
                      The creator is waiting. Whatever you choose, they get a polite email and the decision is logged. The fee can never go above the approved max of {inr(selected.max_fee)}.
                    </p>
                    <div className="grid sm:grid-cols-2 gap-2 mt-2">
                      <label className="text-[11px] text-gray-600">
                        Fee if approved
                        <input
                          value={mFee}
                          onChange={(e) => setMFee(e.target.value)}
                          inputMode="numeric"
                          placeholder={String(selected.offered_fee ?? selected.standard_fee)}
                          className="mt-0.5 w-full rounded-md border border-gray-300 bg-white px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-amber-200"
                        />
                      </label>
                      <label className="text-[11px] text-gray-600">
                        Note to the creator (optional)
                        <input
                          value={mNote}
                          onChange={(e) => setMNote(e.target.value)}
                          placeholder="e.g. Exclusivity is limited to skincare"
                          className="mt-0.5 w-full rounded-md border border-gray-300 bg-white px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-amber-200"
                        />
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-2 mt-2">
                      <button
                        onClick={() => decide("approve")}
                        disabled={!!busy}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium px-3 py-1.5 disabled:opacity-50"
                      >
                        {busy === "approve" ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />} Approve and confirm at{" "}
                        {inr(Number(String(mFee).replace(/[^0-9.]/g, "")) || selected.offered_fee || selected.standard_fee)}
                      </button>
                      <button
                        onClick={() => decide("refuse_request")}
                        disabled={!!busy}
                        title="Say no to the extra request, but keep the fee offer open"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-xs font-medium px-3 py-1.5 disabled:opacity-50"
                      >
                        {busy === "refuse_request" ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />} Refuse request, keep offer
                      </button>
                      <button
                        onClick={() => decide("decline")}
                        disabled={!!busy}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white hover:bg-rose-50 text-rose-700 text-xs font-medium px-3 py-1.5 disabled:opacity-50"
                      >
                        {busy === "decline" ? <Loader2 size={13} className="animate-spin" /> : <XCircle size={13} />} Decline creator
                      </button>
                    </div>
                  </div>
                )}
                {mResult && (
                  <div className={`mb-3 rounded-md p-2 text-xs ${mResult.ok ? "bg-leaf-50 text-leaf-900" : "bg-rose-50 text-rose-800"}`}>
                    {mResult.ok ? (
                      <>
                        <b>{mResult.status}</b> · {mResult.note}
                        {mResult.summary_sent ? " Summary emailed to the manager." : ""}
                      </>
                    ) : (
                      mResult.error
                    )}
                  </div>
                )}
                <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
                  {thread.map((e: Any) => (
                    <div key={e.id} className={`rounded-xl border p-3 text-xs fade-up ${e.direction === "inbound" ? "bg-sky-50/70 border-sky-100 ml-8 rounded-tr-sm" : e.to_address === selected.manager_email ? "bg-amber-50/70 border-amber-100" : "bg-white border-gray-200 mr-8 rounded-tl-sm"}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-gray-800 flex items-center gap-1">
                          {e.direction === "inbound" ? <MailOpen size={12} /> : <Mail size={12} />}
                          {e.direction === "inbound" ? "Creator" : e.to_address === selected.manager_email ? "To manager" : "Glowleaf"} · {KIND_LABEL[e.kind] || e.kind}
                        </span>
                        <span className="text-gray-400">{ago(e.created_at)}</span>
                      </div>
                      <div className="font-medium mt-1 text-gray-900">{e.subject}</div>
                      <pre className="whitespace-pre-wrap font-sans text-gray-700 mt-1">{e.body || <i className="text-gray-400">(empty reply)</i>}</pre>
                      <div className="mt-1.5 flex items-center gap-2">
                        <DeliveryTag d={e.delivery} error={e.error} />
                      </div>
                      {e.ai && (
                        <div className="mt-2 rounded-lg bg-white border border-violet-100 p-2 text-[11px]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center gap-1 font-medium text-violet-800">
                              <Bot size={12} /> {e.ai.source === "rules" ? "Rule-based reading" : "AI reading"}
                            </span>
                            <IntentPill intent={e.ai.intent} />
                            {e.ai.fee ? <span className="rounded-md bg-gray-100 px-1.5 py-0.5 font-semibold text-gray-800">{inr(e.ai.fee)}</span> : null}
                            {(e.ai.special_requests || []).map((r: string) => (
                              <span key={r} className="rounded-md bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-200 px-1.5 py-0.5 font-semibold">
                                {r.replace("_", " ")}
                              </span>
                            ))}
                            <span className="ml-auto text-gray-400 tabular-nums">{Math.round((e.ai.confidence || 0) * 100)}% sure</span>
                          </div>
                          <div className="mt-1 h-1 rounded-full bg-gray-100 overflow-hidden">
                            <div className="h-full bg-violet-400" style={{ width: `${Math.round((e.ai.confidence || 0) * 100)}%` }} />
                          </div>
                          {e.ai.reasoning && <div className="text-gray-500 italic mt-1">{e.ai.reasoning}</div>}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="mt-4 border-t border-gray-100 pt-3">
                  <div className="text-xs font-medium text-gray-700 mb-1.5 flex items-center gap-1">
                    <Inbox size={12} /> Simulate a reply from {selected.creator_name?.split(" ")[0] || "the creator"}
                  </div>
                  <div className="flex flex-wrap gap-1 mb-2">
                    {QUICK_REPLIES.map((q) => (
                      <button key={q} onClick={() => setReply(q)} className="text-[11px] rounded-full border border-gray-200 px-2 py-0.5 hover:bg-gray-50 text-gray-600">
                        {q.length > 34 ? q.slice(0, 32) + "…" : q}
                      </button>
                    ))}
                  </div>
                  <textarea
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    rows={3}
                    placeholder="Type the creator's reply in their own words…"
                    className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-leaf-200"
                  />
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-[11px] text-gray-500">{selected.state !== "awaiting_reply" ? "This invitation is closed; a new reply will be logged but not acted on." : nextActionLabel(selected)}</span>
                    <button
                      onClick={sendReply}
                      disabled={busy === "reply"}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-leaf-600 hover:bg-leaf-700 text-white text-sm px-3 py-1.5 disabled:opacity-50"
                    >
                      {busy === "reply" ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Send as creator
                    </button>
                  </div>
                  {lastReply && (
                    <div className={`mt-2 rounded-md p-2 text-xs ${lastReply.ok ? "bg-leaf-50 text-leaf-900" : "bg-rose-50 text-rose-800"}`}>
                      {lastReply.ok ? (
                        <>
                          <b>{lastReply.status}</b> · {lastReply.note}
                        </>
                      ) : (
                        lastReply.error
                      )}
                    </div>
                  )}
                </div>
              </Card>
            )}
          </div>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-4 items-start">
        {c.status !== "rejected" && (
          <Card
            title="Creator outreach summary"
            action={
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(d.summary_lines.join("\n"));
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="text-xs text-gray-500 hover:text-gray-800 inline-flex items-center gap-1"
              >
                {copied ? <Check size={12} /> : <Copy size={12} />} Copy
              </button>
            }
          >
            <pre className="font-mono text-sm bg-gray-50 rounded-lg p-3 overflow-x-auto">{d.summary_lines.join("\n")}</pre>
            <p className="text-xs text-gray-500 mt-2 flex items-center gap-1">
              {c.summary_sent_at && c.status === "complete" ? (
                <>
                  <ShieldCheck size={12} className="text-emerald-600" /> Emailed to the manager {time(c.summary_sent_at)}
                </>
              ) : (
                <>
                  <Clock size={12} /> Live preview. Emailed automatically once every invitation is closed.
                </>
              )}
            </p>
          </Card>
        )}

        <Card title="Emails to the manager">
          {!managerMail.length && <p className="text-sm text-gray-500">None yet. Escalations and the final summary will appear here.</p>}
          <ul className="space-y-2">
            {managerMail.map((e: Any) => (
              <li key={e.id} className="text-xs rounded-lg border border-amber-100 bg-amber-50/50 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-gray-900">{e.subject}</span>
                  <DeliveryTag d={e.delivery} error={e.error} />
                </div>
                <div className="text-gray-500">
                  to {e.to_address} · {time(e.created_at)}
                </div>
                <details className="mt-1">
                  <summary className="cursor-pointer text-gray-600">Show email</summary>
                  <pre className="whitespace-pre-wrap font-sans text-gray-700 mt-1">{e.body}</pre>
                  {e.error && <p className="text-rose-700 mt-1">Delivery error: {e.error}</p>}
                </details>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title="Activity log">
        <ol className="relative border-l border-leaf-100 ml-2 space-y-2.5">
          {[...(d.events || [])].reverse().map((ev: Any) => (
            <li key={ev.id} className="ml-4 text-sm">
              <span className="absolute -left-1.5 mt-1.5 w-3 h-3 rounded-full bg-white border-2 border-leaf-500" />
              <span className="text-xs text-gray-400 mr-2">{time(ev.created_at)}</span>
              {ev.invite_id && <span className="font-mono text-xs text-gray-600 mr-2">{ev.invite_id}</span>}
              <span className="text-gray-800">{ev.message}</span>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
