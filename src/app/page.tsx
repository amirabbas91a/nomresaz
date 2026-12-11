import Link from "next/link";
import { ArrowLeft, BookOpen, Bot, ClipboardCheck, GraduationCap, HelpCircle, Library, NotebookPen, Search, Sparkles, Trophy, Zap } from "lucide-react";
import { getCurrentUser, hasPerm } from "@/lib/auth";
import { getDisabledFeatures, getSite } from "@/lib/settings";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { HomeSections } from "@/components/HomeSections";
import { Reveal } from "@/components/Reveal";

export const dynamic = "force-dynamic";

const QUICK = [
  { href: "/lessons", label: "درس‌خانه", icon: BookOpen, f: "", pub: false },
  { href: "/notebook?tab=published", label: "نکته‌نامه‌ها", icon: NotebookPen, f: "notebook", pub: false },
  { href: "/library", label: "کتابخانه", icon: Library, f: "library", pub: false },
  { href: "/exams", label: "آزمون آنلاین", icon: GraduationCap, f: "exams", pub: false },
  { href: "/assignments", label: "تکالیف", icon: ClipboardCheck, f: "assignments", pub: false },
  { href: "/leaderboard", label: "رتبه‌بندی", icon: Trophy, f: "leaderboard", pub: false },
  { href: "/football", label: "لذت فوتبال", icon: Trophy, f: "", pub: true },
  { href: "/help", label: "راهنما", icon: HelpCircle, f: "", pub: true },
];

export default async function HomePage() {
  const [user, site, off] = await Promise.all([getCurrentUser(), getSite(), getDisabledFeatures()]);
  const canBuildNotebook = hasPerm(user, "notebooks");
  return (
    <>
      <header className="topbar-wrap sticky top-0 z-30">
        <div className="glass-float topbar mx-auto flex max-w-[1180px] items-center justify-between">
          <Link href="/" aria-label={site.siteName} className="topbar-logo flex items-center">
            <Logo name={site.siteName} />
          </Link>
          <nav className="flex items-center" aria-label="ناوبری اصلی">
            {!off.has("search") && (
              <>
                <span className="topbar-search-icon">
                  <Link href="/search" className="btn btn-ghost btn-icon" aria-label="جست‌وجو"><Search size={18} /></Link>
                </span>
                <span className="topbar-search-text">
                  <Link href="/search" className="btn btn-ghost btn-sm">جست‌وجو</Link>
                </span>
              </>
            )}
            <ThemeToggle />
            {user ? (
              <Link href="/dashboard" className="btn btn-primary btn-sm">داشبورد</Link>
            ) : (
              <>
                <Link href="/login" className="btn btn-ghost btn-sm">ورود</Link>
                <Link href="/register" className="btn btn-primary btn-sm">ثبت‌نام</Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1180px] px-4 pb-16">
        <section className="relative grid items-center gap-7 py-6 sm:py-12 md:grid-cols-[1.15fr_1fr] md:gap-10 md:py-20">
          <div>
            <span className="badge badge-info hero-badge mb-3 sm:mb-4"><Sparkles size={14} /><span className="pulse-dot">{site.tagline}</span></span>
            <h1 className="hero-title m-0 text-[1.85rem] font-extrabold leading-[1.35] sm:text-4xl md:text-[3.3rem]">{site.heroTitle}</h1>
            <p className="mb-6 mt-3 max-w-xl text-base text-muted sm:mb-7 sm:mt-4 sm:text-lg">{site.heroText}</p>
            <div className="grid grid-cols-1 gap-2.5 sm:flex sm:flex-wrap sm:gap-3">
              <Link href={user ? "/dashboard" : "/register"} className="btn btn-primary !min-h-[48px] !px-6 !text-base sm:!min-h-[50px] sm:!px-7">
                {user ? "ورود به داشبورد" : "شروع رایگان"}
                <ArrowLeft size={18} />
              </Link>
              {!off.has("library") && (
                <Link href={user ? "/library" : "/login"} className="btn !min-h-[48px] !px-6 !text-base sm:!min-h-[50px] sm:!px-7">
                  مشاهده منابع
                </Link>
              )}
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-md">
            <div className="hero-glow" aria-hidden />
            <div className="glass relative p-4 sm:p-5">
              <div className="mb-3.5 flex items-center justify-between sm:mb-4">
                <span className="font-extrabold">آزمون مرور فصل</span>
                <span className="badge badge-ok">در حال برگزاری</span>
              </div>
              <div className="grid gap-2.5">
                {["گزینه‌ی نخست", "گزینه‌ی دوم (انتخاب‌شده)", "گزینه‌ی سوم"].map((t, i) => (
                  <div key={t} className="choice hover-lift" data-selected={i === 1 ? "true" : undefined}>
                    <span className="mark">✓</span>
                    <span className="text-sm font-semibold">{t}</span>
                  </div>
                ))}
              </div>
              <div className="demo-progress mt-4 h-2 bg-[var(--glass-bg-2)]"><i style={{ width: "66%" }} /></div>
              <p className="m-0 mt-2 text-xs text-faint">نمونه‌ی نمایشی از محیط آزمون</p>
            </div>
            {/* Mobile inline highlight badges — zero screen overflow */}
            <div className="mt-3 grid grid-cols-2 gap-2 sm:hidden">
              <div className="glass flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold">
                <Bot size={15} className="flex-none text-brand" />
                <span className="truncate">دستیار هوشمند مدیریت</span>
              </div>
              <div className="glass flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold">
                <Zap size={15} className="flex-none text-[var(--teal)]" />
                <span className="truncate">تحلیل لحظه‌ای</span>
              </div>
            </div>
            {/* Desktop floating badges */}
            <div className="glass-float hero-float absolute -bottom-5 -start-4 z-20 hidden items-center gap-2 px-4 py-2.5 sm:flex">
              <Bot size={18} className="text-brand" />
              <span className="text-sm font-bold">دستیار هوشمند مدیریت</span>
            </div>
            <div className="glass-float hero-float-2 absolute -top-4 -end-3 z-20 hidden items-center gap-2 px-4 py-2.5 sm:flex">
              <Zap size={18} className="text-[var(--teal)]" />
              <span className="text-sm font-bold">تحلیل لحظه‌ای</span>
            </div>
          </div>
        </section>

        <section className="mb-10 grid grid-cols-2 gap-2.5 sm:mb-14 sm:gap-3.5 md:grid-cols-4" aria-label="دسترسی سریع">
          {QUICK.filter((q) => !q.f || !off.has(q.f)).map((q, i) => {
            const isNb = q.f === "notebook";
            const href = isNb && canBuildNotebook ? "/notebook" : q.href;
            const label = isNb && canBuildNotebook ? "نکته‌نامه‌ساز" : q.label;
            return (
              <Reveal key={q.href} delay={i * 0.04}>
                <Link prefetch={false} href={user || q.pub ? href : "/login"} className="glass card-hover flex flex-col items-center gap-2 p-3.5 text-center sm:p-5">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[var(--brand-soft)] text-brand sm:h-12 sm:w-12"><q.icon size={22} /></span>
                  <span className="text-xs font-bold sm:text-sm">{label}</span>
                </Link>
              </Reveal>
            );
          })}
        </section>

        <HomeSections user={user} off={off} />
      </main>

      <footer className="border-t border-[var(--glass-border)] py-7 sm:py-8">
        <div className="mx-auto flex max-w-[1180px] flex-col items-center justify-between gap-3 px-4 text-center text-sm text-muted sm:flex-row sm:text-start">
          <Logo name={site.siteName} compact />
          <span>{site.siteName} — {site.tagline}</span>
          <a href="https://ble.ir/moaalem2" target="_blank" rel="noopener noreferrer" className="font-bold text-brand">کانال بله @moaalem2</a>
        </div>
      </footer>
    </>
  );
}
