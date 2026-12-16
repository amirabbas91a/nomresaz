"use client";
import Link from "next/link";
import { useState } from "react";
import { Lock, Menu, Search, X } from "lucide-react";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

type Props = {
  siteName: string;
  loggedIn: boolean;
  hideLibrary?: boolean;
  hideExams?: boolean;
  hideSearch?: boolean;
};

export function LandingTopbar({ siteName, loggedIn, hideLibrary, hideExams, hideSearch }: Props) {
  const [open, setOpen] = useState(false);

  const links = [
    { href: loggedIn ? "/lessons" : "/login", label: "درس‌خانه", gated: !loggedIn },
    !hideLibrary ? { href: loggedIn ? "/library" : "/login", label: "کتابخانه", gated: !loggedIn } : null,
    !hideExams ? { href: loggedIn ? "/exams" : "/login", label: "آزمون‌ها", gated: !loggedIn } : null,
    { href: "/football", label: "لذت فوتبال", gated: false },
    { href: "/help", label: "راهنما", gated: false },
  ].filter((x): x is { href: string; label: string; gated: boolean } => x !== null);

  return (
    <>
      <header className="topbar-wrap sticky top-0 z-30">
        <div className="glass-float topbar mx-auto flex max-w-[1200px] items-center justify-between">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="btn btn-ghost btn-icon !h-9 !w-9 lg:hidden"
              aria-label="باز کردن منو"
            >
              <Menu size={19} />
            </button>
            <Link href="/" aria-label={siteName} className="topbar-logo flex items-center">
              <Logo name={siteName} />
            </Link>
          </div>

          <nav className="hidden items-center gap-1 rounded-2xl border border-white/10 bg-white/[0.03] px-1.5 py-1 lg:flex" aria-label="ناوبری اصلی">
            {links.map((l) => (
              <Link
                key={l.label}
                prefetch={false}
                href={l.href}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] font-semibold text-muted transition hover:bg-white/[0.06] hover:text-ink"
              >
                {l.label}
                {l.gated && <Lock size={11} className="text-faint" aria-hidden />}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1 sm:gap-1.5">
            {!hideSearch && (
              <>
                <span className="topbar-search-icon">
                  <Link href="/search" className="btn btn-ghost btn-icon" aria-label="جست‌وجو"><Search size={18} /></Link>
                </span>
                <span className="topbar-search-text">
                  <Link href="/search" className="btn btn-ghost btn-sm text-muted hover:text-ink">
                    <Search size={15} />
                    جست‌وجو
                  </Link>
                </span>
              </>
            )}
            <ThemeToggle />
            {loggedIn ? (
              <Link href="/dashboard" className="btn btn-primary btn-sm">داشبورد</Link>
            ) : (
              <>
                <Link href="/login" className="btn btn-ghost btn-sm">ورود</Link>
                <Link href="/register" className="btn btn-primary btn-sm">ثبت‌نام</Link>
              </>
            )}
          </div>
        </div>
      </header>

      {open && (
        <div className="drawer-backdrop lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="glass-float drawer drawer-enter flex h-full flex-col p-4">
            <div className="mb-4 flex items-center justify-between border-b border-[var(--glass-border)] pb-3">
              <Logo name={siteName} compact />
              <button type="button" onClick={() => setOpen(false)} className="btn btn-ghost btn-icon btn-sm" aria-label="بستن منو">
                <X size={18} />
              </button>
            </div>
            <div className="grid gap-1">
              {links.map((l) => (
                <Link
                  key={l.label}
                  prefetch={false}
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className="nav-link justify-between"
                >
                  <span>{l.label}</span>
                  {l.gated && <Lock size={13} className="text-faint" />}
                </Link>
              ))}
              {!hideSearch && (
                <Link prefetch={false} href="/search" onClick={() => setOpen(false)} className="nav-link">
                  جست‌وجو
                </Link>
              )}
            </div>
            <div className="mt-auto grid gap-2 border-t border-[var(--glass-border)] pt-4">
              {loggedIn ? (
                <Link href="/dashboard" onClick={() => setOpen(false)} className="btn btn-primary w-full">ورود به داشبورد</Link>
              ) : (
                <>
                  <Link href="/register" onClick={() => setOpen(false)} className="btn btn-primary w-full">ساخت حساب رایگان</Link>
                  <Link href="/login" onClick={() => setOpen(false)} className="btn w-full">ورود به حساب</Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
