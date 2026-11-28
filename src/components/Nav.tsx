"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Leaf } from "lucide-react";

const links = [
  { href: "/", label: "Dashboard" },
  { href: "/inbox", label: "Inbox" },
  { href: "/how-it-works", label: "How it works & API" },
];

export default function Nav() {
  const path = usePathname();
  return (
    <header className="bg-white border-b border-gray-200 sticky top-0 z-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center gap-6">
        <Link href="/" className="flex items-center gap-2 font-semibold text-leaf-700">
          <span className="w-8 h-8 rounded-lg bg-leaf-600 text-white grid place-items-center">
            <Leaf size={18} />
          </span>
          <span className="hidden sm:inline">Glowleaf Outreach</span>
        </Link>
        <nav className="flex gap-1 text-sm overflow-x-auto">
          {links.map((l) => {
            const active = l.href === "/" ? path === "/" || path.startsWith("/campaigns") : path.startsWith(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`px-3 py-1.5 rounded-md whitespace-nowrap ${active ? "bg-leaf-50 text-leaf-700 font-medium" : "text-gray-600 hover:bg-gray-100"}`}
              >
                {l.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
