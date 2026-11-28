"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Download, FileSpreadsheet, Loader2, UploadCloud } from "lucide-react";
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
  const [busy, setBusy] = useState(false);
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

  async function upload() {
    if (!file) return;
    setBusy(true);
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await fetch("/api/upload", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({ ok: false, error: `Server returned ${r.status}` }));
      setResult(j);
      if (j.ok && j.campaign_id) router.push(`/campaigns/${j.campaign_id}`);
      load();
    } catch (e) {
      setResult({ ok: false, error: (e as Error).message });
    } finally {
      setBusy(false);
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
      <div>
        <h1 className="text-2xl font-semibold text-gray-900">Creator outreach</h1>
        <p className="text-sm text-gray-600 mt-1 max-w-3xl">
          Upload the campaign roster. The assistant emails every creator, reads their replies, agrees fees within the approved budget, and
          escalates anything outside the brief to the manager. Every creator ends up confirmed or accounted for, and the manager gets a single summary.
        </p>
      </div>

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
              disabled={!file || busy}
              onClick={upload}
              className="inline-flex items-center gap-2 rounded-lg bg-leaf-600 hover:bg-leaf-700 disabled:opacity-40 text-white text-sm font-medium px-4 py-2"
            >
              {busy ? <Loader2 size={16} className="animate-spin" /> : <UploadCloud size={16} />}
              {busy ? "Checking and sending invites…" : "Upload and start outreach"}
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
        <Kpi label="Campaigns" value={live.length} hint={`${(campaigns || []).length - live.length} rejected uploads`} />
        <Kpi label="Invitations" value={sum("invitations")} hint={`${sum("in_progress")} still in progress`} />
        <Kpi label="Confirmed" value={confirmed} tone="text-emerald-700" />
        <Kpi label="Escalated to manager" value={sum("escalated")} tone="text-amber-700" />
        <Kpi label="Confirmed spend" value={inr(spend)} hint={`avg ${inr(avg)} per creator`} />
        <Kpi label="Declined / no response" value={`${sum("declined")} / ${sum("no_response")}`} />
      </div>

      <Card title="Campaign uploads" action={<span className="text-xs text-gray-500">Auto-refreshes every 15s</span>}>
        {loadError && <p className="text-sm text-rose-700">Could not load campaigns: {loadError}</p>}
        {!campaigns && !loadError && <p className="text-sm text-gray-500">Loading…</p>}
        {campaigns && !campaigns.length && <p className="text-sm text-gray-500">No uploads yet. Download the sample roster above and upload it to try it out.</p>}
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
