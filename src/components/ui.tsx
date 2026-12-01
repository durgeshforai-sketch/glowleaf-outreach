"use client";
import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Bell, BookOpen, ChevronRight } from "lucide-react";

// ----------------------------------------------------------------------------
// Status language: one colour per outcome, used by badges, charts and legends.
// ----------------------------------------------------------------------------
export const STATUS_STYLE: Record<string, string> = {
  CONFIRMED: "bg-brand-100 text-brand-700",
  DECLINED: "bg-slate-200/80 text-slate-700",
  NO_RESPONSE: "bg-lav-200 text-navy-500",
  ESCALATED: "bg-amber-100 text-amber-800",
  IN_PROGRESS: "bg-navy-100 text-navy-700",
  active: "bg-navy-100 text-navy-700",
  complete: "bg-brand-100 text-brand-700",
  rejected: "bg-rose-100 text-rose-700",
};

/** Hex values for SVG charts, aligned with STATUS_STYLE. */
export const STATUS_HEX: Record<string, string> = {
  confirmed: "#ea5cf1",
  awaiting_reply: "#37437d",
  escalated: "#f5b83d",
  declined: "#a3a9c4",
  no_response: "#dcd9f5",
};
export const STATUS_DOT: Record<string, string> = {
  confirmed: "bg-brand-500",
  awaiting_reply: "bg-navy-600",
  escalated: "bg-amber-400",
  declined: "bg-slate-400",
  no_response: "bg-lav-300",
};

export const STATE_TO_STATUS: Record<string, string> = {
  awaiting_reply: "IN_PROGRESS",
  confirmed: "CONFIRMED",
  declined: "DECLINED",
  no_response: "NO_RESPONSE",
  escalated: "ESCALATED",
};

const STATUS_WORD: Record<string, string> = {
  CONFIRMED: "Confirmed",
  DECLINED: "Declined",
  NO_RESPONSE: "No response",
  ESCALATED: "Escalated",
  IN_PROGRESS: "In progress",
  active: "Active",
  complete: "Complete",
  rejected: "Rejected",
};

export function Badge({ value, label }: { value: string; label?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap ${STATUS_STYLE[value] || "bg-lav-200 text-navy-600"}`}
    >
      {value === "IN_PROGRESS" || value === "active" ? <span className="w-1.5 h-1.5 rounded-full bg-navy-600 animate-pulse" /> : null}
      {label || STATUS_WORD[value] || value.replace("_", " ")}
    </span>
  );
}

// ----------------------------------------------------------------------------
// Surfaces
// ----------------------------------------------------------------------------
export function Card({
  title,
  action,
  children,
  className = "",
  bodyClass = "p-5",
  delay = 0,
}: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
  delay?: number;
}) {
  return (
    <section
      style={{ animationDelay: `${delay}ms` }}
      className={`bg-white rounded-3xl shadow-[0_1px_2px_rgba(23,29,57,0.04),0_12px_32px_-18px_rgba(23,29,57,0.18)] animate-fade-up ${className}`}
    >
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5">
          <h2 className="text-[17px] font-semibold text-ink tracking-tight">{title}</h2>
          {action}
        </div>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

const KPI_TONES: Record<string, string> = {
  brand: "bg-brand-500 text-white shadow-brand-500/30",
  navy: "bg-navy-600 text-white shadow-navy-600/30",
  amber: "bg-amber-400 text-white shadow-amber-400/30",
  slate: "bg-slate-400 text-white shadow-slate-400/30",
  lav: "bg-lav-200 text-navy-600 shadow-lav-300/30",
};

export function Kpi({
  label,
  value,
  hint,
  tone = "text-ink",
  icon,
  color = "brand",
  delay = 0,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  tone?: string;
  icon?: ReactNode;
  color?: keyof typeof KPI_TONES;
  /** @deprecated kept for older call sites */
  accent?: string;
  delay?: number;
}) {
  return (
    <div
      style={{ animationDelay: `${delay}ms` }}
      className="group bg-white rounded-3xl p-4 flex items-center gap-4 shadow-[0_1px_2px_rgba(23,29,57,0.04)] hover:shadow-[0_14px_30px_-16px_rgba(23,29,57,0.25)] hover:-translate-y-0.5 transition-all duration-300 animate-fade-up min-w-0"
    >
      {icon && (
        <span className={`shrink-0 w-12 h-12 rounded-full grid place-items-center shadow-lg transition-transform duration-300 group-hover:scale-110 ${KPI_TONES[color]}`}>
          {icon}
        </span>
      )}
      <div className="min-w-0">
        <div className="text-xs text-muted truncate">{label}</div>
        <div className={`text-2xl font-semibold tabular-nums tracking-tight leading-tight ${tone}`}>{value}</div>
        {hint && <div className="text-[11px] text-muted mt-0.5 truncate">{hint}</div>}
      </div>
    </div>
  );
}

/** Title bar used at the top of every page (breadcrumb, title, actions). */
export function PageHeader({
  title,
  subtitle,
  crumbs,
  actions,
  back,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  crumbs?: { label: string; href?: string }[];
  actions?: ReactNode;
  back?: ReactNode;
}) {
  return (
    <header className="bg-white/80 backdrop-blur rounded-3xl px-5 sm:px-7 py-5 flex flex-wrap items-center gap-4 justify-between animate-fade-up shadow-[0_1px_2px_rgba(23,29,57,0.04)]">
      <div className="min-w-0">
        {crumbs && (
          <nav className="flex items-center gap-1 text-xs mb-1">
            {crumbs.map((c, i) => (
              <span key={i} className="flex items-center gap-1">
                {i > 0 && <ChevronRight size={12} className="text-lav-300" />}
                {c.href ? (
                  <Link href={c.href} className="text-brand-500 hover:text-brand-700">
                    {c.label}
                  </Link>
                ) : (
                  <span className="text-muted">{c.label}</span>
                )}
              </span>
            ))}
          </nav>
        )}
        <div className="flex items-center gap-3">
          {back}
          <h1 className="text-2xl sm:text-[28px] font-semibold text-navy-700 tracking-tight truncate">{title}</h1>
        </div>
        {subtitle && <div className="text-sm text-muted mt-1">{subtitle}</div>}
      </div>
      <div className="flex items-center gap-2 sm:gap-3">
        {actions}
        <Link
          href="/inbox"
          title="Inbox"
          className="relative w-11 h-11 rounded-full bg-navy-600 hover:bg-navy-700 text-white grid place-items-center shadow-md transition-transform hover:scale-105"
        >
          <Bell size={18} />
          <span className="absolute top-2.5 right-3 w-2 h-2 rounded-full bg-brand-400 ring-2 ring-navy-600" />
        </Link>
        <Link
          href="/how-it-works"
          title="How it works & API"
          className="w-11 h-11 rounded-full bg-navy-600 hover:bg-navy-700 text-white grid place-items-center shadow-md transition-transform hover:scale-105"
        >
          <BookOpen size={18} />
        </Link>
        <div className="hidden md:flex items-center gap-3 pl-1">
          <Avatar name="Glowleaf Manager" size={44} />
          <div className="leading-tight">
            <div className="text-sm font-semibold text-ink">Brand Manager</div>
            <div className="text-xs text-muted">Glowleaf Skincare</div>
          </div>
        </div>
      </div>
    </header>
  );
}

// ----------------------------------------------------------------------------
// Data display
// ----------------------------------------------------------------------------
const AVATAR_TONES = [
  "bg-brand-100 text-brand-700",
  "bg-navy-100 text-navy-700",
  "bg-lav-200 text-navy-600",
  "bg-amber-100 text-amber-800",
  "bg-brand-500 text-white",
  "bg-navy-600 text-white",
];

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const clean = (name || "?").replace(/[^A-Za-z0-9 @._-]/g, "").trim();
  const parts = clean.split(/[\s@._-]+/).filter(Boolean);
  const initials = ((parts[0]?.[0] || "?") + (parts[1]?.[0] || "")).toUpperCase();
  let h = 0;
  for (const ch of clean) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      className={`shrink-0 rounded-full grid place-items-center font-semibold ring-2 ring-white ${AVATAR_TONES[h % AVATAR_TONES.length]}`}
    >
      {initials}
    </span>
  );
}

/** Animated number: counts up from 0 when it first appears (respects reduced motion). */
export function CountUp({ value, format = (n: number) => Math.round(n).toLocaleString("en-IN"), duration = 900 }: { value: number; format?: (n: number) => string; duration?: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const p = reduce ? 1 : Math.min(1, (t - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(a + (value - a) * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <>{format(shown)}</>;
}

export interface DonutSegment {
  key: string;
  label: string;
  value: number;
  color: string;
}

/** Ring chart with rounded, gapped segments that sweep in on load. */
export function Donut({ segments, size = 200, thickness = 26, children }: { segments: DonutSegment[]; size?: number; thickness?: number; children?: ReactNode }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(t);
  }, []);
  const r = (size - thickness) / 2;
  const C = 2 * Math.PI * r;
  const total = segments.reduce((s, x) => s + x.value, 0);
  const visible = segments.filter((s) => s.value > 0);
  const gap = visible.length > 1 ? thickness * 0.55 : 0;
  let acc = 0;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#efeefc" strokeWidth={thickness} />
        {total > 0 &&
          visible.map((s, i) => {
            const len = Math.max(0, (s.value / total) * C - gap);
            const offset = acc;
            acc += (s.value / total) * C;
            return (
              <circle
                key={s.key}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth={thickness}
                strokeLinecap={visible.length > 1 ? "round" : "butt"}
                strokeDasharray={`${on ? len : 0} ${C}`}
                strokeDashoffset={-(offset + gap / 2)}
                style={{ transition: `stroke-dasharray 1s cubic-bezier(0.22,1,0.36,1) ${i * 120}ms` }}
              />
            );
          })}
      </svg>
      <div className="absolute inset-0 grid place-items-center">
        <div
          className="rounded-full bg-white grid place-items-center text-center shadow-[inset_0_0_0_1px_#efeefc]"
          style={{ width: size - thickness * 2 - 16, height: size - thickness * 2 - 16 }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

/** Horizontal progress bar that grows in from the left. */
export function Bar({ pct, className = "bg-brand-500", track = "bg-lav-100", height = "h-2", delay = 0, children }: { pct: number; className?: string; track?: string; height?: string; delay?: number; children?: ReactNode }) {
  const style: CSSProperties = { width: `${Math.max(0, Math.min(100, pct))}%`, animationDelay: `${delay}ms` };
  return (
    <div className={`relative w-full ${height} ${track} rounded-full overflow-hidden`}>
      <div className={`h-full rounded-full origin-left animate-grow-x ${className}`} style={style}>
        {children}
      </div>
    </div>
  );
}

/** Pill-shaped segmented control. */
export function Tabs<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; count?: number }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex flex-wrap rounded-full bg-lav-100 p-1 gap-1">
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`px-4 py-1.5 rounded-full text-xs font-medium transition-all duration-200 ${
            value === o.value ? "bg-brand-500 text-white shadow-md shadow-brand-500/30" : "text-navy-600 hover:bg-white"
          }`}
        >
          {o.label}
          {o.count !== undefined && <span className={`ml-1.5 tabular-nums ${value === o.value ? "text-white/80" : "text-muted"}`}>{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="text-center py-12 px-4">
      <div className="mx-auto w-16 h-16 rounded-3xl bg-brand-50 text-brand-500 grid place-items-center animate-float">{icon}</div>
      <p className="mt-4 font-semibold text-ink">{title}</p>
      {children && <div className="text-sm text-muted mt-1 max-w-sm mx-auto">{children}</div>}
    </div>
  );
}

const INTENT_STYLE: Record<string, string> = {
  accept: "bg-brand-100 text-brand-700",
  counter: "bg-navy-100 text-navy-700",
  decline: "bg-slate-200 text-slate-700",
  opt_out: "bg-rose-100 text-rose-700",
  unclear: "bg-lav-200 text-navy-500",
};
const INTENT_LABEL: Record<string, string> = {
  accept: "Accepts",
  counter: "Counter-offer",
  decline: "Declines",
  opt_out: "Opt-out",
  unclear: "Unclear",
  question: "Question",
};

export function IntentPill({ intent }: { intent: string }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold ${INTENT_STYLE[intent] || "bg-violet-50 text-violet-800"}`}>
      {INTENT_LABEL[intent] || intent}
    </span>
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
  manager_update: "Manager update",
  escalation: "Escalation",
  summary: "Summary",
  validation_error: "Upload error",
  creator_reply: "Creator reply",
};

export function DeliveryTag({ d, error }: { d: string; error?: string | null }) {
  const map: Record<string, string> = {
    sent: "text-brand-700 bg-brand-50",
    logged: "text-navy-500 bg-lav-100",
    failed: "text-rose-700 bg-rose-50",
    received: "text-navy-700 bg-navy-50",
  };
  const label: Record<string, string> = { sent: "Sent", logged: "Logged only", failed: "Delivery failed", received: "Received" };
  return (
    <span title={error || undefined} className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${map[d] || "bg-lav-100"}`}>
      {label[d] || d}
    </span>
  );
}
