"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  BarChart3, Bell, BookOpen, Bot, CalendarDays, ChevronsRight, ClipboardList, FileText, Flag, GraduationCap, LayoutDashboard,
  Library, LogOut, Megaphone, Menu, MessageSquare, NotebookPen, Palette, Presentation, RefreshCw, ScrollText, Search, Settings2,
  Shield, Sparkles, StickyNote, ToggleRight, Trophy, Users, X, Zap,
} from "lucide-react";
import { Logo, LogoMark } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";
import type { NavGroup } from "@/lib/nav";

const ICONS: Record<string, typeof Bell> = {
  dashboard: LayoutDashboard, library: Library, notebook: NotebookPen, tips: Zap, notes: StickyNote, assignments: ClipboardList,
  exams: GraduationCap, surveys: ScrollText, trophy: Trophy, calendar: CalendarDays, megaphone: Megaphone, flag: Flag,
  message: MessageSquare, search: Search, chart: BarChart3, bot: Bot, book: BookOpen, file: FileText, sparkles: Sparkles,
  ad: Presentation, users: Users, palette: Palette, toggle: ToggleRight, shield: Shield, settings: Settings2,
};

type Notif = { id: string; title: string; body: string; href: string; kind: string };

export function Shell({
  nav, user, siteName, children, admin = false, canAdmin = false,
}: {
  nav: NavGroup[];
  user: { name: string; roleName: string };
  siteName: string;
  children: ReactNode;
  admin?: boolean;
  canAdmin?: boolean;
}) {
  const path = usePathname();
  const router = useRouter();
  const [drawer, setDrawer] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [bell, setBell] = useState(false);
  const [menu, setMenu] = useState(false);
  const [mobileSearch, setMobileSearch] = useState(false);
  const [notifs, setNotifs] = useState<Notif[] | null>(null);
  const [notifError, setNotifError] = useState(false);
  const [notifLoading, setNotifLoading] = useState(false);
  const [q, setQ] = useState("");
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCollapsed(localStorage.getItem("nm-collapsed") === "1");
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDrawer(false);
    setBell(false);
    setMenu(false);
    setMobileSearch(false);
  }, [path]);

  useEffect(() => {
    if (!drawer) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [drawer]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setBell(false);
        setMenu(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setBell(false);
        setMenu(false);
        setDrawer(false);
        setMobileSearch(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const active = useCallback(
    (href: string) => (href === "/admin" || href === "/dashboard" ? path === href : path === href || path.startsWith(href + "/")),
    [path],
  );

  const allItems = nav.flatMap((g) => g.items);
  const mobileItems = allItems.filter((i) => i.mobile).slice(0, 4);
  const currentTitle = allItems.find((i) => active(i.href))?.label ?? (admin ? "پنل مدیریت" : siteName);

  const fetchNotifs = useCallback(async () => {
    setNotifLoading(true);
    setNotifError(false);
    try {
      const r = await fetch("/api/notifications");
      if (!r.ok) throw new Error("Failed");
      const j = await r.json().catch(() => ({ items: [] }));
      setNotifs(Array.isArray(j.items) ? j.items : []);
    } catch {
      setNotifError(true);
      setNotifs((prev) => prev ?? []);
    } finally {
      setNotifLoading(false);
    }
  }, []);

  async function openBell() {
    const next = !bell;
    setBell(next);
    setMenu(false);
    setMobileSearch(false);
    if (next && (notifs === null || notifError)) {
      await fetchNotifs();
    }
  }

  function submitSearch(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = q.trim();
    setMobileSearch(false);
    setBell(false);
    setMenu(false);
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
  }

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.push("/login");
    router.refresh();
  }

  const sidebar = (mobile: boolean) => (
    <nav aria-label="منوی اصلی" className="flex h-full flex-col">
      <div className={`flex items-center ${collapsed && !mobile ? "justify-center" : "justify-between"} px-4 pb-2 pt-4`}>
        <Link href={admin ? "/admin" : "/dashboard"} aria-label={siteName}>
          {collapsed && !mobile ? <LogoMark size={36} /> : <Logo name={siteName} compact={mobile} />}
        </Link>
        {mobile && (
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setDrawer(false)} aria-label="بستن منو">
            <X size={18} />
          </button>
        )}
      </div>

      {mobile && (
        <Link
          prefetch={false}
          href="/profile"
          onClick={() => setDrawer(false)}
          className="glass-2 mx-3 mb-2 mt-1 flex items-center gap-3 p-3"
        >
          <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-[var(--brand)] text-sm font-extrabold text-white">
            {user.name.trim().slice(0, 1)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-extrabold">{user.name}</div>
            <div className="truncate text-xs text-muted">{user.roleName}</div>
          </div>
          {admin && <span className="badge badge-info flex-none">مدیر</span>}
        </Link>
      )}

      {!mobile && admin && !collapsed && (
        <div className="mx-4 mb-1 mt-1">
          <span className="badge badge-info">پنل مدیریت</span>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-3 pb-4">
        {nav.map((g) => (
          <div key={g.title}>
            {!(collapsed && !mobile) && <div className="nav-group">{g.title}</div>}
            {collapsed && !mobile && <div className="my-2 h-px bg-[var(--glass-border)]" />}
            {g.items.map((it) => {
              const Icon = ICONS[it.icon] ?? FileText;
              return (
                <Link
                  prefetch={false}
                  key={it.href}
                  href={it.href}
                  className="nav-link hover-lift"
                  aria-current={active(it.href) ? "page" : undefined}
                  title={it.label}
                >
                  <Icon size={19} className="flex-none" />
                  {!(collapsed && !mobile) && <span className="truncate">{it.label}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </div>

      <div className={`border-t border-[var(--glass-border)] p-3 ${mobile ? "safe-b" : ""}`}>
        {canAdmin && (
          <Link prefetch={false} href={admin ? "/dashboard" : "/admin"} className="nav-link" title={admin ? "نمای دانش‌آموز" : "پنل مدیریت"}>
            {admin ? <GraduationCap size={19} /> : <Shield size={19} />}
            {!(collapsed && !mobile) && <span>{admin ? "نمای دانش‌آموز" : "پنل مدیریت"}</span>}
          </Link>
        )}
        {mobile && (
          <button type="button" className="nav-link w-full text-danger" onClick={logout}>
            <LogOut size={19} />
            <span>خروج از حساب</span>
          </button>
        )}
        {!mobile && (
          <button
            type="button"
            className="nav-link w-full"
            onClick={() => {
              setCollapsed(!collapsed);
              localStorage.setItem("nm-collapsed", collapsed ? "0" : "1");
            }}
            aria-label="جمع‌کردن منو"
          >
            <ChevronsRight size={19} className={`flex-none transition ${collapsed ? "rotate-180" : ""}`} />
            {!collapsed && <span>جمع‌کردن منو</span>}
          </button>
        )}
      </div>
    </nav>
  );

  return (
    <div className="min-h-dvh">
      <aside
        className={`glass !fixed inset-y-3 start-3 z-30 hidden transition-[width] duration-200 md:block ${collapsed ? "w-[76px]" : "w-[260px]"}`}
        style={{ borderRadius: 24 }}
      >
        {sidebar(false)}
      </aside>

      {drawer && (
        <div
          className="drawer-backdrop md:hidden"
          onMouseDown={(e) => e.target === e.currentTarget && setDrawer(false)}
        >
          <div className="glass-float drawer drawer-enter flex h-full flex-col">{sidebar(true)}</div>
        </div>
      )}

      <div className={`transition-[padding] duration-200 ${collapsed ? "md:ps-[100px]" : "md:ps-[284px]"}`}>
        <header className="sticky top-0 z-20 px-2.5 pt-2.5 md:px-3 md:pe-3 md:pt-3">
          <div className="glass flex h-14 items-center gap-1.5 rounded-[18px] px-2.5 md:h-auto md:gap-2 md:rounded-[20px] md:px-3 md:py-2">
            {/* Mobile Left Cluster */}
            <button
              type="button"
              className="btn btn-ghost btn-icon !h-10 !w-10 flex-none md:hidden"
              onClick={() => setDrawer(true)}
              aria-label="باز کردن منو"
            >
              <Menu size={20} />
            </button>
            <Link href={admin ? "/admin" : "/dashboard"} className="flex min-w-0 flex-1 items-center gap-2 md:hidden">
              <LogoMark size={28} />
              <span className="truncate text-sm font-extrabold">{currentTitle}</span>
            </Link>

            {/* Desktop Search */}
            <form onSubmit={submitSearch} action="/search" className="relative hidden min-w-0 max-w-md flex-1 md:block" role="search">
              <Search size={17} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
              <input
                name="q"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="input !min-h-[40px] !ps-10"
                placeholder="جست‌وجو…"
                aria-label="جست‌وجو"
              />
            </form>
            <div className="hidden flex-1 md:block" />

            {/* Actions Cluster */}
            <div ref={popRef} className="relative flex flex-none items-center gap-0.5 sm:gap-1">
              <button
                type="button"
                className="btn btn-ghost btn-icon !h-10 !w-10 md:hidden"
                onClick={() => {
                  setMobileSearch((s) => !s);
                  setBell(false);
                  setMenu(false);
                }}
                aria-label="جست‌وجو"
                aria-expanded={mobileSearch}
              >
                {mobileSearch ? <X size={19} /> : <Search size={19} />}
              </button>

              <ThemeToggle />

              <button
                type="button"
                className="btn btn-ghost btn-icon relative !h-10 !w-10 md:!h-[44px] md:!w-[44px]"
                onClick={openBell}
                aria-label="اعلان‌ها"
                aria-expanded={bell}
              >
                <Bell size={19} />
                {notifs && notifs.length > 0 && (
                  <span className="absolute end-2 top-2 h-2 w-2 rounded-full bg-[var(--danger)] ring-2 ring-[var(--glass-solid)]" />
                )}
              </button>

              {bell && (
                <div className="glass-float pop-in fixed inset-x-3 top-[70px] z-50 p-2 sm:absolute sm:inset-x-auto sm:end-0 sm:top-12 sm:w-[360px]">
                  <div className="flex items-center justify-between px-3 py-2">
                    <span className="text-sm font-extrabold">اعلان‌ها</span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-sm"
                      onClick={fetchNotifs}
                      disabled={notifLoading}
                      aria-label="به‌روزرسانی اعلان‌ها"
                    >
                      <RefreshCw size={14} className={notifLoading ? "spin" : ""} />
                    </button>
                  </div>
                  {notifLoading && notifs === null ? (
                    <div className="skeleton m-2 h-16" />
                  ) : notifError ? (
                    <div className="px-3 py-5 text-center text-xs text-danger">
                      خطا در دریافت اعلان‌ها.
                      <button type="button" onClick={fetchNotifs} className="ms-2 font-bold underline">
                        تلاش مجدد
                      </button>
                    </div>
                  ) : !notifs || notifs.length === 0 ? (
                    <div className="px-3 py-6 text-center text-sm text-muted">اعلان تازه‌ای وجود ندارد.</div>
                  ) : (
                    <ul className="m-0 max-h-80 list-none overflow-y-auto p-0">
                      {notifs.map((n) => (
                        <li key={n.id}>
                          <Link href={n.href} onClick={() => setBell(false)} className="block rounded-xl px-3 py-2 hover:bg-[var(--brand-soft)]">
                            <div className="text-sm font-bold">{n.title}</div>
                            <div className="line-clamp-2 text-xs text-muted">{n.body}</div>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <button
                type="button"
                className="btn btn-ghost !min-h-[40px] !px-1.5 sm:!px-2"
                onClick={() => {
                  setMenu(!menu);
                  setBell(false);
                  setMobileSearch(false);
                }}
                aria-expanded={menu}
                aria-label="منوی حساب"
              >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-[var(--brand)] text-sm font-extrabold text-white">
                  {user.name.trim().slice(0, 1)}
                </span>
                <span className="hidden max-w-28 truncate text-sm md:inline">{user.name}</span>
              </button>

              {menu && (
                <div className="glass-float pop-in fixed inset-x-3 top-[70px] z-50 p-2 sm:absolute sm:inset-x-auto sm:end-0 sm:top-12 sm:w-64">
                  <div className="border-b border-[var(--glass-border)] px-3 py-2 mb-1">
                    <div className="truncate font-bold">{user.name}</div>
                    <div className="text-xs text-muted">{user.roleName}</div>
                  </div>
                  <Link prefetch={false} href="/profile" onClick={() => setMenu(false)} className="nav-link">
                    حساب کاربری
                  </Link>
                  {canAdmin && (
                    <Link prefetch={false} href={admin ? "/dashboard" : "/admin"} onClick={() => setMenu(false)} className="nav-link">
                      {admin ? "نمای دانش‌آموز" : "پنل مدیریت"}
                    </Link>
                  )}
                  <button type="button" className="nav-link w-full text-danger" onClick={logout}>
                    <LogOut size={18} />
                    خروج
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Mobile Inline Search Sheet */}
          {mobileSearch && (
            <form onSubmit={submitSearch} action="/search" className="glass-float pop-in mt-2 flex items-center gap-2 p-2 md:hidden" role="search">
              <div className="relative min-w-0 flex-1">
                <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
                <input
                  name="q"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  className="input !min-h-[40px] !ps-9"
                  placeholder="جست‌وجو در سایت…"
                  aria-label="جست‌وجو"
                  autoFocus
                />
              </div>
              <button type="submit" className="btn btn-primary btn-sm flex-none">جست‌وجو</button>
            </form>
          )}
        </header>

        <main className="mx-auto max-w-[1180px] px-3.5 pb-[96px] pt-4 sm:px-4 sm:pt-6 md:pe-6 md:pb-10">{children}</main>
      </div>

      {/* Bottom Floating Navigation Dock */}
      <nav aria-label="ناوبری موبایل" className="glass-float safe-b !fixed inset-x-2.5 bottom-2.5 z-30 flex items-center justify-around gap-1 rounded-[22px] p-1.5 md:hidden">
        {mobileItems.map((it) => {
          const Icon = ICONS[it.icon] ?? FileText;
          const isCur = active(it.href);
          return (
            <Link
              prefetch={false}
              key={it.href}
              href={it.href}
              aria-current={isCur ? "page" : undefined}
              className="flex min-h-[48px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1 text-[11px] font-bold text-muted transition-transform active:scale-95 aria-[current=page]:bg-[var(--brand-soft)] aria-[current=page]:text-brand"
            >
              <Icon size={20} strokeWidth={isCur ? 2.4 : 2} />
              <span className="w-full truncate text-center leading-tight">{it.label.replace("ChatGPT - ", "").replace("و نتایج", "")}</span>
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawer(true)}
          className="flex min-h-[48px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1 text-[11px] font-bold text-muted transition-transform active:scale-95"
        >
          <Menu size={20} />
          <span className="leading-tight">بیشتر</span>
        </button>
      </nav>
    </div>
  );
}
