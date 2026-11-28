"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Bot, Search } from "lucide-react";
import { Card, DeliveryTag, KIND_LABEL, Kpi, inr, time } from "@/components/ui";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

export default function InboxPage() {
  const [emails, setEmails] = useState<Any[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [dir, setDir] = useState("all");
  const [kind, setKind] = useState("all");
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

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (emails || []).filter(
      (e) =>
        (dir === "all" || e.direction === dir) &&
        (kind === "all" || e.kind === kind) &&
        (!needle || `${e.subject} ${e.body} ${e.to_address} ${e.from_address} ${e.invite_id}`.toLowerCase().includes(needle)),
    );
  }, [emails, q, dir, kind]);

  const all = emails || [];
  const kinds = [...new Set(all.map((e) => e.kind))].sort();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Inbox</h1>
        <p className="text-sm text-gray-600 mt-1">Every email the assistant sent or received, across all campaigns. Subjects start with the invite ID so each thread is easy to find.</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Kpi label="Total emails" value={all.length} />
        <Kpi label="Sent to creators" value={all.filter((e) => e.direction === "outbound" && !["escalation", "summary", "validation_error"].includes(e.kind)).length} />
        <Kpi label="Creator replies" value={all.filter((e) => e.direction === "inbound").length} tone="text-sky-700" />
        <Kpi label="To manager" value={all.filter((e) => ["escalation", "summary", "validation_error"].includes(e.kind)).length} tone="text-amber-700" />
        <Kpi label="Delivered via Resend" value={all.filter((e) => e.delivery === "sent").length} tone="text-emerald-700" hint={`${all.filter((e) => e.delivery === "failed").length} failed`} />
      </div>

      <Card
        title={`Emails (${list.length})`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-2 top-2 text-gray-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search subject, body, invite…" className="pl-7 pr-2 py-1 text-sm rounded-md border border-gray-300 w-56" />
            </div>
            <select value={dir} onChange={(e) => setDir(e.target.value)} className="text-sm border border-gray-300 rounded-md px-2 py-1">
              <option value="all">In + out</option>
              <option value="outbound">Sent</option>
              <option value="inbound">Received</option>
            </select>
            <select value={kind} onChange={(e) => setKind(e.target.value)} className="text-sm border border-gray-300 rounded-md px-2 py-1">
              <option value="all">All types</option>
              {kinds.map((k) => (
                <option key={k} value={k}>
                  {KIND_LABEL[k] || k}
                </option>
              ))}
            </select>
          </div>
        }
      >
        {err && <p className="text-sm text-rose-700">Could not load emails: {err}</p>}
        {!emails && !err && <p className="text-sm text-gray-500">Loading…</p>}
        {emails && !list.length && <p className="text-sm text-gray-500">No emails match.</p>}
        <ul className="divide-y divide-gray-100 -mx-4">
          {list.map((e) => (
            <li key={e.id} className="px-4 py-2.5">
              <button className="w-full text-left" onClick={() => setOpen(open === e.id ? null : e.id)}>
                <div className="flex items-center gap-3">
                  {e.direction === "inbound" ? <ArrowDownLeft size={16} className="text-sky-600 shrink-0" /> : <ArrowUpRight size={16} className="text-leaf-600 shrink-0" />}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm text-gray-900 truncate">{e.subject}</span>
                      <span className="text-[10px] bg-gray-100 text-gray-600 rounded px-1.5 py-0.5 shrink-0">{KIND_LABEL[e.kind] || e.kind}</span>
                    </div>
                    <div className="text-xs text-gray-500 truncate">
                      {e.direction === "inbound" ? `from ${e.from_address}` : `to ${e.to_address}`} · {e.body.replace(/\s+/g, " ").slice(0, 110)}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-[11px] text-gray-400">{time(e.created_at)}</div>
                    <DeliveryTag d={e.delivery} error={e.error} />
                  </div>
                </div>
              </button>
              {open === e.id && (
                <div className="mt-2 ml-7 rounded-lg bg-gray-50 p-3 text-sm">
                  <div className="text-xs text-gray-500 mb-2">
                    From {e.from_address} → {e.to_address}
                    {e.campaign_id && (
                      <>
                        {" · "}
                        <Link className="text-leaf-700 underline" href={`/campaigns/${e.campaign_id}`}>
                          open campaign
                        </Link>
                      </>
                    )}
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-gray-800">{e.body || "(empty)"}</pre>
                  {e.error && <p className="text-xs text-rose-700 mt-2">Delivery error: {e.error}</p>}
                  {e.ai && (
                    <div className="mt-2 text-xs text-violet-900 bg-violet-50 rounded p-2">
                      <Bot size={12} className="inline mr-1" />
                      AI: <b>{e.ai.intent}</b>
                      {e.ai.fee ? ` · fee ${inr(e.ai.fee)}` : ""}
                      {e.ai.special_requests?.length ? ` · asks for ${e.ai.special_requests.join(", ")}` : ""} — {e.ai.reasoning}
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
