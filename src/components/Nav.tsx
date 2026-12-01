"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BookOpen, Code2, Inbox, LayoutDashboard, Leaf, Menu, X } from "lucide-react";

const links = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/inbox", label: "Inbox", icon: Inbox },
  { href: "/how-it-works", label: "How it works & API", icon: BookOpen },
];

export const REPO_URL = "https://github.com/durgeshforai-sketch/glowleaf-outreach";

type Health = { ai?: string; mailbox?: string; reads_replies?: boolean; reminder_after_minutes?: number };

function useHealth() {
  const [h, setH] = useState<Health | null>(null);
  useEffect(() => {
    let alive = true;
    fetch("/api/health", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => alive && setH(j))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return h;
}

function Logo() {
  return (
    <Link href="/" className="flex items-center gap-3 group">
      <span className="relative w-10 h-10 rounded-2xl bg-gradient-to-br from-brand-400 via-brand-500 to-navy-600 text-white grid place-items-center shadow-lg shadow-brand-500/30 transition-transform duration-300 group-hover:rotate-[-8deg] group-hover:scale-105">
        <Leaf size={20} strokeWidth={2.4} />
      </span>
      <span className="leading-tight">
        <span className="block text-xl font-semibold tracking-tight text-navy-700">Glowleaf</span>
        <span className="block text-[10px] uppercase tracking-[0.18em] text-brand-600 font-medium">Creator outreach</span>
      </span>
    </Link>
  );
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav className="space-y-1">
      {links.map((l, i) => {
        const active = l.href === "/" ? path === "/" || path.startsWith("/campaigns") : path.startsWith(l.href);
        const Icon = l.icon;
        return (
          <Link
            key={l.href}
            href={l.href}
            onClick={onNavigate}
            style={{ animationDelay: `${80 + i * 60}ms` }}
            className={`relative flex items-center gap-3 rounded-xl px-4 py-3 text-[15px] transition-all duration-200 animate-fade-up ${
              active ? "text-brand-600 font-semibold bg-white shadow-sm" : "text-navy-600 hover:bg-white/70 hover:translate-x-0.5"
            }`}
          >
            {active && <span className="absolute -left-3 top-2 bottom-2 w-1 rounded-r-full bg-brand-500" />}
            <Icon size={20} strokeWidth={active ? 2.3 : 1.9} />
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}

function StatusCard() {
  const h = useHealth();
  const live = h?.reads_replies;
  return (
    <div className="relative overflow-hidden rounded-2xl bg-white p-4 shadow-sm">
      <div className="absolute -right-6 -top-6 w-24 h-24 rounded-full bg-brand-100 blur-xl" />
      <div className="relative">
        <div className="flex items-center gap-2 text-xs font-semibold text-navy-700">
          <span className={`w-2 h-2 rounded-full ${h ? (live ? "bg-emerald-500 animate-pulse" : "bg-amber-400") : "bg-lav-300"}`} />
          {h ? (live ? "Agent live" : "Sending only") : "Checking agent…"}
        </div>
        <dl className="mt-3 space-y-1.5 text-[11px]">
          <div className="flex justify-between gap-2">
            <dt className="text-muted">Mailbox</dt>
            <dd className="font-medium text-navy-700">{h ? (h.mailbox === "gmail" ? "Gmail · send + read" : h.mailbox === "resend" ? "Resend · send" : "Not set") : "…"}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted">Reply reader</dt>
            <dd className="font-medium text-navy-700 truncate">{h?.ai || "…"}</dd>
          </div>
          <div className="flex justify-between gap-2">
            <dt className="text-muted">Inbox check</dt>
            <dd className="font-medium text-navy-700">every minute</dd>
          </div>
        </dl>
        <a
          href={REPO_URL}
          target="_blank"
          rel="noreferrer"
          className="mt-4 flex items-center justify-center gap-1.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs font-semibold py-2.5 transition-colors shadow-md shadow-brand-500/25"
        >
          <Code2 size={14} /> View source on GitHub
        </a>
      </div>
    </div>
  );
}

export default function Nav() {
  const [open, setOpen] = useState(false);
  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex fixed inset-y-4 left-4 w-64 flex-col rounded-3xl bg-lav-100 px-5 py-7 z-30">
        <div className="px-2">
          <Logo />
        </div>
        <div className="mt-10 flex-1">
          <NavLinks />
        </div>
        <StatusCard />
      </aside>

      {/* Mobile top bar */}
      <header className="lg:hidden sticky top-0 z-30 bg-canvas/85 backdrop-blur-md px-4 py-3 flex items-center justify-between">
        <Logo />
        <button
          onClick={() => setOpen(true)}
          aria-label="Open menu"
          className="w-10 h-10 rounded-full bg-navy-600 text-white grid place-items-center shadow-md"
        >
          <Menu size={18} />
        </button>
      </header>
      {open && (
        <div className="lg:hidden fixed inset-0 z-40">
          <button aria-label="Close menu" className="absolute inset-0 bg-navy-900/30 backdrop-blur-sm animate-fade-up" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-3 left-3 w-72 rounded-3xl bg-lav-100 px-5 py-6 flex flex-col animate-scale-in">
            <div className="flex items-center justify-between px-2">
              <Logo />
              <button onClick={() => setOpen(false)} aria-label="Close menu" className="w-9 h-9 rounded-full bg-white grid place-items-center text-navy-600">
                <X size={16} />
              </button>
            </div>
            <div className="mt-8 flex-1">
              <NavLinks onNavigate={() => setOpen(false)} />
            </div>
            <StatusCard />
          </aside>
        </div>
      )}
    </>
  );
}
