"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Bot,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  IndianRupee,
  Loader2,
  MailCheck,
  PlayCircle,
  Search,
  Send,
  Sparkles,
  UploadCloud,
  Users,
  X,
} from "lucide-react";
import { Badge, Bar, Card, CountUp, Donut, Empty, Kpi, PageHeader, STATUS_DOT, STATUS_HEX, Tabs, ago, inr } from "@/components/ui";

interface Issue {
  code: string;
  message: string;
}
interface CampaignRow {
  id: string;
  created_at: string;
  file_name: string | null;
  status: string;
  simulated: boolean;
  manager_emails: string[];
  validation_errors: Issue[];
  totals: {
    invitations: number;
    confirmed: number;
    declined: number;
    escalated: number;
    no_response: number;
    in_progress: number;
    confirmed_spend: number;
    standard_budget: number;
    max_budget: number;
  };
}
type Filter = "all" | "active" | "complete" | "rejected";

const FILES = [
  { kind: "blank", title: "Blank template", desc: "The two sheets with headers", tone: "from-lav-200 to-lav-100", tag: "Template" },
  { kind: "sample", title: "Sample roster", desc: "7 creators, 7 invitations", tone: "from-navy-100 to-lav-100", tag: "Sample" },
  { kind: "scenario", title: "Demo scenario", desc: "Includes scripted replies", tone: "from-brand-100 to-lav-100", tag: "Demo" },
  { kind: "broken", title: "Broken roster", desc: "Shows the error handling", tone: "from-amber-100 to-lav-100", tag: "Errors" },
];

export default function Dashboard() {
  const router = useRouter();
  const [campaigns, setCampaigns] = useState<CampaignRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; errors?: Issue[]; warnings?: Issue[]; error?: string; campaign_id?: string; manager_notified?: boolean } | null>(null);
  const [manager, setManager] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/campaigns", { cache: "no-store" });
      const j = await r.json();
      if (!j.ok) throw new Error(j.error);
      setCampaigns(j.campaigns);
      setLoadError(null);
    } catch (e) {
      setLoadError((e as Error).message || "Could not load campaigns");
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(() => {
      try {
        setManager(localStorage.getItem("glowleaf.manager") || "");
      } catch {}
      load();
    }, 0);
    const t = setInterval(() => {
      fetch("/api/tick").catch(() => {});
      load();
    }, 15000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  const sampleHref = (kind: string) => `/api/template?kind=${kind}${manager ? `&manager=${encodeURIComponent(manager)}` : ""}`;

  async function upload(f: File | null = file, label = "upload") {
    if (!f) return;
    setBusy(label);
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("file", f);
      const r = await fetch("/api/upload", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({ ok: false, error: `Server returned ${r.status}` }));
      setResult(j);
      if (j.ok && j.campaign_id) router.push(`/campaigns/${j.campaign_id}`);
      load();
    } catch (e) {
      setResult({ ok: false, error: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function runDemo(kind: "scenario" | "sample") {
    setBusy(kind);
    setResult(null);
    try {
      const r = await fetch(sampleHref(kind));
      if (!r.ok) throw new Error(`Could not build the ${kind} file (${r.status})`);
      const blob = await r.blob();
      await upload(new File([blob], kind === "scenario" ? "Demo_scenario.xlsx" : "Sample_roster.xlsx", { type: blob.type }), kind);
    } catch (e) {
      setResult({ ok: false, error: (e as Error).message });
      setBusy(null);
    }
  }

  const all = useMemo(() => campaigns || [], [campaigns]);
  const live = all.filter((c) => c.status !== "rejected");
  const sum = (k: keyof CampaignRow["totals"]) => live.reduce((s, c) => s + (c.totals[k] || 0), 0);
  const invitations = sum("invitations");
  const confirmed = sum("confirmed");
  const spend = sum("confirmed_spend");
  const avg = confirmed ? Math.round(spend / confirmed) : 0;
  const stdBudget = sum("standard_budget");
  const maxBudget = sum("max_budget");

  const outcomes = [
    { key: "confirmed", label: "Confirmed", value: confirmed },
    { key: "awaiting_reply", label: "In progress", value: sum("in_progress") },
    { key: "escalated", label: "Escalated", value: sum("escalated") },
    { key: "declined", label: "Declined", value: sum("declined") },
    { key: "no_response", label: "No response", value: sum("no_response") },
  ];
  const recent = [...live].slice(0, 8).reverse();
  const peak = Math.max(1, ...recent.map((c) => c.totals.invitations));

  const rows = all.filter(
    (c) => (filter === "all" || c.status === filter) && (!q.trim() || `${c.file_name} ${c.manager_emails.join(" ")}`.toLowerCase().includes(q.trim().toLowerCase())),
  );

  return (
    <div className="space-y-5">
      <PageHeader title="Dashboard" subtitle="Hello, welcome back! Every creator ends up confirmed or accounted for." />

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Kpi label="Campaigns" value={<CountUp value={live.length} />} hint={`${all.length - live.length} rejected uploads`} icon={<FileSpreadsheet size={20} />} delay={40} />
        <Kpi label="Invitations sent" value={<CountUp value={invitations} />} hint={`${sum("in_progress")} awaiting a reply`} icon={<Send size={19} />} color="navy" delay={100} />
        <Kpi label="Deals confirmed" value={<CountUp value={confirmed} />} hint={invitations ? `${Math.round((confirmed / invitations) * 100)}% of invitations` : "No invitations yet"} icon={<CheckCircle2 size={20} />} delay={160} />
        <Kpi label="Confirmed spend" value={<CountUp value={spend} format={(n) => inr(Math.round(n))} />} hint={confirmed ? `avg ${inr(avg)} per creator` : "Within every approved max"} icon={<IndianRupee size={19} />} color="navy" delay={220} />
      </div>

      {/* Launch + upload */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 [&>*]:min-w-0">
        <section className="xl:col-span-8 rounded-3xl overflow-hidden bg-white grid md:grid-cols-5 shadow-[0_12px_32px_-18px_rgba(23,29,57,0.25)] ring-1 ring-brand-200 animate-fade-up" style={{ animationDelay: "120ms" }}>
          <div className="relative md:col-span-2 min-h-56 bg-gradient-to-br from-navy-800 via-navy-600 to-brand-500 overflow-hidden">
            <div className="absolute -left-10 -top-10 w-52 h-52 rounded-full bg-brand-400/40 blur-3xl animate-float" />
            <div className="absolute right-0 bottom-0 w-40 h-40 rounded-full bg-navy-300/30 blur-2xl animate-float" style={{ animationDelay: "-3s" }} />
            <div className="absolute inset-0 opacity-30" style={{ backgroundImage: "radial-gradient(rgba(255,255,255,.35) 1px, transparent 1px)", backgroundSize: "18px 18px" }} />
            <span className="absolute left-4 top-4 rounded-full bg-white text-navy-700 text-[11px] font-semibold px-3 py-1">Outreach agent</span>
            <div className="absolute inset-0 grid place-items-center">
              <div className="relative">
                <div className="w-24 h-24 rounded-[28px] bg-white/15 backdrop-blur-md ring-1 ring-white/30 grid place-items-center animate-float">
                  <MailCheck size={40} className="text-white" />
                </div>
                <span className="absolute -right-8 -top-5 w-11 h-11 rounded-2xl bg-brand-400 grid place-items-center shadow-lg animate-float" style={{ animationDelay: "-1.5s" }}>
                  <Bot size={20} className="text-white" />
                </span>
                <span className="absolute -left-9 bottom-0 w-10 h-10 rounded-2xl bg-white grid place-items-center shadow-lg animate-float" style={{ animationDelay: "-4s" }}>
                  <IndianRupee size={18} className="text-navy-600" />
                </span>
              </div>
            </div>
          </div>
          <div className="md:col-span-3 p-6 bg-gradient-to-br from-lav-50 to-white flex flex-col">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-brand-600 uppercase tracking-[0.14em]">
              <Sparkles size={13} /> Locking creator collaborations
            </div>
            <h2 className="text-2xl font-semibold text-navy-700 tracking-tight mt-2">Run a full negotiation in one click</h2>
            <p className="text-sm text-muted mt-2">
              Seven creators reply with scripted messages: accept, counter above the max, exclusivity, unclear, decline, opt-out and silence. Or start a live campaign and answer as each creator.
            </p>
            <label className="mt-4 text-xs font-medium text-navy-600">
              Manager email for the escalation and summary emails
              <input
                value={manager}
                onChange={(e) => {
                  setManager(e.target.value);
                  try {
                    localStorage.setItem("glowleaf.manager", e.target.value);
                  } catch {}
                }}
                placeholder="manager@yourcompany.com"
                className="mt-1.5 w-full rounded-xl bg-white ring-1 ring-lav-200 px-3.5 py-2.5 text-sm text-ink placeholder:text-lav-300 focus:outline-none focus:ring-2 focus:ring-brand-300 transition"
              />
            </label>
            <div className="mt-auto pt-5 flex flex-wrap gap-2.5">
              <button
                onClick={() => runDemo("scenario")}
                disabled={!!busy}
                className="inline-flex items-center gap-2 rounded-full bg-brand-500 hover:bg-brand-600 text-white text-sm font-semibold px-5 py-2.5 shadow-lg shadow-brand-500/30 transition-all hover:-translate-y-0.5 disabled:opacity-60 disabled:hover:translate-y-0"
              >
                {busy === "scenario" ? <Loader2 size={16} className="animate-spin" /> : <PlayCircle size={16} />}
                {busy === "scenario" ? "Running the negotiation…" : "Run the full demo"}
              </button>
              <button
                onClick={() => runDemo("sample")}
                disabled={!!busy}
                className="inline-flex items-center gap-2 rounded-full bg-white ring-1 ring-navy-200 hover:ring-navy-400 text-navy-700 text-sm font-semibold px-5 py-2.5 transition-all hover:-translate-y-0.5 disabled:opacity-60"
              >
                {busy === "sample" ? <Loader2 size={16} className="animate-spin" /> : <Users size={16} />}
                {busy === "sample" ? "Sending invites…" : "Start a live campaign"}
              </button>
            </div>
          </div>
        </section>

        <Card title="Upload roster" className="xl:col-span-4" delay={180}>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              const f = e.dataTransfer.files?.[0];
              if (f) setFile(f);
            }}
            onClick={() => input.current?.click()}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition-all duration-300 ${
              drag ? "border-brand-400 bg-brand-50 scale-[1.02]" : "border-lav-300 hover:border-brand-300 hover:bg-lav-50"
            }`}
          >
            <span className={`mx-auto w-14 h-14 rounded-2xl grid place-items-center transition-all ${file ? "bg-brand-500 text-white" : "bg-brand-50 text-brand-500"} ${drag ? "animate-bounce" : ""}`}>
              {file ? <FileSpreadsheet size={24} /> : <UploadCloud size={24} />}
            </span>
            <div className="mt-3 text-sm font-semibold text-ink truncate">{file ? file.name : "Drop the roster .xlsx here"}</div>
            <div className="text-xs text-muted mt-1">{file ? `${(file.size / 1024).toFixed(1)} KB · ready to send` : "or click to choose a file"}</div>
            <input
              ref={input}
              type="file"
              accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </div>
          <div className="flex items-center gap-2 mt-4">
            <button
              disabled={!file || !!busy}
              onClick={() => upload()}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-navy-600 hover:bg-navy-700 disabled:opacity-40 text-white text-sm font-semibold px-4 py-2.5 transition-colors"
            >
              {busy === "upload" ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
              {busy === "upload" ? "Checking and sending invites…" : "Upload and start outreach"}
            </button>
            {file && !busy && (
              <button title="Clear" className="w-10 h-10 rounded-full bg-lav-100 hover:bg-lav-200 text-navy-600 grid place-items-center" onClick={() => setFile(null)}>
                <X size={16} />
              </button>
            )}
          </div>
          <p className="text-[11px] text-muted mt-3 leading-relaxed">
            Sheets: <b className="text-navy-600">Creators</b> (creator_id, name, email, niche, standard_fee, max_fee) and <b className="text-navy-600">Invitations</b> (invite_id, creator_id, campaign, deliverables, post_deadline, manager_email).
          </p>
          {result && !result.ok && (
            <div className="mt-4 rounded-2xl bg-rose-50 p-4 text-sm animate-scale-in">
              <div className="flex items-center gap-2 font-semibold text-rose-800">
                <AlertTriangle size={16} /> Upload rejected. Nothing was sent.
              </div>
              {result.error && <p className="mt-2 text-rose-800">{result.error}</p>}
              {!!result.errors?.length && (
                <ol className="mt-2 list-decimal list-inside space-y-1 text-rose-900 text-xs max-h-40 overflow-y-auto scroll-thin">
                  {result.errors.map((e, i) => (
                    <li key={i}>{e.message}</li>
                  ))}
                </ol>
              )}
              {result.errors && (
                <p className="mt-2 text-xs text-rose-700">
                  {result.manager_notified ? "The manager has been emailed this list." : "No reachable manager email in the file, so the problems are shown here only."}
                  {result.campaign_id && (
                    <>
                      {" "}
                      <Link className="underline" href={`/campaigns/${result.campaign_id}`}>
                        View upload record
                      </Link>
                    </>
                  )}
                </p>
              )}
            </div>
          )}
        </Card>
      </div>

      {/* Analytics */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 [&>*]:min-w-0">
        <Card title="Outcomes" className="xl:col-span-4" delay={220} action={<span className="text-xs text-muted">All campaigns</span>}>
          <div className="flex flex-col items-center">
            <Donut segments={outcomes.map((o) => ({ ...o, color: STATUS_HEX[o.key] }))} size={196} thickness={24}>
              <div>
                <div className="text-xs text-muted">Invitations</div>
                <div className="text-3xl font-semibold text-navy-700 tabular-nums">
                  <CountUp value={invitations} />
                </div>
              </div>
            </Donut>
            <ul className="w-full mt-5 space-y-2.5">
              {outcomes.map((o, i) => (
                <li key={o.key} className="flex items-center gap-3 animate-fade-up" style={{ animationDelay: `${300 + i * 60}ms` }}>
                  <span className={`w-1.5 h-8 rounded-full ${STATUS_DOT[o.key]}`} />
                  <div className="flex-1">
                    <div className="text-xs text-muted">{o.label}</div>
                    <div className="text-base font-semibold text-ink tabular-nums">{o.value}</div>
                  </div>
                  <span className="rounded-xl bg-lav-100 text-navy-700 text-xs font-semibold px-2.5 py-1.5 tabular-nums">
                    {invitations ? Math.round((o.value / invitations) * 100) : 0}%
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </Card>

        <Card
          title="Recent campaigns"
          className="xl:col-span-5"
          delay={260}
          action={
            <span className="flex items-center gap-3 text-xs text-muted">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-lav-200" /> Invited
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-brand-500" /> Confirmed
              </span>
            </span>
          }
        >
          <div className="text-xs text-muted">Confirmed spend</div>
          <div className="text-3xl font-semibold text-navy-700 tabular-nums">
            <CountUp value={spend} format={(n) => inr(Math.round(n))} />
          </div>
          {recent.length ? (
            <div className="mt-6 h-52 flex items-end gap-3 sm:gap-4 border-b border-lav-100">
              {recent.map((c, i) => {
                const t = c.totals;
                return (
                  <Link key={c.id} href={`/campaigns/${c.id}`} className="group relative flex-1 h-full flex flex-col justify-end items-center">
                    <span className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-xl bg-white shadow-lg ring-1 ring-lav-200 px-3 py-2 text-[11px] text-ink opacity-0 group-hover:opacity-100 transition-opacity z-10">
                      <b className="block truncate max-w-40">{c.file_name}</b>
                      {t.confirmed}/{t.invitations} confirmed · {inr(t.confirmed_spend)}
                    </span>
                    <span className="absolute inset-x-0 bottom-0 top-0 rounded-xl bg-brand-50 opacity-0 group-hover:opacity-100 transition-opacity" />
                    <div className="relative w-full flex items-end justify-center gap-1 h-full">
                      <div className="w-1/3 max-w-4 rounded-full bg-lav-200 origin-bottom animate-grow-y" style={{ height: `${(t.invitations / peak) * 100}%`, animationDelay: `${300 + i * 70}ms` }} />
                      <div className="w-1/3 max-w-4 rounded-full bg-brand-500 origin-bottom animate-grow-y" style={{ height: `${(t.confirmed / peak) * 100}%`, animationDelay: `${360 + i * 70}ms` }} />
                    </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="mt-6 h-52 rounded-2xl bg-lav-50 grid place-items-center text-sm text-muted">Charts appear after the first campaign.</div>
          )}
          {!!recent.length && (
            <div className="flex gap-3 sm:gap-4 mt-2">
              {recent.map((c) => (
                <span key={c.id} className="flex-1 text-center text-[10px] text-muted truncate">
                  {ago(c.created_at)}
                </span>
              ))}
            </div>
          )}
        </Card>

        <Card title="Budget" className="xl:col-span-3" delay={300}>
          <p className="text-xs text-muted">Confirmed fees against the approved budget. The agent never agrees above a creator&apos;s max.</p>
          <div className="mt-5 space-y-5">
            {[
              { label: "Confirmed spend", value: spend, cls: "bg-brand-500" },
              { label: "Standard fees (all invites)", value: stdBudget, cls: "bg-navy-600" },
              { label: "Approved max (all invites)", value: maxBudget, cls: "bg-lav-300" },
            ].map((b, i) => (
              <div key={b.label}>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-navy-600">{b.label}</span>
                  <span className="font-semibold text-ink tabular-nums">{inr(b.value)}</span>
                </div>
                <Bar pct={maxBudget ? (b.value / maxBudget) * 100 : 0} className={b.cls} height="h-3" delay={350 + i * 120} />
              </div>
            ))}
          </div>
          <div className="mt-6 rounded-2xl bg-gradient-to-br from-brand-50 to-lav-100 p-4">
            <div className="text-xs text-muted">Headroom kept under max</div>
            <div className="text-xl font-semibold text-brand-700 tabular-nums">{inr(Math.max(0, maxBudget - spend))}</div>
          </div>
        </Card>
      </div>

      {/* Test files */}
      <div className="animate-fade-up" style={{ animationDelay: "320ms" }}>
        <div className="flex items-center justify-between mb-3 px-1">
          <h2 className="text-[17px] font-semibold text-ink">Templates and test files</h2>
          <span className="text-xs text-muted">{manager ? `Manager set to ${manager}` : "Add a manager email above to put it in these files"}</span>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {FILES.map((f, i) => (
            <a
              key={f.kind}
              href={sampleHref(f.kind)}
              style={{ animationDelay: `${360 + i * 60}ms` }}
              className="group rounded-3xl bg-white overflow-hidden shadow-[0_1px_2px_rgba(23,29,57,0.04)] hover:shadow-[0_18px_36px_-18px_rgba(23,29,57,0.3)] hover:-translate-y-1 transition-all duration-300 animate-fade-up"
            >
              <div className={`relative h-24 bg-gradient-to-br ${f.tone} grid place-items-center overflow-hidden`}>
                <span className="absolute left-3 top-3 rounded-full bg-white text-navy-700 text-[10px] font-semibold px-2.5 py-0.5">{f.tag}</span>
                <FileSpreadsheet size={34} className="text-navy-600/70 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6" />
              </div>
              <div className="p-4 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-ink truncate">{f.title}</div>
                  <div className="text-xs text-muted truncate">{f.desc}</div>
                </div>
                <span className="shrink-0 w-8 h-8 rounded-full bg-brand-500 text-white grid place-items-center transition-transform group-hover:scale-110">
                  <Download size={14} />
                </span>
              </div>
            </a>
          ))}
        </div>
      </div>

      {/* Campaigns */}
      <Card delay={380} bodyClass="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs<Filter>
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: "All", count: all.length },
              { value: "active", label: "Active", count: all.filter((c) => c.status === "active").length },
              { value: "complete", label: "Complete", count: all.filter((c) => c.status === "complete").length },
              { value: "rejected", label: "Rejected", count: all.filter((c) => c.status === "rejected").length },
            ]}
          />
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search file or manager"
                className="pl-9 pr-3 py-2 w-56 rounded-full bg-lav-50 ring-1 ring-lav-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-300"
              />
            </div>
            <span className="hidden sm:flex items-center gap-1.5 text-xs text-muted">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Live · 15s
            </span>
          </div>
        </div>

        {loadError && <p className="text-sm text-rose-700 mt-4">Could not load campaigns: {loadError}</p>}
        {!campaigns && !loadError && (
          <div className="mt-5 space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="skeleton h-12" />
            ))}
          </div>
        )}
        {campaigns && !campaigns.length && (
          <Empty icon={<FileSpreadsheet size={26} />} title="No campaigns yet">
            Upload a roster, or run the full demo to watch a whole negotiation.
            <button onClick={() => runDemo("scenario")} disabled={!!busy} className="mt-4 mx-auto flex items-center gap-1.5 text-sm font-semibold text-brand-600 hover:text-brand-800">
              Run the full demo <ArrowRight size={14} />
            </button>
          </Empty>
        )}
        {campaigns && !!campaigns.length && !rows.length && <p className="text-sm text-muted py-10 text-center">Nothing matches this filter.</p>}
        {!!rows.length && (
          <div className="overflow-x-auto -mx-5 mt-4 scroll-thin">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted text-left">
                <tr className="border-b border-lav-100">
                  <th className="px-5 py-3 font-medium">File</th>
                  <th className="px-3 py-3 font-medium">Uploaded</th>
                  <th className="px-3 py-3 font-medium">Status</th>
                  <th className="px-3 py-3 font-medium">Progress</th>
                  <th className="px-3 py-3 font-medium text-right">Confirmed</th>
                  <th className="px-3 py-3 font-medium text-right">Declined</th>
                  <th className="px-3 py-3 font-medium text-right">Escalated</th>
                  <th className="px-3 py-3 font-medium text-right">No resp.</th>
                  <th className="px-3 py-3 font-medium text-right">Spend</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((c, i) => {
                  const t = c.totals;
                  const done = t.invitations - t.in_progress;
                  return (
                    <tr
                      key={c.id}
                      style={{ animationDelay: `${i * 35}ms` }}
                      className="group border-b border-lav-100/70 hover:bg-lav-50 cursor-pointer transition-colors animate-fade-up"
                      onClick={() => router.push(`/campaigns/${c.id}`)}
                    >
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          <span className={`w-9 h-9 rounded-xl grid place-items-center ${c.status === "rejected" ? "bg-rose-50 text-rose-500" : "bg-brand-50 text-brand-500"}`}>
                            {c.status === "rejected" ? <AlertTriangle size={16} /> : <FileSpreadsheet size={16} />}
                          </span>
                          <div className="min-w-0">
                            <Link href={`/campaigns/${c.id}`} className="font-semibold text-ink group-hover:text-brand-600 transition-colors" onClick={(e) => e.stopPropagation()}>
                              {c.file_name || "upload"}
                            </Link>
                            <div className="text-[11px] text-muted truncate max-w-56">
                              {c.simulated ? "Scripted replies · " : ""}
                              {c.manager_emails.join(", ") || "no manager email"}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap text-muted">{ago(c.created_at)}</td>
                      <td className="px-3 py-3.5">
                        <Badge value={c.status} label={c.status === "rejected" ? `Rejected · ${c.validation_errors.length} issue${c.validation_errors.length === 1 ? "" : "s"}` : undefined} />
                      </td>
                      <td className="px-3 py-3.5 min-w-36">
                        {c.status === "rejected" ? (
                          <span className="text-xs text-muted">Nothing sent</span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <div className="w-24">
                              <Bar pct={t.invitations ? (done / t.invitations) * 100 : 0} height="h-1.5" delay={200 + i * 40} />
                            </div>
                            <span className="text-xs text-muted tabular-nums">
                              {done}/{t.invitations}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3.5 text-right tabular-nums font-semibold text-brand-600">{t.confirmed}</td>
                      <td className="px-3 py-3.5 text-right tabular-nums text-slate-600">{t.declined}</td>
                      <td className="px-3 py-3.5 text-right tabular-nums text-amber-700">{t.escalated}</td>
                      <td className="px-3 py-3.5 text-right tabular-nums text-muted">{t.no_response}</td>
                      <td className="px-3 py-3.5 text-right tabular-nums font-semibold text-navy-700">{c.status === "rejected" ? "–" : inr(t.confirmed_spend)}</td>
                      <td className="px-5 py-3.5 text-right">
                        <span className="inline-grid place-items-center w-8 h-8 rounded-full bg-lav-100 text-navy-600 group-hover:bg-brand-500 group-hover:text-white transition-colors">
                          <ArrowUpRight size={14} />
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
