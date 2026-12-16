import Link from "next/link";
import { sql } from "drizzle-orm";
import { ArrowLeft, BookOpen, Bot, ClipboardCheck, GraduationCap, HelpCircle, Library, NotebookPen, Search, Target, Trophy } from "lucide-react";
import { db } from "@/db";
import { getCurrentUser, hasPerm } from "@/lib/auth";
import { fa } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getDisabledFeatures, getSite } from "@/lib/settings";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { HomeSections } from "@/components/HomeSections";
import { HeroShowcase } from "@/components/HeroShowcase";

export const dynamic = "force-dynamic";

const QUICK = [
  { href: "/lessons", label: "درس‌خانه", desc: "درس‌نامه‌های ساختاریافته و تمرکز مطالعه", icon: BookOpen, f: "", pub: false },
  { href: "/exams", label: "آزمون آنلاین", desc: "تصحیح خودکار و تحلیل عملکرد", icon: GraduationCap, f: "exams", pub: false },
  { href: "/library", label: "کتابخانه", desc: "جزوه، PDF و نمونه سؤال", icon: Library, f: "library", pub: false },
  { href: "/assignments", label: "تکالیف", desc: "تحویل آنلاین و بازخورد معلم", icon: ClipboardCheck, f: "assignments", pub: false },
  { href: "/planner", label: "برنامه مطالعاتی", desc: "اهداف روزانه و تایمر تمرکز", icon: Target, f: "", pub: false },
  { href: "/tutor", label: "دستیار هوشمند", desc: "رفع اشکال مرحله‌به‌مرحله درسی", icon: Bot, f: "ai", pub: false },
  { href: "/notebook?tab=published", label: "نکته‌نامه‌ها", desc: "نکته‌نامه‌های منتشرشده درسی", icon: NotebookPen, f: "notebook", pub: false },
  { href: "/football", label: "لذت فوتبال", desc: "اخبار، جدول لیگ و نتایج مسابقات", icon: Trophy, f: "", pub: true },
  { href: "/help", label: "راهنما", desc: "آموزش استفاده از بخش‌های سایت", icon: HelpCircle, f: "", pub: true },
];

export default async function HomePage() {
  await ensureUpgradedSchema();
  const [user, site, off, countsRes] = await Promise.all([
    getCurrentUser(),
    getSite(),
    getDisabledFeatures(),
    db
      .execute<{ subjects: number; lessons: number; resources: number; exams: number }>(sql`
        SELECT
          (SELECT count(*)::int FROM subjects WHERE active = true) AS subjects,
          (SELECT count(*)::int FROM lessons WHERE status = 'published') AS lessons,
          (SELECT count(*)::int FROM resources WHERE status = 'published') AS resources,
          (SELECT count(*)::int FROM exams WHERE status = 'published') AS exams
      `)
      .then((r) => r.rows[0] ?? { subjects: 0, lessons: 0, resources: 0, exams: 0 })
      .catch(() => ({ subjects: 0, lessons: 0, resources: 0, exams: 0 })),
  ]);

  const canBuildNotebook = hasPerm(user, "notebooks");
  const liveStats = [
    { label: "درس فعال", value: countsRes.subjects },
    { label: "درس‌نامه منتشرشده", value: countsRes.lessons },
    { label: "منبع کتابخانه", value: countsRes.resources },
    { label: "آزمون آنلاین", value: countsRes.exams },
  ].filter((s) => s.value > 0);

  return (
    <>
      <header className="topbar-wrap sticky top-0 z-30">
        <div className="glass-float topbar mx-auto flex max-w-[1200px] items-center justify-between">
          <Link href="/" aria-label={site.siteName} className="topbar-logo flex items-center">
            <Logo name={site.siteName} />
          </Link>
          <div className="hidden items-center gap-1 lg:flex">
            <Link prefetch={false} href={user ? "/lessons" : "/login"} className="btn btn-ghost btn-sm">درس‌خانه</Link>
            {!off.has("library") && <Link prefetch={false} href={user ? "/library" : "/login"} className="btn btn-ghost btn-sm">کتابخانه</Link>}
            {!off.has("exams") && <Link prefetch={false} href={user ? "/exams" : "/login"} className="btn btn-ghost btn-sm">آزمون‌ها</Link>}
            <Link prefetch={false} href="/football" className="btn btn-ghost btn-sm">لذت فوتبال</Link>
            <Link prefetch={false} href="/help" className="btn btn-ghost btn-sm">راهنما</Link>
          </div>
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

      <main id="main-content" className="mx-auto max-w-[1200px] px-4 pb-16 sm:px-5">
        <section className="relative grid items-center gap-9 py-8 sm:py-14 lg:grid-cols-[1.15fr_1fr] lg:gap-12 lg:py-20">
          <div className="fade-up">
            <p className="m-0 mb-3 text-xs font-bold text-teal sm:text-sm">{site.tagline}</p>
            <h1 className="m-0 text-[2rem] font-extrabold leading-[1.28] tracking-tight text-ink sm:text-4xl lg:text-[3.25rem]">
              {site.heroTitle}
            </h1>
            <p className="mb-7 mt-4 max-w-[54ch] text-base leading-8 text-muted sm:text-lg">
              {site.heroText}
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:flex sm:flex-wrap sm:gap-3">
              <Link href={user ? "/dashboard" : "/register"} className="btn btn-primary !min-h-[48px] !px-6 !text-[15px]">
                {user ? "ورود به داشبورد" : "ساخت حساب رایگان"}
                <ArrowLeft size={18} />
              </Link>
              {!off.has("library") && (
                <Link href={user ? "/library" : "/login"} className="btn !min-h-[48px] !px-6 !text-[15px]">
                  ورود به منابع درسی
                </Link>
              )}
            </div>

            {liveStats.length > 0 && (
              <dl className="mt-8 grid grid-cols-2 gap-4 border-t border-[var(--glass-border)] pt-5 sm:flex sm:flex-wrap sm:gap-8">
                {liveStats.map((s) => (
                  <div key={s.label}>
                    <dt className="text-xs text-faint">{s.label}</dt>
                    <dd className="m-0 text-xl font-extrabold text-ink sm:text-2xl">{fa(s.value)}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          <HeroShowcase />
        </section>

        <section className="mb-12 sm:mb-16" aria-label="امکانات پلتفرم">
          <div className="mb-4 flex items-end justify-between gap-2">
            <h2 className="m-0 text-lg font-extrabold sm:text-xl">همه ابزارهای یادگیری در یک فضا</h2>
            {!user && <Link href="/register" className="text-xs font-bold text-brand2 sm:text-sm">شروع کنید</Link>}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-3">
            {QUICK.filter((q) => !q.f || !off.has(q.f)).map((q) => {
              const isNb = q.f === "notebook";
              const href = isNb && canBuildNotebook ? "/notebook" : q.href;
              const label = isNb && canBuildNotebook ? "نکته‌نامه‌ساز" : q.label;
              return (
                <Link
                  prefetch={false}
                  key={q.href}
                  href={user || q.pub ? href : "/login"}
                  className="glass card-hover flex items-start gap-3 p-4 sm:p-5"
                >
                  <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-[var(--brand-soft)] text-brand2 sm:h-11 sm:w-11">
                    <q.icon size={20} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold sm:text-[15px]">{label}</div>
                    <p className="m-0 mt-0.5 hidden text-xs leading-6 text-muted sm:block">{q.desc}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        <HomeSections user={user} off={off} />
      </main>

      <footer className="border-t border-[var(--glass-border)] py-8">
        <div className="mx-auto flex max-w-[1200px] flex-col items-center justify-between gap-4 px-4 text-center text-sm text-muted sm:flex-row sm:px-5 sm:text-start">
          <div className="flex items-center gap-3">
            <Logo name={site.siteName} compact />
            <div>
              <div className="font-bold text-ink">{site.siteName}</div>
              <div className="text-xs text-faint">{site.tagline}</div>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 text-xs sm:text-sm">
            <Link href="/help" className="hover:text-ink">راهنما</Link>
            <Link href="/football" className="hover:text-ink">لذت فوتبال</Link>
            <a href="https://ble.ir/moaalem2" target="_blank" rel="noopener noreferrer" className="font-bold text-brand2">
              کانال بله @moaalem2
            </a>
          </div>
        </div>
      </footer>
    </>
  );
}
