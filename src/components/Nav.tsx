"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Code2, Inbox, LayoutDashboard, Leaf } from "lucide-react";

const links = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/inbox", label: "Inbox", icon: Inbox },
  { href: "/how-it-works", label: "How it works & API", icon: BookOpen },
];

export const REPO_URL = "https://github.com/durgeshforai-sketch/glowleaf-outreach";

export default function Nav() {
  const path = usePathname();
  return (
    <header className="bg-white/80 backdrop-blur-md border-b border-gray-200/80 sticky top-0 z-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-4 sm:gap-6">
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-leaf-500 to-leaf-800 text-white grid place-items-center shadow-sm">
            <Leaf size={17} />
          </span>
          <span className="hidden sm:flex flex-col leading-tight">
            <span className="font-semibold text-gray-900 text-sm">Glowleaf</span>
            <span className="text-[10px] uppercase tracking-[0.12em] text-leaf-700">Creator outreach</span>
          </span>
        </Link>
        <nav className="flex gap-1 text-sm overflow-x-auto flex-1 [scrollbar-width:none]">
          {links.map((l) => {
            const active = l.href === "/" ? path === "/" || path.startsWith("/campaigns") : path.startsWith(l.href);
            const Icon = l.icon;
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg whitespace-nowrap transition ${active ? "bg-leaf-50 text-leaf-800 font-medium ring-1 ring-inset ring-leaf-100" : "text-gray-600 hover:bg-gray-100"}`}
              >
                <Icon size={15} />
                {l.label}
              </Link>
            );
          })}
        </nav>
        <a
          href={REPO_URL}
          target="_blank"
          rel="noreferrer"
          className="hidden md:inline-flex items-center gap-1.5 text-xs text-gray-600 hover:text-gray-900 border border-gray-200 rounded-lg px-2.5 py-1.5 bg-white"
        >
          <Code2 size={14} /> Source
        </a>
      </div>
    </header>
  );
}
