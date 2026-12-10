import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { BookOpen, ClipboardList, FileText, GraduationCap, HardDrive, HelpCircle, Library, ScrollText, Trophy, Users } from "lucide-react";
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
  r_n: number;
  e_n: number;
  s_n: number;
  a_n: number;
  n_n: number;
  pending: number;
  l_n: number;
  h_n: number;
  f_n: number;
  p_n: number;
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
        (SELECT count(*)::int FROM resources) AS r_n,
        (SELECT count(*)::int FROM exams WHERE status = 'published') AS e_n,
        (SELECT count(*)::int FROM surveys WHERE status = 'published') AS s_n,
        (SELECT count(*)::int FROM assignments WHERE status = 'active') AS a_n,
        (SELECT count(*)::int FROM notebooks) AS n_n,
        (SELECT count(*)::int FROM notebooks WHERE status = 'pending') AS pending,
        (SELECT count(*)::int FROM lessons) AS l_n,
        (SELECT count(*)::int FROM help_guides) AS h_n,
        (SELECT count(*)::int FROM football_items) AS f_n,
        (SELECT count(*)::int FROM pages) AS p_n,
        (SELECT coalesce(sum(size), 0)::bigint FROM files) AS bytes,
        ${canAudit ? sql`(SELECT count(*)::int FROM audit_logs WHERE result <> 'ok' AND created_at > now() - interval '7 days')` : sql`0`} AS failed
    `),
    canAudit ? db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(7) : Promise.resolve([]),
    canServices ? getServices() : Promise.resolve([]),
    db.select({ d: examAttempts.startedAt }).from(examAttempts).where(sql`${examAttempts.startedAt} > now() - interval '8 days'`),
  ]);

  const c = countsRes.rows[0] ?? { u_n: 0, r_n: 0, e_n: 0, s_n: 0, a_n: 0, n_n: 0, pending: 0, l_n: 0, h_n: 0, f_n: 0, p_n: 0, bytes: 0, failed: 0 };
  const storageMb = Math.round(Number(c.bytes ?? 0) / (1024 * 1024));

  const days = Array.from({ length: 7 }, (_, i) => new Date(now.getTime() - (6 - i) * 86400_000));
  const chart = days.map((d) => {
    const j = toJalali(d);
    const value = attemptRows.filter((r) => { const x = toJalali(r.d); return x.jy === j.jy && x.jm === j.jm && x.jd === j.jd; }).length;
    return { label: fa(j.jd), value };
  });

  return (
    <>
      <PageHeader title="میز کار مدیریت" subtitle="آمار زنده از پایگاه داده — بدون داده ساختگی" />
      {sp.denied && <div className="badge badge-danger mb-4 !rounded-xl !px-3 !py-2">به آن بخش دسترسی ندارید.</div>}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="کاربران" value={c.u_n} icon={<Users size={20} />} />
        <StatCard label="درس‌نامه‌ها" value={c.l_n} icon={<BookOpen size={20} />} tone="teal" />
        <StatCard label="راهنما و ویدئوها" value={c.h_n} icon={<HelpCircle size={20} />} />
        <StatCard label="منابع کتابخانه" value={c.r_n} icon={<Library size={20} />} tone="teal" />
        <StatCard label="آزمون‌های فعال" value={c.e_n} icon={<GraduationCap size={20} />} />
        <StatCard label="نظرسنجی‌های فعال" value={c.s_n} icon={<ScrollText size={20} />} tone="warn" />
        <StatCard label="تکالیف فعال" value={c.a_n} icon={<ClipboardList size={20} />} tone="ok" />
        <StatCard label="نکته‌نامه‌ها" value={c.n_n} hint={c.pending ? `${fa(c.pending)} مورد در انتظار تأیید` : undefined} icon={<FileText size={20} />} tone="teal" />
        <StatCard label="لذت فوتبال" value={c.f_n} icon={<Trophy size={20} />} />
        <StatCard label="صفحه‌ها" value={c.p_n} icon={<FileText size={20} />} />
        <StatCard label="فضای ذخیره‌سازی (MB)" value={storageMb} icon={<HardDrive size={20} />} tone="teal" />
        <StatCard label="رویدادهای ناموفق (۷ روز)" value={c.failed} icon={<BookOpen size={20} />} tone="warn" />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <section className="glass card-hover p-4 sm:p-5">
          <SectionTitle>شروع آزمون در ۷ روز گذشته</SectionTitle>
          {chart.every((d) => d.value === 0) ? <Empty title="داده‌ای ثبت نشده" text="هنوز آزمونی شروع نشده است." /> : <BarChart data={chart} />}
        </section>
        {services.length > 0 && (
          <section className="glass card-hover p-4 sm:p-5">
            <SectionTitle right={<Link href="/admin/features" className="text-sm font-bold text-brand">مرکز قابلیت‌ها</Link>}>وضعیت سرویس‌ها</SectionTitle>
            <ul className="m-0 grid list-none gap-3 p-0">
              {services.map((s) => (
                <li key={s.key} className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold">{s.label}</div>
                    <div className="text-xs text-muted">{s.detail}</div>
                  </div>
                  <span className={`${SERVICE_STATE_LABEL[s.state].cls} flex-none`}>{SERVICE_STATE_LABEL[s.state].label}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      {logs.length > 0 && (
        <section className="mt-8">
          <SectionTitle right={<Link href="/admin/audit" className="text-sm font-bold text-brand">همه رویدادها</Link>}>فعالیت‌های اخیر</SectionTitle>
          <div className="glass-solid tbl-wrap hidden md:block">
            <table className="tbl">
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td className="font-semibold">{l.userName ?? "سیستم"}</td>
                    <td className="ltr text-end">{l.action}</td>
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
    </>
  );
}
