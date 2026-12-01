"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, ArrowUpRight, Bot, ChevronLeft, ChevronRight, Flag, Inbox as InboxIcon, MailOpen, Search, Send, ShieldCheck } from "lucide-react";
import { Avatar, DeliveryTag, Empty, IntentPill, KIND_LABEL, PageHeader, ago, inr, time } from "@/components/ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const MANAGER_KINDS = ["escalation", "summary", "validation_error"];

const FOLDERS = [
  { key: "all", label: "All mail", icon: InboxIcon, test: () => true },
  { key: "creators", label: "Sent to creators", icon: Send, test: (e: Any) => e.direction === "outbound" && !MANAGER_KINDS.includes(e.kind) },
  { key: "replies", label: "Creator replies", icon: MailOpen, test: (e: Any) => e.direction === "inbound" },
  { key: "manager", label: "To manager", icon: Flag, test: (e: Any) => MANAGER_KINDS.includes(e.kind) },
  { key: "failed", label: "Failed", icon: AlertTriangle, test: (e: Any) => e.delivery === "failed" },
] as const;

const LABELS = [
  { kind: "escalation", label: "Escalations", dot: "bg-amber-400" },
  { kind: "summary", label: "Summaries", dot: "bg-brand-500" },
  { kind: "confirmation", label: "Confirmations", dot: "bg-navy-600" },
  { kind: "counter", label: "Final offers", dot: "bg-navy-300" },
];

const KIND_TONE: Record<string, string> = {
  escalation: "bg-amber-100 text-amber-800",
  summary: "bg-brand-100 text-brand-700",
  validation_error: "bg-rose-100 text-rose-700",
  creator_reply: "bg-navy-100 text-navy-700",
  confirmation: "bg-brand-50 text-brand-700",
};

function who(e: Any) {
  const addr = e.direction === "inbound" ? e.from_address : e.to_address;
  return addr || "unknown";
}

export default function InboxPage() {
  const [emails, setEmails] = useState<Any[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [folder, setFolder] = useState<string>("all");
  const [kind, setKind] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    const load = () =>
      fetch("/api/emails?limit=500", { cache: "no-store" })
        .then((r) => r.json())
        .then((j) => {
          if (!j.ok) throw new Error(j.error);
          setEmails(j.emails);
          setErr(null);
        })
        .catch((e) => setErr(e.message));
    load();
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, []);

  const all = useMemo(() => emails || [], [emails]);
  const list = useMemo(() => {
    const f = FOLDERS.find((x) => x.key === folder)!;
    const needle = q.trim().toLowerCase();
    return all.filter(
      (e) =>
        f.test(e) &&
        (!kind || e.kind === kind) &&
        (!needle || `${e.subject} ${e.body} ${e.to_address} ${e.from_address} ${e.invite_id}`.toLowerCase().includes(needle)),
    );
  }, [all, folder, kind, q]);

  const idx = list.findIndex((e) => e.id === open);
  const current = idx >= 0 ? list[idx] : list[0] || null;
  const currentIdx = current ? list.indexOf(current) : -1;

  return (
    <div className="space-y-5">
      <PageHeader
        crumbs={[{ label: "Dashboard", href: "/" }, { label: "Inbox" }]}
        title="Inbox"
        subtitle="Every email the agent sent or received. Creator subjects start with the invite ID, so each thread is easy to find."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Folders */}
        <aside className="min-w-0 lg:col-span-3 xl:col-span-3 2xl:col-span-2 space-y-5">
          <div className="bg-white rounded-3xl p-3 animate-fade-up shadow-[0_1px_2px_rgba(23,29,57,0.04)]">
            <nav className="space-y-1">
              {FOLDERS.map((f) => {
                const n = all.filter(f.test).length;
                const active = folder === f.key;
                const Icon = f.icon;
                return (
                  <button
                    key={f.key}
                    onClick={() => {
                      setFolder(f.key);
                      setOpen(null);
                    }}
                    className={`w-full flex items-center gap-3 rounded-2xl px-3.5 py-3 text-sm transition-all ${
                      active ? "bg-brand-500 text-white shadow-lg shadow-brand-500/30" : "text-navy-700 hover:bg-lav-50"
                    }`}
                  >
                    <Icon size={18} />
                    <span className="flex-1 text-left font-medium whitespace-nowrap">{f.label}</span>
                    <span className={`text-xs tabular-nums ${active ? "text-white/80" : "text-muted"}`}>{n}</span>
                  </button>
                );
              })}
            </nav>
          </div>
          <div className="bg-white rounded-3xl p-4 animate-fade-up shadow-[0_1px_2px_rgba(23,29,57,0.04)]" style={{ animationDelay: "80ms" }}>
            <div className="text-sm font-semibold text-ink mb-2 px-1">Labels</div>
            <ul className="space-y-1">
              {LABELS.map((l) => (
                <li key={l.kind}>
                  <button
                    onClick={() => setKind(kind === l.kind ? null : l.kind)}
                    className={`w-full flex items-center gap-3 rounded-xl px-2 py-2 text-sm transition-colors ${kind === l.kind ? "bg-lav-100 text-navy-700 font-semibold" : "text-navy-600 hover:bg-lav-50"}`}
                  >
                    <span className={`shrink-0 w-5 h-3 rounded ${l.dot}`} />
                    <span className="flex-1 text-left">{l.label}</span>
                    <span className="text-xs text-muted tabular-nums">{all.filter((e) => e.kind === l.kind).length}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* Message list */}
        <section className="min-w-0 lg:col-span-9 xl:col-span-4 bg-white rounded-3xl p-3 animate-fade-up shadow-[0_1px_2px_rgba(23,29,57,0.04)]" style={{ animationDelay: "60ms" }}>
          <div className="relative p-1">
            <Search size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search messages, addresses, invite IDs"
              className="w-full pl-10 pr-3 py-3 rounded-full bg-lav-50 ring-1 ring-lav-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
            />
          </div>
          {err && <p className="text-sm text-rose-700 p-3">Could not load emails: {err}</p>}
          {!emails && !err && (
            <div className="space-y-2 p-1 mt-2">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="skeleton h-20" />
              ))}
            </div>
          )}
          {emails && !list.length && <Empty icon={<InboxIcon size={26} />} title="No emails here">Emails appear as soon as a roster is uploaded.</Empty>}
          <ul className="mt-2 space-y-1 lg:max-h-[calc(100vh-220px)] overflow-y-auto scroll-thin pr-1">
            {list.slice(0, 300).map((e, n) => {
              const selected = current?.id === e.id;
              return (
                <li key={e.id} className="animate-fade-up" style={{ animationDelay: `${Math.min(n, 15) * 25}ms` }}>
                  <button
                    onClick={() => setOpen(e.id)}
                    className={`w-full text-left rounded-2xl px-3 py-3 flex gap-3 transition-all ${selected ? "bg-lav-100 ring-1 ring-lav-200" : "hover:bg-lav-50"}`}
                  >
                    <Avatar name={who(e)} size={40} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[13px] font-semibold text-ink truncate">{who(e).split("@")[0]}</span>
                        <span className={`shrink-0 text-[10px] font-semibold rounded-full px-2 py-0.5 ${KIND_TONE[e.kind] || "bg-lav-200 text-navy-600"}`}>
                          {KIND_LABEL[e.kind] || e.kind}
                        </span>
                        <span className="ml-auto shrink-0 text-[11px] text-muted">{ago(e.created_at)}</span>
                      </div>
                      <div className="text-sm font-medium text-navy-700 truncate mt-0.5">{e.subject}</div>
                      <div className="text-xs text-muted truncate">{(e.body || "").replace(/\s+/g, " ").slice(0, 120)}</div>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Reading pane */}
        <section className="min-w-0 lg:col-span-12 xl:col-span-5 2xl:col-span-6 bg-white rounded-3xl animate-fade-up shadow-[0_1px_2px_rgba(23,29,57,0.04)] xl:sticky xl:top-4" style={{ animationDelay: "120ms" }}>
          {!current ? (
            <Empty icon={<MailOpen size={26} />} title="Nothing selected">
              Pick a message to read it here.
            </Empty>
          ) : (
            <div key={current.id} className="animate-scale-in">
              <div className="flex items-center gap-2 px-5 py-4 border-b border-lav-100">
                <span className={`text-[11px] font-semibold rounded-full px-2.5 py-1 ${KIND_TONE[current.kind] || "bg-lav-200 text-navy-600"}`}>{KIND_LABEL[current.kind] || current.kind}</span>
                <DeliveryTag d={current.delivery} error={current.error} />
                <span className="ml-auto flex items-center gap-1 text-xs text-muted">
                  <button
                    disabled={currentIdx <= 0}
                    onClick={() => setOpen(list[currentIdx - 1]?.id)}
                    className="w-8 h-8 rounded-full hover:bg-lav-100 grid place-items-center disabled:opacity-30"
                    aria-label="Previous"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <span className="tabular-nums">
                    {currentIdx + 1} of {list.length}
                  </span>
                  <button
                    disabled={currentIdx >= list.length - 1}
                    onClick={() => setOpen(list[currentIdx + 1]?.id)}
                    className="w-8 h-8 rounded-full hover:bg-lav-100 grid place-items-center disabled:opacity-30"
                    aria-label="Next"
                  >
                    <ChevronRight size={16} />
                  </button>
                </span>
              </div>
              <div className="p-6">
                <h2 className="text-xl font-semibold text-navy-700 tracking-tight">{current.subject}</h2>
                <div className="flex items-center gap-3 mt-4">
                  <Avatar name={current.from_address || "?"} size={44} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-brand-600 truncate">{current.from_address}</div>
                    <div className="text-xs text-muted truncate">to {current.to_address}</div>
                  </div>
                  <div className="text-right text-xs text-muted shrink-0">{time(current.created_at)}</div>
                </div>
                <pre className="mt-6 whitespace-pre-wrap font-sans text-[14px] leading-relaxed text-navy-800">{current.body || "(empty)"}</pre>
                {current.error && <p className={`text-xs mt-3 rounded-xl px-3 py-2 ${current.delivery === "failed" ? "text-rose-700 bg-rose-50" : "text-navy-600 bg-lav-100"}`}>Delivery note: {current.error}</p>}
                {current.ai && (
                  <div className="mt-5 rounded-2xl bg-gradient-to-br from-brand-50 to-lav-50 p-4 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-brand-700">
                        <Bot size={14} /> {current.ai.source === "rules" ? "Rule-based reading" : "AI reading"}
                      </span>
                      <IntentPill intent={current.ai.intent} />
                      {current.ai.fee ? <span className="rounded-full bg-white px-2 py-0.5 font-semibold text-navy-700">{inr(current.ai.fee)}</span> : null}
                      {(current.ai.special_requests || []).map((r: string) => (
                        <span key={r} className="rounded-full bg-amber-100 text-amber-800 px-2 py-0.5 font-semibold">
                          {r.replace("_", " ")}
                        </span>
                      ))}
                      <span className="ml-auto text-muted">{Math.round((current.ai.confidence || 0) * 100)}% sure</span>
                    </div>
                    {current.ai.reasoning && <p className="text-navy-600 italic mt-2">{current.ai.reasoning}</p>}
                  </div>
                )}
                <div className="mt-6 pt-4 border-t border-lav-100 flex flex-wrap items-center gap-3">
                  {current.campaign_id && (
                    <Link
                      href={`/campaigns/${current.campaign_id}`}
                      className="inline-flex items-center gap-1.5 rounded-full bg-navy-600 hover:bg-navy-700 text-white text-xs font-semibold px-4 py-2 transition-colors"
                    >
                      Open campaign <ArrowUpRight size={13} />
                    </Link>
                  )}
                  {current.direction === "outbound" && (
                    <a
                      href={`/api/emails/${current.id}/html`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold px-4 py-2 shadow-md shadow-brand-500/30 transition-colors"
                    >
                      View designed email <ArrowUpRight size={13} />
                    </a>
                  )}
                  {current.invite_id && <span className="font-mono text-xs text-brand-600 bg-brand-50 rounded-full px-2.5 py-1">{current.invite_id}</span>}
                  {current.kind === "summary" && (
                    <span className="inline-flex items-center gap-1 text-xs text-muted">
                      <ShieldCheck size={13} className="text-brand-500" /> Sent once, when every invitation was closed
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
