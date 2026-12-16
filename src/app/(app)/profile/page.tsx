import { createHash } from "node:crypto";
import { desc, eq, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { Award, Clock, Flame, GraduationCap, Star } from "lucide-react";
import { db } from "@/db";
import { pointEvents, sessions, userBadges, users } from "@/db/schema";
import { requireUser, SESSION_COOKIE } from "@/lib/auth";
import { fa, formatJalali } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { BADGES, calculateLevel, getLearningStreak } from "@/lib/points";
import { ProfileForm } from "@/components/ProfileForm";
import { PageHeader, StatCard } from "@/components/ui";

export const metadata = { title: "حساب کاربری" };
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export default async function ProfilePage() {
  const user = await requireUser();
  await ensureUpgradedSchema();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const curHash = token ? sha(token) : "";

  const [[uRow], sessRows, statsRes, badges, recent, streak] = await Promise.all([
    db.select().from(users).where(eq(users.id, user.id)),
    db.select().from(sessions).where(eq(sessions.userId, user.id)).orderBy(desc(sessions.createdAt)).limit(20),
    db
      .execute<{ pts: number; exams: number; study_min: number }>(sql`
        SELECT
          coalesce((SELECT sum(points) FROM point_events WHERE user_id = ${user.id}), 0)::int AS pts,
          (SELECT count(*)::int FROM exam_attempts WHERE user_id = ${user.id} AND status IN ('submitted','graded')) AS exams,
          coalesce((SELECT sum(minutes) FROM study_logs WHERE user_id = ${user.id}), 0)::int AS study_min
      `)
      .then((r) => r.rows[0] ?? { pts: 0, exams: 0, study_min: 0 }),
    db.select().from(userBadges).where(eq(userBadges.userId, user.id)).orderBy(desc(userBadges.awardedAt)),
    db
      .select({ id: pointEvents.id, points: pointEvents.points, reason: pointEvents.reason, createdAt: pointEvents.createdAt })
      .from(pointEvents)
      .where(eq(pointEvents.userId, user.id))
      .orderBy(desc(pointEvents.createdAt))
      .limit(8),
    getLearningStreak(user.id),
  ]);

  const level = calculateLevel(statsRes.pts);

  return (
    <div className="grid gap-6">
      <PageHeader title="پروفایل و تنظیمات حساب" subtitle={`${user.email} — ${user.roleName}`} />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard label="امتیاز کل" value={statsRes.pts} hint={`سطح ${fa(level.level)}: ${level.title}`} icon={<Star size={19} />} tone="violet" />
        <StatCard label="استمرار مطالعه" value={`${fa(streak.current)} روز`} icon={<Flame size={19} />} tone="warn" />
        <StatCard label="آزمون‌های انجام‌شده" value={statsRes.exams} icon={<GraduationCap size={19} />} tone="teal" />
        <StatCard label="مجموع مطالعه (دقیقه)" value={statsRes.study_min} icon={<Clock size={19} />} tone="ok" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <ProfileForm
          name={user.name}
          grade={user.grade}
          bio={uRow?.bio ?? ""}
          avatarUrl={uRow?.avatarUrl ?? ""}
          coverUrl={uRow?.coverUrl ?? ""}
          visible={user.leaderboardVisible}
          privacy={uRow?.privacy ?? {}}
          sessions={sessRows.map((s) => ({
            id: s.id,
            current: s.tokenHash === curHash,
            createdAt: s.createdAt.toISOString(),
            expiresAt: s.expiresAt.toISOString(),
          }))}
        />

        <aside className="grid content-start gap-6">
          <section className="glass-solid grid gap-3 p-5">
            <h2 className="m-0 text-base font-extrabold">نشان‌های دریافت‌شده ({fa(badges.length)})</h2>
            {badges.length === 0 ? (
              <p className="m-0 text-xs text-muted">هنوز نشانی دریافت نکرده‌ای.</p>
            ) : (
              <div className="grid gap-2">
                {badges.map((b) => {
                  const def = BADGES.find((x) => x.key === b.badgeKey);
                  return (
                    <div key={b.badgeKey} className="glass-2 flex items-center gap-2.5 p-2.5 text-xs">
                      <Award size={16} className="flex-none text-ok" />
                      <div className="min-w-0">
                        <div className="font-bold">{def?.name ?? b.badgeKey}</div>
                        <div className="text-[11px] text-faint">{formatJalali(b.awardedAt)}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="glass-solid grid gap-3 p-5">
            <h2 className="m-0 text-base font-extrabold">سابقه فعالیت‌های اخیر</h2>
            {recent.length === 0 ? (
              <p className="m-0 text-xs text-muted">هنوز فعالیتی ثبت نشده است.</p>
            ) : (
              <div className="grid gap-2 text-xs">
                {recent.map((r) => (
                  <div key={r.id} className="glass-2 flex items-center justify-between gap-2 p-2.5">
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{r.reason || "فعالیت آموزشی"}</div>
                      <div className="text-[11px] text-faint">{formatJalali(r.createdAt, true)}</div>
                    </div>
                    <span className={`badge flex-none !text-[10.5px] ${r.points >= 0 ? "badge-ok" : "badge-danger"}`}>
                      {r.points >= 0 ? `+${fa(r.points)}` : fa(r.points)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
