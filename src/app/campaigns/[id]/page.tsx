"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowLeft, Bot, Check, CheckCircle2, Clock, Copy, FastForward, Flag, Hourglass, Inbox, IndianRupee, Loader2, Mail, MailOpen, MessageSquareText, RefreshCw, RotateCcw, Send, ShieldCheck, SkipForward, XCircle } from "lucide-react";
import { Avatar, Badge, Bar, Card, CountUp, DeliveryTag, Donut, Empty, IntentPill, KIND_LABEL, Kpi, PageHeader, STATE_TO_STATUS, STATUS_DOT, STATUS_HEX, ago, inr, time } from "@/components/ui";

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

  const backBtn = (
    <Link href="/" title="Back to dashboard" className="w-9 h-9 rounded-full bg-lav-100 hover:bg-brand-50 text-navy-600 hover:text-brand-600 grid place-items-center transition-colors">
      <ArrowLeft size={18} />
    </Link>
  );

  if (err && !d)
    return (
      <div className="space-y-5">
        <PageHeader title="Campaign" crumbs={[{ label: "Dashboard", href: "/" }, { label: "Campaign" }]} back={backBtn} />
        <Card>
          <p className="text-sm text-rose-700">Could not load this campaign: {err}</p>
        </Card>
      </div>
    );
  if (!d)
    return (
      <div className="space-y-5">
        <div className="skeleton h-24" />
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="skeleton h-20" />
          ))}
        </div>
        <div className="skeleton h-72" />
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
    { key: "confirmed", label: "Confirmed" },
    { key: "awaiting_reply", label: "In progress" },
    { key: "escalated", label: "Escalated" },
    { key: "declined", label: "Declined" },
    { key: "no_response", label: "No response" },
  ];
  const feeScale = Math.max(1, ...invs.map((i) => Number(i.max_fee)));

  return (
    <div className="space-y-5">
      <PageHeader
        crumbs={[{ label: "Dashboard", href: "/" }, { label: "Campaign" }]}
        back={backBtn}
        title={
          <span className="flex items-center gap-3 flex-wrap">
            {c.file_name || "Upload"} <Badge value={c.status} />
            {c.simulated && <span className="text-[11px] font-semibold text-brand-700 bg-brand-50 px-2.5 py-1 rounded-full">Scripted replies</span>}
          </span>
        }
        subtitle={
          <>
            Uploaded {time(c.created_at)} · Manager {c.manager_emails?.join(", ") || "none"}
          </>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {c.status === "active" && (
              <>
                <button
                  onClick={() => act(`/api/campaigns/${id}/advance`, "ff")}
                  disabled={!!busy}
                  title="Treat the waiting period as over: sends due reminders, or marks no-response after the reminder"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white ring-1 ring-lav-200 hover:ring-navy-300 text-navy-700 text-sm font-medium px-4 py-2.5 transition disabled:opacity-50"
                >
                  {busy === "ff" ? <Loader2 size={15} className="animate-spin" /> : <FastForward size={15} />} Fast-forward
                </button>
                <button
                  onClick={() => act(`/api/campaigns/${id}/advance?until=complete`, "all")}
                  disabled={!!busy}
                  title="Skip ahead until every silent creator has had their reminder and been marked no-response"
                  className="inline-flex items-center gap-1.5 rounded-full bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold px-4 py-2.5 shadow-md shadow-brand-500/30 transition disabled:opacity-50"
                >
                  {busy === "all" ? <Loader2 size={15} className="animate-spin" /> : <SkipForward size={15} />} Run to completion
                </button>
              </>
            )}
            <button onClick={load} title="Refresh" className="w-11 h-11 rounded-full bg-lav-100 hover:bg-lav-200 text-navy-600 grid place-items-center transition-colors">
              <RefreshCw size={16} />
            </button>
          </div>
        }
      />

      {c.status === "rejected" ? (
        <Card
          title={
            <span className="flex items-center gap-2 text-rose-700">
              <AlertTriangle size={18} /> Upload rejected: nothing was sent to creators
            </span>
          }
        >
          <ol className="space-y-2">
            {c.validation_errors.map((e: Any, i: number) => (
              <li key={i} className="flex items-start gap-3 rounded-2xl bg-rose-50/60 px-4 py-3 text-sm text-ink animate-fade-up" style={{ animationDelay: `${i * 50}ms` }}>
                <span className="shrink-0 w-6 h-6 rounded-full bg-rose-500 text-white text-xs font-semibold grid place-items-center">{i + 1}</span>
                <span className="flex-1">{e.message}</span>
                <span className="text-[10px] font-mono text-rose-400 mt-0.5">{e.code}</span>
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted mt-4">
            {managerMail.length
              ? `The manager was emailed this list (${managerMail.map((m: Any) => `${m.to_address}: ${m.delivery}`).join(", ")}).`
              : "There was no valid manager email in the file, so these problems are reported here and in the API response only."}
          </p>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <Kpi label="Confirmed" value={<CountUp value={count("confirmed")} />} hint={`${count("declined")} declined · ${count("no_response")} no response`} icon={<CheckCircle2 size={20} />} delay={40} />
            <Kpi label="In progress" value={<CountUp value={count("awaiting_reply")} />} hint={`${closed}/${invs.length} accounted for`} icon={<Hourglass size={19} />} color="navy" delay={100} />
            <Kpi label="Escalated" value={<CountUp value={count("escalated")} />} hint="Waiting on the manager" icon={<Flag size={19} />} color="amber" delay={160} />
            <Kpi
              label="Confirmed spend"
              value={<CountUp value={spend} format={(n) => inr(Math.round(n))} />}
              hint={confirmedInvs.length ? `${inr(spend - stdOfConfirmed)} over standard · ${inr(maxOfConfirmed - spend)} under max` : `Max exposure ${inr(maxBudget)}`}
              icon={<IndianRupee size={19} />}
              color="navy"
              delay={220}
            />
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 [&>*]:min-w-0">
            <Card title="Every invitation, accounted for" className="xl:col-span-5" delay={200}>
              <div className="flex flex-col sm:flex-row items-center gap-6 mt-2">
                <Donut segments={segments.map((s) => ({ ...s, value: count(s.key), color: STATUS_HEX[s.key] }))} size={180} thickness={22}>
                  <div>
                    <div className="text-xs text-muted">Closed</div>
                    <div className="text-3xl font-semibold text-navy-700 tabular-nums">
                      {closed}
                      <span className="text-base text-muted">/{invs.length}</span>
                    </div>
                  </div>
                </Donut>
                <ul className="flex-1 w-full space-y-2.5">
                  {segments.map((s, i) => (
                    <li key={s.key} className="flex items-center gap-3 animate-fade-up" style={{ animationDelay: `${260 + i * 60}ms` }}>
                      <span className={`w-1.5 h-7 rounded-full ${STATUS_DOT[s.key]}`} />
                      <span className="flex-1 text-sm text-navy-600">{s.label}</span>
                      <span className="text-sm font-semibold text-ink tabular-nums w-6 text-right">{count(s.key)}</span>
                      <span className="rounded-lg bg-lav-100 text-navy-700 text-[11px] font-semibold px-2 py-1 tabular-nums w-12 text-center">
                        {invs.length ? Math.round((count(s.key) / invs.length) * 100) : 0}%
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </Card>

            <Card
              title="Fee position"
              className="xl:col-span-7"
              delay={260}
              action={
                <span className="flex flex-wrap items-center gap-3 text-[11px] text-muted">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-brand-500" /> Agreed
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-navy-200" /> Offered
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-0.5 h-3 bg-navy-600" /> Standard
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-0.5 h-3 bg-amber-400" /> Max
                  </span>
                </span>
              }
            >
              <div className="mt-2 space-y-3 max-h-64 overflow-y-auto scroll-thin pr-1">
                {invs.map((i, n) => {
                  const fee = i.state === "confirmed" ? Number(i.agreed_fee) : Number(i.offered_fee ?? i.standard_fee);
                  return (
                    <button key={i.id} onClick={() => pick(i.id)} className="w-full grid grid-cols-[7.5rem_1fr_5rem] items-center gap-3 text-left group">
                      <span className="text-xs text-navy-600 truncate group-hover:text-brand-600">
                        <span className="font-mono text-[10px] text-muted mr-1">{i.invite_id}</span>
                        {i.creator_name?.split(" ")[0]}
                      </span>
                      <span className="relative h-5 rounded-full bg-lav-100">
                        <span
                          className={`absolute inset-y-0 left-0 rounded-full origin-left animate-grow-x ${i.state === "confirmed" ? "bg-gradient-to-r from-brand-400 to-brand-500" : "bg-navy-200"}`}
                          style={{ width: `${(fee / feeScale) * 100}%`, animationDelay: `${300 + n * 50}ms` }}
                        />
                        <span className="absolute -inset-y-0.5 w-0.5 bg-navy-600 rounded" style={{ left: `${(Number(i.standard_fee) / feeScale) * 100}%` }} title={`Standard ${inr(i.standard_fee)}`} />
                        <span className="absolute -inset-y-0.5 w-0.5 bg-amber-400 rounded" style={{ left: `calc(${(Number(i.max_fee) / feeScale) * 100}% - 2px)` }} title={`Max ${inr(i.max_fee)}`} />
                      </span>
                      <span className={`text-xs font-semibold tabular-nums text-right ${i.state === "confirmed" ? "text-brand-600" : "text-muted"}`}>{inr(fee)}</span>
                    </button>
                  );
                })}
              </div>
            </Card>
          </div>
        </>
      )}

      {invs.some((i) => i.state === "escalated") && (
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-amber-50 via-amber-50 to-brand-50 p-5 ring-1 ring-amber-200 animate-fade-up">
          <div className="absolute -right-10 -top-10 w-40 h-40 rounded-full bg-amber-200/40 blur-2xl" />
          <div className="relative flex items-center gap-3">
            <span className="w-10 h-10 rounded-full bg-amber-400 text-white grid place-items-center shadow-lg shadow-amber-400/30 animate-pulse-ring">
              <Flag size={18} />
            </span>
            <div>
              <div className="text-[15px] font-semibold text-amber-900">Needs the manager&apos;s decision</div>
              <p className="text-xs text-amber-800/80">
                These creators asked for something the brief doesn&apos;t cover. The assistant neither agreed nor refused and sent an ESCALATION email. Open one to approve, refuse the request, or decline.
              </p>
            </div>
          </div>
          <ul className="relative mt-4 grid md:grid-cols-2 xl:grid-cols-3 gap-3">
            {invs
              .filter((i) => i.state === "escalated")
              .map((i) => (
                <li key={i.id}>
                  <button
                    onClick={() => pick(i.id)}
                    className={`w-full text-left rounded-2xl bg-white px-4 py-3 flex items-center gap-3 transition-all hover:-translate-y-0.5 hover:shadow-md ${sel === i.id ? "ring-2 ring-amber-400" : "ring-1 ring-amber-100"}`}
                  >
                    <Avatar name={i.creator_name || i.creator_id} size={38} />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-ink truncate">{i.creator_name}</span>
                      <span className="block text-xs text-amber-800 truncate">Asked for {i.escalation_reason || i.outcome_reason}</span>
                    </span>
                    <span className="font-mono text-[10px] text-muted">{i.invite_id}</span>
                  </button>
                </li>
              ))}
          </ul>
        </section>
      )}

      {!!c.warnings?.length && (
        <Card title={<span className="flex items-center gap-2 text-amber-800"><AlertTriangle size={16} /> Warnings (upload still accepted)</span>}>
          <ul className="text-sm text-amber-900 space-y-1.5">
            {c.warnings.map((w: Any, i: number) => (
              <li key={i} className="rounded-xl bg-amber-50 px-3 py-2">
                {w.message}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {c.status !== "rejected" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start [&>*]:min-w-0">
          <Card title={`Invitations (${invs.length})`} className="xl:col-span-7" delay={300} action={<span className="text-xs text-muted">Click a row to open the conversation</span>}>
            <div className="overflow-x-auto -mx-5 mt-2 scroll-thin">
              <table className="w-full text-sm">
                <thead className="text-xs text-muted text-left">
                  <tr className="border-b border-lav-100">
                    <th className="px-5 py-3 font-medium">Creator</th>
                    <th className="px-3 py-3 font-medium text-right">Standard</th>
                    <th className="px-3 py-3 font-medium text-right">Max</th>
                    <th className="px-3 py-3 font-medium text-right">Offered</th>
                    <th className="px-3 py-3 font-medium text-right">Agreed</th>
                    <th className="px-3 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {invs.map((i, n) => (
                    <tr
                      key={i.id}
                      onClick={() => pick(i.id)}
                      style={{ animationDelay: `${n * 35}ms` }}
                      className={`border-b border-lav-100/70 cursor-pointer transition-colors animate-fade-up ${sel === i.id ? "bg-brand-50/70" : "hover:bg-lav-50"}`}
                    >
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={i.creator_name || i.creator_id} size={36} />
                          <div className="min-w-0">
                            <div className="font-semibold text-ink whitespace-nowrap">{i.creator_name || i.creator_id}</div>
                            <div className="text-[11px] text-muted whitespace-nowrap">
                              <span className="font-mono">{i.invite_id}</span> · {i.niche || "—"}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums text-muted">{inr(i.standard_fee)}</td>
                      <td className="px-3 py-3 text-right tabular-nums text-muted">{inr(i.max_fee)}</td>
                      <td className="px-3 py-3 text-right tabular-nums text-navy-600">{inr(i.offered_fee)}</td>
                      <td className="px-3 py-3 text-right tabular-nums font-semibold text-brand-600">{i.state === "confirmed" ? inr(i.agreed_fee) : "–"}</td>
                      <td className="px-3 py-3">
                        <Badge value={STATE_TO_STATUS[i.state]} />
                      </td>
                      <td className="px-5 py-3 text-[11px] text-muted min-w-44">
                        <div className="flex flex-wrap gap-1">
                          {i.countered && <span className="bg-lav-100 text-navy-600 px-2 py-0.5 rounded-full">final offer sent</span>}
                          {i.clarification_asked && <span className="bg-lav-100 text-navy-600 px-2 py-0.5 rounded-full">clarified</span>}
                          {i.reminder_sent && <span className="bg-lav-100 text-navy-600 px-2 py-0.5 rounded-full">reminded</span>}
                          {i.opted_out && <span className="bg-rose-50 text-rose-700 px-2 py-0.5 rounded-full">do not contact</span>}
                        </div>
                        <div className="mt-1">{i.outcome_reason || nextActionLabel(i)}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="xl:col-span-5 xl:sticky xl:top-4">
            {!selected ? (
              <Card title="Conversation" delay={340}>
                <Empty icon={<MessageSquareText size={26} />} title="Pick an invitation">
                  See its email thread, the AI&apos;s reading of each reply, and reply as the creator.
                </Empty>
              </Card>
            ) : (
              <Card
                key={selected.id}
                bodyClass="p-0"
                className="overflow-hidden animate-scale-in"
                title={undefined}
              >
                <div className="px-5 pt-5 pb-4 bg-gradient-to-br from-lav-100 to-white">
                  <div className="flex items-center gap-3">
                    <Avatar name={selected.creator_name || selected.creator_id} size={46} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[17px] font-semibold text-ink">{selected.creator_name}</span>
                        <Badge value={STATE_TO_STATUS[selected.state]} />
                      </div>
                      <div className="text-xs text-muted truncate">
                        <span className="font-mono">{selected.invite_id}</span> · {selected.creator_email}
                      </div>
                    </div>
                  </div>
                  <dl className="grid grid-cols-2 gap-2 mt-4 text-xs">
                    {[
                      ["Campaign", selected.campaign_name],
                      ["Deliverables", selected.deliverables],
                      ["Post by", selected.post_deadline],
                      ["Fee rules", `${inr(selected.standard_fee)} → max ${inr(selected.max_fee)}`],
                    ].map(([k, v]) => (
                      <div key={k} className="rounded-xl bg-white/80 px-3 py-2">
                        <dt className="text-[10px] uppercase tracking-wide text-muted">{k}</dt>
                        <dd className="text-ink font-medium truncate">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>

                <div className="px-5 py-4">
                  {selected.state === "escalated" && (
                    <div className="mb-4 rounded-2xl bg-amber-50 ring-1 ring-amber-200 p-4 animate-fade-up">
                      <div className="text-sm font-semibold text-amber-900 flex items-center gap-2">
                        <Flag size={15} /> Your decision: {selected.escalation_reason}
                      </div>
                      <p className="text-[11px] text-amber-800/80 mt-1">
                        The creator gets a polite email either way, and the decision is logged. The fee can never go above the approved max of {inr(selected.max_fee)}.
                      </p>
                      <div className="grid sm:grid-cols-2 gap-2 mt-3">
                        <label className="text-[11px] font-medium text-navy-600">
                          Fee if approved
                          <input
                            value={mFee}
                            onChange={(e) => setMFee(e.target.value)}
                            inputMode="numeric"
                            placeholder={String(selected.offered_fee ?? selected.standard_fee)}
                            className="mt-1 w-full rounded-xl bg-white ring-1 ring-amber-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                          />
                        </label>
                        <label className="text-[11px] font-medium text-navy-600">
                          Note to the creator (optional)
                          <input
                            value={mNote}
                            onChange={(e) => setMNote(e.target.value)}
                            placeholder="e.g. Exclusivity limited to skincare"
                            className="mt-1 w-full rounded-xl bg-white ring-1 ring-amber-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                          />
                        </label>
                      </div>
                      <div className="flex flex-wrap gap-2 mt-3">
                        <button
                          onClick={() => decide("approve")}
                          disabled={!!busy}
                          className="inline-flex items-center gap-1.5 rounded-full bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold px-4 py-2 shadow-md shadow-brand-500/30 transition disabled:opacity-50"
                        >
                          {busy === "approve" ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />} Approve at{" "}
                          {inr(Number(String(mFee).replace(/[^0-9.]/g, "")) || selected.offered_fee || selected.standard_fee)}
                        </button>
                        <button
                          onClick={() => decide("refuse_request")}
                          disabled={!!busy}
                          title="Say no to the extra request, but keep the fee offer open"
                          className="inline-flex items-center gap-1.5 rounded-full bg-white ring-1 ring-navy-200 hover:ring-navy-400 text-navy-700 text-xs font-semibold px-4 py-2 transition disabled:opacity-50"
                        >
                          {busy === "refuse_request" ? <Loader2 size={13} className="animate-spin" /> : <RotateCcw size={13} />} Refuse request, keep offer
                        </button>
                        <button
                          onClick={() => decide("decline")}
                          disabled={!!busy}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white ring-1 ring-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-semibold px-4 py-2 transition disabled:opacity-50"
                        >
                          {busy === "decline" ? <Loader2 size={13} className="animate-spin" /> : <XCircle size={13} />} Decline
                        </button>
                      </div>
                    </div>
                  )}
                  {mResult && (
                    <div className={`mb-4 rounded-2xl px-4 py-3 text-xs animate-scale-in ${mResult.ok ? "bg-brand-50 text-brand-900" : "bg-rose-50 text-rose-800"}`}>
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

                  <div className="space-y-3 max-h-[460px] overflow-y-auto scroll-thin pr-1">
                    {thread.map((e: Any, n: number) => {
                      const inbound = e.direction === "inbound";
                      const toManager = !inbound && e.to_address === selected.manager_email;
                      return (
                        <div key={e.id} className={`flex gap-2 animate-fade-up ${inbound ? "flex-row-reverse" : ""}`} style={{ animationDelay: `${n * 50}ms` }}>
                          <span
                            className={`shrink-0 w-8 h-8 rounded-full grid place-items-center ${inbound ? "bg-navy-600 text-white" : toManager ? "bg-amber-400 text-white" : "bg-brand-500 text-white"}`}
                          >
                            {inbound ? <MailOpen size={14} /> : toManager ? <Flag size={14} /> : <Mail size={14} />}
                          </span>
                          <div
                            className={`min-w-0 flex-1 rounded-2xl p-3.5 text-xs ${
                              inbound ? "bg-navy-50 rounded-tr-md" : toManager ? "bg-amber-50 ring-1 ring-amber-100 rounded-tl-md" : "bg-lav-50 ring-1 ring-lav-200 rounded-tl-md"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-navy-700">
                                {inbound ? "Creator" : toManager ? "To manager" : "Glowleaf"} · <span className="font-normal text-muted">{KIND_LABEL[e.kind] || e.kind}</span>
                              </span>
                              <span className="text-muted shrink-0">{ago(e.created_at)}</span>
                            </div>
                            <div className="font-semibold mt-1 text-ink">{e.subject}</div>
                            <pre className="whitespace-pre-wrap font-sans text-navy-700/90 mt-1.5 leading-relaxed">{e.body || <i className="text-muted">(empty reply)</i>}</pre>
                            <div className="mt-2">
                              <DeliveryTag d={e.delivery} error={e.error} />
                            </div>
                            {e.ai && (
                              <div className="mt-2.5 rounded-xl bg-white ring-1 ring-brand-100 p-2.5 text-[11px]">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="inline-flex items-center gap-1 font-semibold text-brand-700">
                                    <Bot size={12} /> {e.ai.source === "rules" ? "Rule-based reading" : "AI reading"}
                                  </span>
                                  <IntentPill intent={e.ai.intent} />
                                  {e.ai.fee ? <span className="rounded-full bg-navy-50 px-2 py-0.5 font-semibold text-navy-700">{inr(e.ai.fee)}</span> : null}
                                  {(e.ai.special_requests || []).map((r: string) => (
                                    <span key={r} className="rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 font-semibold">
                                      {r.replace("_", " ")}
                                    </span>
                                  ))}
                                  <span className="ml-auto text-muted tabular-nums">{Math.round((e.ai.confidence || 0) * 100)}% sure</span>
                                </div>
                                <div className="mt-1.5">
                                  <Bar pct={Math.round((e.ai.confidence || 0) * 100)} className="bg-gradient-to-r from-brand-300 to-brand-500" height="h-1" />
                                </div>
                                {e.ai.reasoning && <div className="text-muted italic mt-1.5">{e.ai.reasoning}</div>}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-5 rounded-2xl bg-lav-50 p-4">
                    <div className="text-xs font-semibold text-navy-700 mb-2 flex items-center gap-1.5">
                      <Inbox size={13} /> Reply as {selected.creator_name?.split(" ")[0] || "the creator"}
                    </div>
                    <div className="flex flex-wrap gap-1.5 mb-2.5">
                      {QUICK_REPLIES.map((q) => (
                        <button
                          key={q}
                          onClick={() => setReply(q)}
                          className={`text-[11px] rounded-full px-2.5 py-1 transition-all ${reply === q ? "bg-brand-500 text-white" : "bg-white ring-1 ring-lav-200 text-navy-600 hover:ring-brand-300 hover:text-brand-700"}`}
                        >
                          {q.length > 34 ? q.slice(0, 32) + "…" : q}
                        </button>
                      ))}
                    </div>
                    <textarea
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                      rows={3}
                      placeholder="Type the creator's reply in their own words…"
                      className="w-full rounded-xl bg-white ring-1 ring-lav-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300 resize-none"
                    />
                    <div className="flex items-center justify-between gap-2 mt-2">
                      <span className="text-[11px] text-muted">
                        {selected.state !== "awaiting_reply" ? "Closed: a new reply is logged but not acted on." : nextActionLabel(selected)}
                      </span>
                      <button
                        onClick={sendReply}
                        disabled={busy === "reply"}
                        className="inline-flex items-center gap-1.5 rounded-full bg-navy-600 hover:bg-navy-700 text-white text-sm font-semibold px-4 py-2 transition disabled:opacity-50"
                      >
                        {busy === "reply" ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />} Send as creator
                      </button>
                    </div>
                    {lastReply && (
                      <div className={`mt-2 rounded-xl px-3 py-2 text-xs animate-scale-in ${lastReply.ok ? "bg-brand-50 text-brand-900" : "bg-rose-50 text-rose-800"}`}>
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
                </div>
              </Card>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start [&>*]:min-w-0">
        {c.status !== "rejected" && (
          <Card
            title="Creator outreach summary"
            delay={360}
            action={
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(d.summary_lines.join("\n"));
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
                className="text-xs font-medium text-navy-600 hover:text-brand-600 inline-flex items-center gap-1.5 rounded-full bg-lav-100 px-3 py-1.5 transition-colors"
              >
                {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copied" : "Copy"}
              </button>
            }
          >
            <div className="rounded-2xl bg-navy-800 p-4 overflow-x-auto">
              <pre className="font-mono text-[13px] leading-6">
                {d.summary_lines.map((l: string) => {
                  const [inv, st, fee] = l.split(" | ");
                  const col = st === "CONFIRMED" ? "text-brand-300" : st === "ESCALATED" ? "text-amber-300" : st === "IN_PROGRESS" ? "text-navy-200" : "text-slate-300";
                  return (
                    <div key={l}>
                      <span className="text-white">{inv}</span>
                      <span className="text-navy-300"> | </span>
                      <span className={col}>{st}</span>
                      <span className="text-navy-300"> | </span>
                      <span className="text-white">{fee}</span>
                    </div>
                  );
                })}
              </pre>
            </div>
            <p className="text-xs text-muted mt-3 flex items-center gap-1.5">
              {c.summary_sent_at && c.status === "complete" ? (
                <>
                  <ShieldCheck size={13} className="text-brand-500" /> Emailed to the manager {time(c.summary_sent_at)}
                </>
              ) : (
                <>
                  <Clock size={13} /> Live preview. Emailed automatically once every invitation is closed.
                </>
              )}
            </p>
          </Card>
        )}

        <Card title="Emails to the manager" delay={400}>
          {!managerMail.length && <p className="text-sm text-muted">None yet. Escalations and the final summary will appear here.</p>}
          <ul className="space-y-2.5">
            {managerMail.map((e: Any, n: number) => (
              <li key={e.id} className="rounded-2xl bg-lav-50 p-3.5 text-xs animate-fade-up" style={{ animationDelay: `${n * 50}ms` }}>
                <div className="flex items-center gap-3">
                  <span className={`w-9 h-9 rounded-xl grid place-items-center ${e.kind === "escalation" ? "bg-amber-100 text-amber-700" : e.kind === "summary" ? "bg-brand-100 text-brand-600" : "bg-rose-100 text-rose-600"}`}>
                    {e.kind === "escalation" ? <Flag size={15} /> : e.kind === "summary" ? <ShieldCheck size={15} /> : <AlertTriangle size={15} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-ink truncate">{e.subject}</div>
                    <div className="text-muted truncate">
                      to {e.to_address} · {time(e.created_at)}
                    </div>
                  </div>
                  <DeliveryTag d={e.delivery} error={e.error} />
                </div>
                <details className="mt-2 group">
                  <summary className="cursor-pointer text-brand-600 font-medium list-none">Show email</summary>
                  <pre className="whitespace-pre-wrap font-sans text-navy-700 mt-2 rounded-xl bg-white p-3">{e.body}</pre>
                  {e.error && <p className="text-rose-700 mt-1">Delivery error: {e.error}</p>}
                </details>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title="Activity log" delay={440}>
        <ol className="relative ml-3 mt-2 space-y-3 border-l-2 border-lav-200">
          {[...(d.events || [])].reverse().map((ev: Any, n: number) => (
            <li key={ev.id} className="relative pl-5 text-sm animate-fade-up" style={{ animationDelay: `${Math.min(n, 12) * 30}ms` }}>
              <span className={`absolute -left-[7px] top-1.5 w-3 h-3 rounded-full ring-4 ring-white ${n === 0 ? "bg-brand-500" : "bg-navy-300"}`} />
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-[11px] text-muted tabular-nums">{time(ev.created_at)}</span>
                {ev.invite_id && <span className="font-mono text-[11px] font-semibold text-brand-600 bg-brand-50 px-1.5 rounded">{ev.invite_id}</span>}
              </div>
              <div className="text-navy-700 mt-0.5">{ev.message}</div>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
