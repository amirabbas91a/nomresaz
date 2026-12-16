import Link from "next/link";
import { sql } from "drizzle-orm";
import {
  ArrowLeft, BookOpen, Bot, ClipboardCheck, GraduationCap, HelpCircle, Library, NotebookPen, Sparkles, Target, Trophy,
} from "lucide-react";
import { db } from "@/db";
import { getCurrentUser, hasPerm } from "@/lib/auth";
import { fa } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getDisabledFeatures, getSite } from "@/lib/settings";
import { Logo } from "@/components/Logo";
import { HomeSections } from "@/components/HomeSections";
import { HeroShowcase } from "@/components/HeroShowcase";
import { LandingTopbar } from "@/components/LandingTopbar";

export const dynamic = "force-dynamic";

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

  const flagship = [
    {
      href: "/lessons",
      label: "درس‌خانه هوشمند",
      desc: "درس‌نامه‌های ساختاریافته، فهرست مطالب، فرمول‌ها و ذخیره پیشرفت مطالعه.",
      icon: BookOpen,
      tone: "text-brand2 bg-[var(--brand-soft)]",
      f: "",
      pub: false,
    },
    {
      href: "/exams",
      label: "آزمون آنلاین و تحلیل",
      desc: "تایمر دقیق، نشان‌گذاری سؤال‌ها، تصحیح خودکار و نمودار عملکرد.",
      icon: GraduationCap,
      tone: "text-teal bg-[var(--teal-soft)]",
      f: "exams",
      pub: false,
    },
    {
      href: "/planner",
      label: "برنامه‌ریز مطالعاتی",
      desc: "برنامه روزانه و هفتگی شمسی، تایمر تمرکز و پیگیری هدف مطالعه.",
      icon: Target,
      tone: "text-violet bg-[var(--violet-soft)]",
      f: "",
      pub: false,
    },
  ].filter((q) => !q.f || !off.has(q.f));

  const secondary = [
    { href: "/library", label: "کتابخانه منابع", desc: "PDF، جزوه و نمونه سؤال", icon: Library, f: "library", pub: false },
    { href: "/assignments", label: "تکالیف", desc: "ارسال پاسخ و بازخورد معلم", icon: ClipboardCheck, f: "assignments", pub: false },
    { href: "/tutor", label: "دستیار هوشمند", desc: "رفع اشکال مرحله‌به‌مرحله", icon: Bot, f: "ai", pub: false },
    { href: canBuildNotebook ? "/notebook" : "/notebook?tab=published", label: canBuildNotebook ? "نکته‌نامه‌ساز" : "نکته‌نامه‌ها", desc: "جزوه‌های منتخب درسی", icon: NotebookPen, f: "notebook", pub: false },
    { href: "/football", label: "لذت فوتبال", desc: "اخبار، جدول لیگ و نتایج", icon: Trophy, f: "", pub: true },
    { href: "/help", label: "راهنما و آموزش", desc: "آشنایی با امکانات سایت", icon: HelpCircle, f: "", pub: true },
  ].filter((q) => !q.f || !off.has(q.f));

  const liveStats = [
    { label: "درس فعال", value: countsRes.subjects },
    { label: "درس‌نامه", value: countsRes.lessons },
    { label: "منبع درسی", value: countsRes.resources },
    { label: "آزمون", value: countsRes.exams },
  ].filter((s) => s.value > 0);

  return (
    <>
      <LandingTopbar
        siteName={site.siteName}
        loggedIn={!!user}
        hideLibrary={off.has("library")}
        hideExams={off.has("exams")}
        hideSearch={off.has("search")}
      />

      <main id="main-content" className="mx-auto max-w-[1200px] px-4 pb-16 sm:px-5">
        <section className="relative grid items-center gap-7 py-6 sm:py-12 lg:grid-cols-[1.12fr_1fr] lg:gap-12 lg:py-20">
          <div className="fade-up">
            <span className="badge badge-info mb-3.5 inline-flex items-center gap-1.5 !px-3 !py-1 text-xs">
              <Sparkles size={13} />
              {site.tagline}
            </span>
            <h1 className="m-0 text-[1.9rem] font-extrabold leading-[1.26] tracking-tight text-ink sm:text-[2.6rem] lg:text-[3.35rem]">
              {site.heroTitle}
            </h1>
            <p className="mb-5 mt-3.5 max-w-[54ch] text-sm leading-8 text-muted sm:mb-7 sm:mt-4 sm:text-[17px]">
              {site.heroText}
            </p>
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <Link href={user ? "/dashboard" : "/register"} className="btn btn-primary !min-h-[44px] flex-1 !px-5 text-sm sm:flex-none sm:!min-h-[48px] sm:!px-6 sm:!text-[15px]">
                {user ? "ورود به داشبورد" : "ساخت حساب رایگان"}
                <ArrowLeft size={17} />
              </Link>
              {!off.has("library") && (
                <Link href={user ? "/library" : "/login"} className="btn !min-h-[44px] flex-1 !px-4 text-sm sm:flex-none sm:!min-h-[48px] sm:!px-6 sm:!text-[15px]">
                  ورود به منابع
                </Link>
              )}
            </div>

            {liveStats.length > 0 && (
              <dl className="glass-2 mt-6 grid grid-cols-3 gap-2 p-3 sm:mt-8 sm:inline-grid sm:grid-flow-col sm:gap-6 sm:px-5 sm:py-3.5">
                {liveStats.slice(0, 3).map((s) => (
                  <div key={s.label} className="text-center sm:text-start">
                    <dd className="m-0 text-lg font-extrabold text-ink sm:text-xl">{fa(s.value)}</dd>
                    <dt className="text-[11px] text-faint sm:text-xs">{s.label}</dt>
                  </div>
                ))}
              </dl>
            )}
          </div>

          <HeroShowcase />
        </section>

        {/* Hierarchical Bento Feature Grid */}
        <section className="mb-12 grid gap-4 sm:mb-16" aria-label="امکانات پلتفرم">
          <div className="flex items-end justify-between gap-2">
            <div>
              <h2 className="m-0 text-lg font-extrabold sm:text-xl">همه ابزارهای یادگیری در یک فضا</h2>
              <p className="m-0 mt-0.5 text-xs text-muted sm:text-sm">طراحی‌شده برای مطالعه متمرکز، سنجش دقیق و پیشرفت روزانه</p>
            </div>
            {!user && <Link href="/register" className="text-xs font-bold text-brand2 sm:text-sm">شروع رایگان</Link>}
          </div>

          {/* Flagship 3-column tier */}
          <div className="grid gap-3.5 sm:grid-cols-3">
            {flagship.map((item) => (
              <Link
                prefetch={false}
                key={item.href}
                href={user || item.pub ? item.href : "/login"}
                className="glass card-hover group flex flex-col justify-between gap-4 p-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className={`grid h-11 w-11 flex-none place-items-center rounded-2xl ${item.tone}`}>
                    <item.icon size={21} />
                  </span>
                  <ArrowLeft size={16} className="text-faint transition-transform group-hover:-translate-x-1 group-hover:text-ink" />
                </div>
                <div>
                  <h3 className="m-0 text-base font-extrabold">{item.label}</h3>
                  <p className="m-0 mt-1 text-xs leading-6 text-muted sm:text-sm">{item.desc}</p>
                </div>
              </Link>
            ))}
          </div>

          {/* Secondary balanced tier (zero orphan slots on mobile 2-col & desktop 3-col) */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            {secondary.map((item, idx) => {
              const spanMobile = idx === 0 && secondary.length % 2 === 1 ? "col-span-2 lg:col-span-1" : "";
              const spanDesktop = idx === 0 && secondary.length % 3 === 2 ? "lg:col-span-2" : "";
              return (
                <Link
                  prefetch={false}
                  key={item.href}
                  href={user || item.pub ? item.href : "/login"}
                  className={`glass card-hover flex items-center gap-3 p-3.5 sm:p-4 ${spanMobile} ${spanDesktop}`}
                >
                  <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-white/[0.06] text-brand2">
                    <item.icon size={19} />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-extrabold sm:text-sm">{item.label}</div>
                    <div className="hidden truncate text-xs text-muted sm:block">{item.desc}</div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        <HomeSections user={user} off={off} />
      </main>

      <footer className="border-t border-[var(--glass-border)] bg-white/[0.015] py-10">
        <div className="mx-auto grid max-w-[1200px] gap-8 px-4 sm:grid-cols-[1.4fr_1fr_1fr] sm:px-5">
          <div className="grid content-start gap-2.5">
            <Logo name={site.siteName} compact />
            <p className="m-0 max-w-sm text-xs leading-7 text-muted sm:text-sm">
              {site.siteName} — {site.tagline}. پلتفرم هوشمند یادگیری، آزمون، برنامه‌ریزی و منابع درسی.
            </p>
          </div>
          <div className="grid content-start gap-2 text-xs sm:text-sm">
            <div className="font-extrabold text-ink">بخش‌های اصلی</div>
            <Link href={user ? "/lessons" : "/login"} className="text-muted hover:text-ink">درس‌خانه</Link>
            <Link href={user ? "/exams" : "/login"} className="text-muted hover:text-ink">آزمون‌های آنلاین</Link>
            <Link href={user ? "/planner" : "/login"} className="text-muted hover:text-ink">برنامه‌ریز مطالعاتی</Link>
          </div>
          <div className="grid content-start gap-2 text-xs sm:text-sm">
            <div className="font-extrabold text-ink">ارتباط و راهنما</div>
            <Link href="/help" className="text-muted hover:text-ink">مرکز راهنما</Link>
            <Link href="/football" className="text-muted hover:text-ink">لذت فوتبال</Link>
            <a href="https://ble.ir/moaalem2" target="_blank" rel="noopener noreferrer" className="font-bold text-brand2">
              کانال بله <span dir="ltr" className="inline-block font-mono">@moaalem2</span>
            </a>
          </div>
        </div>
      </footer>
    </>
  );
}
