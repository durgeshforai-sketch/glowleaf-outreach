"use client";
import type { ReactNode } from "react";

export const STATUS_STYLE: Record<string, string> = {
  CONFIRMED: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  DECLINED: "bg-rose-50 text-rose-700 ring-rose-200",
  NO_RESPONSE: "bg-gray-100 text-gray-600 ring-gray-200",
  ESCALATED: "bg-amber-50 text-amber-800 ring-amber-200",
  IN_PROGRESS: "bg-sky-50 text-sky-700 ring-sky-200",
  active: "bg-sky-50 text-sky-700 ring-sky-200",
  complete: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  rejected: "bg-rose-50 text-rose-700 ring-rose-200",
};

export const STATE_TO_STATUS: Record<string, string> = {
  awaiting_reply: "IN_PROGRESS",
  confirmed: "CONFIRMED",
  declined: "DECLINED",
  no_response: "NO_RESPONSE",
  escalated: "ESCALATED",
};

export function Badge({ value, label }: { value: string; label?: string }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold tracking-wide ring-1 ring-inset ${STATUS_STYLE[value] || "bg-gray-100 text-gray-700 ring-gray-200"}`}>
      {label || value.replace("_", " ")}
    </span>
  );
}

export function Card({ title, action, children, className = "" }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`bg-white rounded-xl border border-gray-200 shadow-sm ${className}`}>
      {(title || action) && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-gray-100">
          <h2 className="text-sm font-semibold text-gray-800">{title}</h2>
          {action}
        </div>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Kpi({ label, value, hint, tone = "text-gray-900" }: { label: string; value: ReactNode; hint?: ReactNode; tone?: string }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm px-4 py-3">
      <div className="text-xs text-gray-500">{label}</div>
      <div className={`text-2xl font-semibold mt-0.5 tabular-nums ${tone}`}>{value}</div>
      {hint && <div className="text-[11px] text-gray-500 mt-0.5">{hint}</div>}
    </div>
  );
}

export const inr = (n: number | null | undefined) => (n === null || n === undefined ? "–" : "₹" + Number(n).toLocaleString("en-IN"));

export function ago(iso: string) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${Math.max(s, 0)}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export const time = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });

export const KIND_LABEL: Record<string, string> = {
  invite: "Invite",
  reminder: "Reminder",
  clarification: "Clarification",
  counter: "Final offer",
  confirmation: "Confirmation",
  decline: "Close-out",
  holding: "Holding reply",
  escalation: "Escalation",
  summary: "Summary",
  validation_error: "Upload error",
  creator_reply: "Creator reply",
};

export function DeliveryTag({ d, error }: { d: string; error?: string | null }) {
  const map: Record<string, string> = {
    sent: "text-emerald-700 bg-emerald-50",
    logged: "text-gray-600 bg-gray-100",
    failed: "text-rose-700 bg-rose-50",
    received: "text-sky-700 bg-sky-50",
  };
  const label: Record<string, string> = { sent: "Delivered via Resend", logged: "Logged (simulated)", failed: "Delivery failed", received: "Received" };
  return (
    <span title={error || undefined} className={`text-[10px] px-1.5 py-0.5 rounded ${map[d] || "bg-gray-100"}`}>
      {label[d] || d}
    </span>
  );
}
