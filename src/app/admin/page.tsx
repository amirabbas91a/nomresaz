import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import {
  Activity, BookOpen, Bot, ClipboardList, Clock, FileText, GraduationCap, HardDrive,
  Inbox, Library, Megaphone, ShieldAlert, Users,
} from "lucide-react";
import { db } from "@/db";
import { auditLogs, examAttempts } from "@/db/schema";
import { hasPerm, requireAdminPage } from "@/lib/auth";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getServices, SERVICE_STATE_LABEL } from "@/lib/services";
import { fa, formatJalali, toJalali } from "@/lib/jalali";
import { BarChart, Empty, PageHeader, SectionTitle, StatCard } from "@/components/ui";

export const metadata = { title: "داشبورد مدیریت" };

type CountsRow = {
  u_n: number;
  u_active_7d: number;
  r_n: number;
  e_n: number;
  a_n: number;
  l_n: number;
  n_n: number;
  pending_nb: number;
  pending_sub: number;
  study_min_7d: number;
  bytes: string | number;
  failed: number;
};

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const user = await requireAdminPage();
  await ensureUpgradedSchema();
  const sp = await searchParams;
  const now = new Date();
  const canAudit = hasPerm(user, "audit");
  const canServices = hasPerm(user, "settings") || hasPerm(user, "ai");

  const [countsRes, logs, services, attemptRows] = await Promise.all([
    db.execute<CountsRow>(sql`
      SELECT
        (SELECT count(*)::int FROM users) AS u_n,
        (SELECT count(*)::int FROM users WHERE role_key = 'student' AND last_login_at > now() - interval '7 days') AS u_active_7d,
        (SELECT count(*)::int FROM resources) AS r_n,
        (SELECT count(*)::int FROM exams WHERE status = 'published') AS e_n,
        (SELECT count(*)::int FROM assignments WHERE status = 'active') AS a_n,
        (SELECT count(*)::int FROM lessons) AS l_n,
        (SELECT count(*)::int FROM notebooks) AS n_n,
        (SELECT count(*)::int FROM notebooks WHERE status = 'pending') AS pending_nb,
        (SELECT count(*)::int FROM assignment_submissions WHERE status = 'submitted') AS pending_sub,
        coalesce((SELECT sum(minutes) FROM study_logs WHERE created_at > now() - interval '7 days'), 0)::int AS study_min_7d,
        (SELECT coalesce(sum(size), 0)::bigint FROM files) AS bytes,
        ${canAudit ? sql`(SELECT count(*)::int FROM audit_logs WHERE result <> 'ok' AND created_at > now() - interval '7 days')` : sql`0`} AS failed
    `),
    canAudit ? db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(7) : Promise.resolve([]),
    canServices ? getServices() : Promise.resolve([]),
    db.select({ d: examAttempts.startedAt }).from(examAttempts).where(sql`${examAttempts.startedAt} > now() - interval '8 days'`),
  ]);

  const c = countsRes.rows[0] ?? {
    u_n: 0, u_active_7d: 0, r_n: 0, e_n: 0, a_n: 0, l_n: 0, n_n: 0,
    pending_nb: 0, pending_sub: 0, study_min_7d: 0, bytes: 0, failed: 0,
  };
  const storageMb = Math.round(Number(c.bytes ?? 0) / (1024 * 1024));
  const studyHours = Math.round((c.study_min_7d / 60) * 10) / 10;

  const days = Array.from({ length: 7 }, (_, i) => new Date(now.getTime() - (6 - i) * 86400_000));
  const chart = days.map((d) => {
    const j = toJalali(d);
    const value = attemptRows.filter((r) => { const x = toJalali(r.d); return x.jy === j.jy && x.jm === j.jm && x.jd === j.jd; }).length;
    return { label: fa(j.jd), value };
  });

  const quickActions = [
    { href: "/admin/lessons", label: "مدیریت درس‌خانه", icon: BookOpen, show: hasPerm(user, "lessons") },
    { href: "/admin/exams", label: "آزمون‌ها", icon: GraduationCap, show: hasPerm(user, "exams") },
    { href: "/admin/submissions", label: `تحویل تکالیف (${fa(c.pending_sub)})`, icon: Inbox, show: hasPerm(user, "assignments") },
    { href: "/admin/announcements", label: "اطلاعیه‌ها", icon: Megaphone, show: hasPerm(user, "announcements") },
    { href: "/admin/library", label: "کتابخانه", icon: Library, show: hasPerm(user, "library") },
    { href: "/admin/bale", label: "ربات بله", icon: Bot, show: hasPerm(user, "settings") },
  ].filter((q) => q.show);

  return (
    <div className="grid gap-6">
      <PageHeader
        title={`مرکز کنترل ${user.roleName}`}
        subtitle="آمار زنده از پایگاه داده — بدون داده ساختگی"
      />
      {sp.denied && <div className="badge badge-danger !rounded-xl !px-3.5 !py-2">به آن بخش دسترسی ندارید.</div>}

      {/* Quick Actions */}
      {quickActions.length > 0 && (
        <div className="chip-row">
          {quickActions.map((q) => (
            <Link key={q.href} href={q.href} className="btn btn-sm">
              <q.icon size={15} className="text-brand2" />
              {q.label}
            </Link>
          ))}
        </div>
      )}

      {/* Primary KPIs */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="کل کاربران" value={c.u_n} icon={<Users size={19} />} />
        <StatCard label="دانش‌آموزان فعال (۷ روز)" value={c.u_active_7d} icon={<Activity size={19} />} tone="teal" />
        <StatCard label="تکالیف در انتظار بررسی" value={c.pending_sub} icon={<Inbox size={19} />} tone={c.pending_sub > 0 ? "warn" : "ok"} />
        <StatCard label="مطالعه ثبت‌شده (۷ روز)" value={`${fa(studyHours)} ساعت`} hint={`${fa(c.study_min_7d)} دقیقه`} icon={<Clock size={19} />} tone="violet" />
      </section>

      {/* Secondary Content & System KPIs */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <StatCard label="درس‌نامه‌ها" value={c.l_n} icon={<BookOpen size={16} />} />
        <StatCard label="منابع کتابخانه" value={c.r_n} icon={<Library size={16} />} tone="teal" />
        <StatCard label="آزمون‌های فعال" value={c.e_n} icon={<GraduationCap size={16} />} />
        <StatCard label="تکالیف فعال" value={c.a_n} icon={<ClipboardList size={16} />} tone="ok" />
        <StatCard label="نکته‌نامه‌ها" value={c.n_n} hint={c.pending_nb ? `${fa(c.pending_nb)} در انتظار` : undefined} icon={<FileText size={16} />} tone="violet" />
        <StatCard label="فضای فایل (MB)" value={storageMb} icon={<HardDrive size={16} />} tone="teal" />
      </section>

      {/* Chart + Services */}
      <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
        <section className="glass p-4 sm:p-5">
          <SectionTitle>شروع آزمون در ۷ روز گذشته</SectionTitle>
          {chart.every((d) => d.value === 0) ? (
            <Empty title="داده‌ای ثبت نشده" text="هنوز آزمونی در ۷ روز اخیر شروع نشده است." />
          ) : (
            <BarChart data={chart} unit="آزمون" />
          )}
        </section>

        {services.length > 0 && (
          <section className="glass p-4 sm:p-5">
            <SectionTitle right={<Link href="/admin/features" className="text-xs font-bold text-brand2 sm:text-sm">مرکز قابلیت‌ها</Link>}>
              وضعیت سرویس‌ها
            </SectionTitle>
            <ul className="m-0 grid list-none gap-3 p-0">
              {services.map((s) => (
                <li key={s.key} className="glass-2 flex items-start justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold">{s.label}</div>
                    <div className="text-xs text-muted">{s.detail}</div>
                  </div>
                  <span className={`${SERVICE_STATE_LABEL[s.state].cls} flex-none`}>{SERVICE_STATE_LABEL[s.state].label}</span>
                </li>
              ))}
            </ul>
            {canAudit && c.failed > 0 && (
              <Link href="/admin/audit" className="mt-3 flex items-center gap-2 rounded-xl bg-[var(--warn-bg)] px-3 py-2 text-xs font-bold text-warn">
                <ShieldAlert size={15} />
                {fa(c.failed)} رویداد ناموفق یا ردشده در ۷ روز اخیر
              </Link>
            )}
          </section>
        )}
      </div>

      {/* Audit Logs */}
      {logs.length > 0 && (
        <section>
          <SectionTitle right={<Link href="/admin/audit" className="text-xs font-bold text-brand2 sm:text-sm">همه رویدادها</Link>}>
            فعالیت‌های اخیر مدیریتی
          </SectionTitle>
          <div className="glass-solid tbl-wrap hidden md:block">
            <table className="tbl">
              <thead>
                <tr><th>کاربر</th><th>رویداد</th><th>وضعیت</th><th>زمان</th></tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="font-semibold">{l.userName ?? "سیستم"}</td>
                    <td className="ltr text-end text-xs text-muted">{l.action}</td>
                    <td><span className={l.result === "ok" ? "badge badge-ok" : "badge badge-danger"}>{l.result === "ok" ? "موفق" : l.result === "denied" ? "ردشده" : "ناموفق"}</span></td>
                    <td className="text-xs text-muted">{formatJalali(l.createdAt, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid gap-2 md:hidden">
            {logs.map((l) => (
              <div key={l.id} className="glass-solid flex items-center justify-between gap-2 p-3.5 text-sm">
                <div className="min-w-0">
                  <div className="truncate font-bold">{l.userName ?? "سیستم"}</div>
                  <div className="ltr truncate text-xs text-muted">{l.action}</div>
                </div>
                <div className="flex flex-none flex-col items-end gap-1">
                  <span className={l.result === "ok" ? "badge badge-ok" : "badge badge-danger"}>{l.result === "ok" ? "موفق" : l.result === "denied" ? "ردشده" : "ناموفق"}</span>
                  <span className="text-[11px] text-faint">{formatJalali(l.createdAt, true)}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
