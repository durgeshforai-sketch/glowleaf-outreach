"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, ArrowRight, Bot, CheckCircle2, Download, FileSpreadsheet, Flag, IndianRupee, Loader2, Mail, PlayCircle, Sparkles, UploadCloud, Users } from "lucide-react";
import { Badge, Card, Kpi, ago, inr } from "@/components/ui";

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

export default function Dashboard() {
  const router = useRouter();
  const [campaigns, setCampaigns] = useState<CampaignRow[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; errors?: Issue[]; warnings?: Issue[]; error?: string; campaign_id?: string; manager_notified?: boolean } | null>(null);
  const [manager, setManager] = useState("");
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

  const sampleHref = (kind: string) => `/api/template?kind=${kind}${manager ? `&manager=${encodeURIComponent(manager)}` : ""}`;
  const live = (campaigns || []).filter((c) => c.status !== "rejected");
  const sum = (k: keyof CampaignRow["totals"]) => live.reduce((s, c) => s + (c.totals[k] || 0), 0);
  const confirmed = sum("confirmed");
  const spend = sum("confirmed_spend");
  const avg = confirmed ? Math.round(spend / confirmed) : 0;

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-leaf-800 via-leaf-700 to-leaf-600 text-white p-6 sm:p-8 shadow-lg fade-up">
        <div className="absolute -right-16 -top-16 w-72 h-72 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute right-24 -bottom-24 w-64 h-64 rounded-full bg-amber-200/10 blur-2xl" />
        <div className="relative grid lg:grid-cols-5 gap-6 items-center">
          <div className="lg:col-span-3">
            <div className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-leaf-100 bg-white/10 rounded-full px-2.5 py-1">
              <Sparkles size={12} /> Locking creator collaborations
            </div>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight mt-3">Every creator confirmed or accounted for.</h1>
            <p className="text-sm sm:text-base text-leaf-50/90 mt-3 max-w-2xl">
              Upload the campaign roster. The assistant emails every creator, reads their replies, agrees fees inside the approved budget,
              escalates anything outside the brief, and sends the manager one summary.
            </p>
            <div className="flex flex-wrap gap-2 mt-5">
              <button
                onClick={() => runDemo("scenario")}
                disabled={!!busy}
                className="inline-flex items-center gap-2 rounded-xl bg-white text-leaf-800 hover:bg-leaf-50 text-sm font-semibold px-4 py-2.5 shadow-sm disabled:opacity-60"
              >
                {busy === "scenario" ? <Loader2 size={16} className="animate-spin" /> : <PlayCircle size={16} />}
                {busy === "scenario" ? "Running the negotiation…" : "Run the full demo"}
              </button>
              <button
                onClick={() => runDemo("sample")}
                disabled={!!busy}
                className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/20 ring-1 ring-inset ring-white/30 text-sm font-medium px-4 py-2.5 disabled:opacity-60"
              >
                {busy === "sample" ? <Loader2 size={16} className="animate-spin" /> : <Users size={16} />}
                {busy === "sample" ? "Sending invites…" : "Start a live campaign"}
              </button>
            </div>
            <p className="text-[11px] text-leaf-100/80 mt-2">
              Full demo: 7 creators with scripted replies, finished in about 30 seconds. Live campaign: 7 invites go out and you reply as each creator.
              {manager ? ` Manager emails go to ${manager}.` : " Add a manager email below to receive the escalation and summary emails."}
            </p>
          </div>
          <ol className="lg:col-span-2 grid gap-2 text-sm">
            {[
              [UploadCloud, "Upload", "Roster checked. Broken files are rejected and nothing is sent."],
              [Mail, "Invite", "Every creator is offered the standard fee. Subjects start with [INV-xxx]."],
              [Bot, "AI reads, rules decide", "Gemini labels each reply. Code decides the fee and never passes the max."],
              [Flag, "Manager", "ESCALATION for exclusivity or ad rights, then one Creator outreach summary."],
            ].map(([Icon, t, d], i) => {
              const I = Icon as typeof Mail;
              return (
                <li key={i} className="flex gap-3 rounded-xl bg-white/10 ring-1 ring-inset ring-white/15 p-3">
                  <span className="w-7 h-7 shrink-0 rounded-lg bg-white/15 grid place-items-center">
                    <I size={15} />
                  </span>
                  <span>
                    <span className="font-medium">{t as string}</span>
                    <span className="block text-xs text-leaf-50/80">{d as string}</span>
                  </span>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      <div className="grid lg:grid-cols-3 gap-4">
        <Card title="Upload roster" className="lg:col-span-2">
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
            className={`cursor-pointer rounded-lg border-2 border-dashed p-8 text-center transition ${drag ? "border-leaf-500 bg-leaf-50" : "border-gray-300 hover:border-leaf-500 hover:bg-gray-50"}`}
          >
            <UploadCloud className="mx-auto text-leaf-600" size={32} />
            <div className="mt-2 text-sm font-medium text-gray-800">{file ? file.name : "Drop the roster .xlsx here, or click to choose"}</div>
            <div className="text-xs text-gray-500 mt-1">
              Sheets: Creators (creator_id, name, email, niche, standard_fee, max_fee) and Invitations (invite_id, creator_id, campaign, deliverables, post_deadline, manager_email)
            </div>
            <input
              ref={input}
              type="file"
              accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
          </div>
          <div className="flex items-center gap-3 mt-4">
            <button
              disabled={!file || !!busy}
              onClick={() => upload()}
              className="inline-flex items-center gap-2 rounded-lg bg-leaf-600 hover:bg-leaf-700 disabled:opacity-40 text-white text-sm font-medium px-4 py-2"
            >
              {busy === "upload" ? <Loader2 size={16} className="animate-spin" /> : <UploadCloud size={16} />}
              {busy === "upload" ? "Checking and sending invites…" : "Upload and start outreach"}
            </button>
            {file && !busy && (
              <button className="text-sm text-gray-500 hover:text-gray-800" onClick={() => setFile(null)}>
                Clear
              </button>
            )}
          </div>
          {result && !result.ok && (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm">
              <div className="flex items-center gap-2 font-semibold text-rose-800">
                <AlertTriangle size={16} /> Upload rejected. Nothing was sent to creators.
              </div>
              {result.error && <p className="mt-2 text-rose-800">{result.error}</p>}
              {!!result.errors?.length && (
                <ol className="mt-2 list-decimal list-inside space-y-1 text-rose-900">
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

        <Card title="Templates and test files">
          <label className="block text-xs text-gray-600 mb-1">Manager email to put in the sample files (optional)</label>
          <input
            value={manager}
            onChange={(e) => {
              setManager(e.target.value);
              try {
                localStorage.setItem("glowleaf.manager", e.target.value);
              } catch {}
            }}
            placeholder="manager@example.com"
            className="w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-leaf-200"
          />
          <ul className="mt-3 space-y-2 text-sm">
            {[
              ["blank", "Blank template", "Just the two sheets with headers"],
              ["sample", "Sample roster", "7 creators, 7 invitations"],
              ["scenario", "Demo scenario", "Includes a Replies sheet: runs a full negotiation in one upload"],
              ["broken", "Broken roster", "Unknown creator, missing emails: shows the error handling"],
            ].map(([k, t, d]) => (
              <li key={k}>
                <a href={sampleHref(k)} className="flex items-start gap-2 rounded-md p-2 hover:bg-gray-50">
                  <FileSpreadsheet size={16} className="text-leaf-600 mt-0.5 shrink-0" />
                  <span>
                    <span className="font-medium text-gray-800 inline-flex items-center gap-1">
                      {t} <Download size={12} />
                    </span>
                    <span className="block text-xs text-gray-500">{d}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <Kpi label="Campaigns" value={live.length} hint={`${(campaigns || []).length - live.length} rejected uploads`} icon={<FileSpreadsheet size={14} />} accent="bg-leaf-500" />
        <Kpi label="Invitations" value={sum("invitations")} hint={`${sum("in_progress")} still in progress`} icon={<Mail size={14} />} accent="bg-sky-400" />
        <Kpi label="Confirmed" value={confirmed} tone="text-emerald-700" icon={<CheckCircle2 size={14} />} accent="bg-emerald-500" />
        <Kpi label="Escalated to manager" value={sum("escalated")} tone="text-amber-700" icon={<Flag size={14} />} accent="bg-amber-400" />
        <Kpi label="Confirmed spend" value={inr(spend)} hint={`avg ${inr(avg)} per creator`} icon={<IndianRupee size={14} />} accent="bg-leaf-700" />
        <Kpi label="Declined / no response" value={`${sum("declined")} / ${sum("no_response")}`} accent="bg-rose-400" />
      </div>

      <Card title="Campaign uploads" action={<span className="text-xs text-gray-500">Auto-refreshes every 15s</span>}>
        {loadError && <p className="text-sm text-rose-700">Could not load campaigns: {loadError}</p>}
        {!campaigns && !loadError && <p className="text-sm text-gray-500">Loading…</p>}
        {campaigns && !campaigns.length && (
          <div className="text-center py-10">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-leaf-50 text-leaf-600 grid place-items-center">
              <FileSpreadsheet size={22} />
            </div>
            <p className="mt-3 font-medium text-gray-800">No campaigns yet</p>
            <p className="text-sm text-gray-500 mt-1">Upload a roster above, or press Run the full demo to watch a whole negotiation.</p>
            <button onClick={() => runDemo("scenario")} disabled={!!busy} className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-leaf-700 hover:text-leaf-900">
              Run the full demo <ArrowRight size={14} />
            </button>
          </div>
        )}
        {!!campaigns?.length && (
          <div className="overflow-x-auto -mx-4">
            <table className="w-full text-sm">
              <thead className="text-xs text-gray-500 text-left">
                <tr className="border-b border-gray-100">
                  <th className="px-4 py-2 font-medium">Uploaded</th>
                  <th className="px-4 py-2 font-medium">File</th>
                  <th className="px-4 py-2 font-medium">Status</th>
                  <th className="px-4 py-2 font-medium">Progress</th>
                  <th className="px-4 py-2 font-medium text-right">Confirmed</th>
                  <th className="px-4 py-2 font-medium text-right">Declined</th>
                  <th className="px-4 py-2 font-medium text-right">Escalated</th>
                  <th className="px-4 py-2 font-medium text-right">No resp.</th>
                  <th className="px-4 py-2 font-medium text-right">Spend</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((c) => {
                  const t = c.totals;
                  const done = t.invitations - t.in_progress;
                  return (
                    <tr key={c.id} className="border-b border-gray-50 hover:bg-gray-50 cursor-pointer" onClick={() => router.push(`/campaigns/${c.id}`)}>
                      <td className="px-4 py-2.5 whitespace-nowrap text-gray-600">{ago(c.created_at)}</td>
                      <td className="px-4 py-2.5">
                        <Link href={`/campaigns/${c.id}`} className="font-medium text-gray-900 hover:text-leaf-700">
                          {c.file_name || "upload"}
                        </Link>
                        {c.simulated && <span className="ml-2 text-[10px] text-violet-700 bg-violet-50 px-1.5 py-0.5 rounded">scripted replies</span>}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge
                          value={c.status}
                          label={c.status === "rejected" ? `rejected · ${c.validation_errors.length} issue${c.validation_errors.length === 1 ? "" : "s"}` : c.status}
                        />
                      </td>
                      <td className="px-4 py-2.5 min-w-32">
                        {c.status === "rejected" ? (
                          <span className="text-xs text-gray-400">nothing sent</span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 w-24 bg-gray-100 rounded-full overflow-hidden">
                              <div className="h-full bg-leaf-500" style={{ width: `${t.invitations ? (done / t.invitations) * 100 : 0}%` }} />
                            </div>
                            <span className="text-xs text-gray-500 tabular-nums">
                              {done}/{t.invitations}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-emerald-700">{t.confirmed}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-rose-700">{t.declined}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-amber-700">{t.escalated}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-gray-600">{t.no_response}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{c.status === "rejected" ? "–" : inr(t.confirmed_spend)}</td>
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
