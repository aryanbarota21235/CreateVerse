"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Shapes, BookText, Inbox, Store, Sun, Tags, LogOut, Menu, X, ExternalLink } from "lucide-react";

type NavItem = { href: string; label: string; icon: typeof Store; exact?: boolean; badge?: "leads" };
/** Daily work first; the lists that only feed the Review QR sit under their own heading. */
const NAV: { heading?: string; items: NavItem[] }[] = [
  {
    items: [
      { href: "/admin", label: "Today", icon: Sun, exact: true },
      { href: "/admin/leads", label: "Leads", icon: Inbox, badge: "leads" },
      { href: "/admin/clients", label: "Clients", icon: Store },
      { href: "/admin/plans", label: "Plans and services", icon: Tags },
    ],
  },
  {
    heading: "Review QR setup",
    items: [
      { href: "/admin/categories", label: "Categories", icon: Shapes },
      { href: "/admin/library", label: "Backup reviews", icon: BookText },
    ],
  },
];

export default function Shell({ children, badges }: { children: ReactNode; badges: { leads: number } }) {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const [open, setOpen] = useState(false);

  async function logout() {
    await fetch("/api/admin/login", { method: "DELETE" });
    router.refresh();
  }

  const nav = (
    <nav className="flex flex-1 flex-col gap-0.5 px-3 py-3">
      {NAV.map((group) => (
        <div key={group.heading ?? "main"} className="flex flex-col gap-0.5">
          {group.heading && <p className="mb-1 mt-4 px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">{group.heading}</p>}
          {group.items.map((n) => {
            const on = n.exact ? pathname === n.href : pathname.startsWith(n.href);
            const count = n.badge ? badges[n.badge] : 0;
            return (
              <Link
                key={n.href}
                href={n.href}
                // Load every admin page in the background as soon as the panel opens: a click then
                // shows it instantly instead of waiting on a server that was asleep.
                prefetch
                aria-current={on ? "page" : undefined}
                onClick={() => setOpen(false)}
                className={`flex h-10 items-center gap-2.5 rounded-[10px] px-3 text-[13px] font-medium transition-colors ${
                  on ? "bg-accent/10 font-semibold text-accent-dim" : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <n.icon size={17} strokeWidth={1.8} />
                <span className="flex-1">{n.label}</span>
                {count > 0 && (
                  <span className="rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">{count}</span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
      <div className="mt-auto space-y-0.5 border-t border-slate-100 pt-3">
        <a href="/" target="_blank" className="flex h-10 items-center gap-2.5 rounded-[10px] px-3 text-[13px] text-slate-500 hover:bg-slate-100 hover:text-slate-900">
          <ExternalLink size={16} strokeWidth={1.8} /> View website
        </a>
        <button onClick={logout} className="flex h-10 w-full items-center gap-2.5 rounded-[10px] px-3 text-[13px] text-slate-500 hover:bg-slate-100 hover:text-slate-900">
          <LogOut size={16} strokeWidth={1.8} /> Sign out
        </button>
      </div>
    </nav>
  );

  const logo = (
    <Link href="/admin" className="flex items-center gap-2.5" aria-label="Admin home">
      <Image src="/logo.png" alt="CreateVerse" width={104} height={43} priority className="h-auto w-[104px]" />
      <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">Admin</span>
    </Link>
  );

  return (
    <div className="lg:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-[100dvh] w-60 shrink-0 flex-col border-r border-[#102A43]/[0.06] bg-white lg:flex">
        <div className="flex h-16 items-center border-b border-[#102A43]/[0.06] px-5">{logo}</div>
        {nav}
      </aside>

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur lg:hidden">
        {logo}
        <button onClick={() => setOpen(true)} aria-label="Open menu" className="flex size-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100">
          <Menu size={20} />
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 lg:hidden" onClick={() => setOpen(false)}>
          <aside className="flex h-full w-72 flex-col bg-white" onClick={(e) => e.stopPropagation()}>
            <div className="flex h-14 items-center justify-between border-b border-slate-100 px-4">
              {logo}
              <button onClick={() => setOpen(false)} aria-label="Close menu" className="flex size-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100">
                <X size={20} />
              </button>
            </div>
            {nav}
          </aside>
        </div>
      )}

      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
