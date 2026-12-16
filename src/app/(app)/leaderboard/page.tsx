import Link from "next/link";
import { sql } from "drizzle-orm";
import { Award, Crown, Flame, Medal, Sparkles, Star } from "lucide-react";
import { db } from "@/db";
import { requireUser } from "@/lib/auth";
import { gate } from "@/lib/gate";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { BADGES, calculateLevel, getLearningStreak, getMissions } from "@/lib/points";
import { fa } from "@/lib/jalali";
import { Empty, PageHeader, SectionTitle } from "@/components/ui";
import { MissionsCard } from "@/components/MissionsCard";

export const metadata = { title: "رتبه‌بندی و دستاوردها" };
const PERIODS = [["week", "هفته"], ["month", "ماه"], ["all", "همه زمان‌ها"]] as const;
const KINDS = [
  ["all", "همه"],
  ["exam", "آزمون"],
  ["assignment", "تکلیف"],
  ["lesson", "درس‌خانه"],
  ["mission", "مأموریت"],
  ["contest", "مسابقه"],
  ["manual", "فعالیت آموزشی"],
] as const;

function shortName(n: string) {
  const p = n.trim().split(/\s+/);
  return p.length > 1 ? `${p[0]} ${p[p.length - 1].slice(0, 1)}.` : p[0];
}

export default async function Leaderboard({ searchParams }: { searchParams: Promise<{ period?: string; kind?: string }> }) {
  const user = await requireUser();
  await gate("leaderboard");
  await ensureUpgradedSchema();
  const sp = await searchParams;
  const period = PERIODS.some((p) => p[0] === sp.period) ? sp.period! : "month";
  const kind = KINDS.some((k) => k[0] === sp.kind) ? sp.kind! : "all";
  const since = period === "week" ? sql`now() - interval '7 days'` : period === "month" ? sql`now() - interval '30 days'` : sql`'-infinity'::timestamptz`;
  const kindCond = kind === "all" ? sql`true` : sql`p.kind = ${kind}`;

  const [res, myBadges, totalXpRes, streak, missions] = await Promise.all([
    db.execute<{ id: string; name: string; total: number; visible: boolean }>(sql`
      select u.id, u.name, u.leaderboard_visible as visible, sum(p.points)::int as total
      from point_events p join users u on u.id = p.user_id
      where p.created_at >= ${since} and ${kindCond}
      group by u.id, u.name, u.leaderboard_visible
      order by total desc, u.name asc limit 100`),
    db.execute<{ badge_key: string }>(sql`select badge_key from user_badges where user_id = ${user.id}`),
    db.execute<{ total: number }>(sql`select coalesce(sum(points), 0)::int as total from point_events where user_id = ${user.id}`),
    getLearningStreak(user.id),
    getMissions(user.id),
  ]);

  const all = res.rows;
  const visible = all.filter((r) => r.visible).slice(0, 25);
  const myIdx = all.findIndex((r) => r.id === user.id);
  const have = new Set(myBadges.rows.map((r) => r.badge_key));
  const totalXp = Number(totalXpRes.rows[0]?.total ?? 0);
  const level = calculateLevel(totalXp);
  const link = (o: Record<string, string>) => `/leaderboard?${new URLSearchParams({ period, kind, ...o })}`;

  const tierStyle = (tier: string, unlocked: boolean) => {
    if (!unlocked) return "bg-[var(--glass-bg-2)] text-faint";
    if (tier === "gold") return "bg-[var(--warn-bg)] text-warn";
    if (tier === "cyan") return "bg-[var(--teal-soft)] text-teal";
    if (tier === "silver") return "bg-[var(--info-bg)] text-brand2";
    return "bg-[var(--ok-bg)] text-ok";
  };

  const top3 = visible.slice(0, 3);
  const rest = visible.slice(3);

  return (
    <div className="grid gap-6">
      <PageHeader
        title="رتبه‌بندی و دستاوردها"
        subtitle="فقط نام کوتاه نمایش داده می‌شود؛ می‌توانی از پروفایل خودت را از جدول پنهان کنی."
      />

      {/* Personal XP & Level Card */}
      <section className="glass-float grid gap-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-[var(--violet-soft)] text-violet">
              <Sparkles size={24} />
            </span>
            <div>
              <div className="text-lg font-extrabold">سطح {fa(level.level)}: {level.title}</div>
              <div className="text-xs text-muted">{fa(totalXp)} امتیاز کل (XP)</div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="badge badge-warn"><Flame size={14} />استمرار: {fa(streak.current)} روز</span>
            <span className="badge badge-ok"><Award size={14} />{fa(have.size)} از {fa(BADGES.length)} نشان</span>
            {myIdx >= 0 && (
              <span className="badge badge-info"><Star size={14} />رتبه بازه: {fa(myIdx + 1)}</span>
            )}
          </div>
        </div>
        <div className="grid gap-1.5">
          <div className="flex justify-between text-xs text-muted">
            <span>پیشرفت تا سطح {fa(level.level + 1)}</span>
            <span>{fa(level.currentLevelXp)} / {fa(level.nextLevelXp)} ({fa(level.pct)}٪)</span>
          </div>
          <div className="xp-track"><div className="xp-fill" style={{ width: `${Math.max(2, level.pct)}%` }} /></div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        {/* Leaderboard Column */}
        <section className="grid content-start gap-4">
          <div className="grid gap-2.5">
            <div className="chip-row">{PERIODS.map(([k, l]) => <Link prefetch={false} key={k} href={link({ period: k })} className="chip" aria-pressed={period === k}>{l}</Link>)}</div>
            <div className="chip-row">{KINDS.map(([k, l]) => <Link prefetch={false} key={k} href={link({ kind: k })} className="chip" aria-pressed={kind === k}>{l}</Link>)}</div>
          </div>

          {visible.length === 0 ? (
            <Empty title="هنوز امتیازی در این بازه ثبت نشده" text="با شرکت در آزمون‌ها، مطالعه درس‌ها و تکمیل مأموریت‌ها امتیاز بگیر." />
          ) : (
            <>
              {/* Podium */}
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                {[1, 0, 2].map((pos) => {
                  const r = top3[pos];
                  if (!r) return <div key={pos} />;
                  const isFirst = pos === 0;
                  const lv = calculateLevel(r.total);
                  return (
                    <div
                      key={r.id}
                      className={`glass flex flex-col items-center p-3 text-center sm:p-4 ${isFirst ? "border-[var(--warn)]/40 -mt-1.5" : "mt-2"} ${r.id === user.id ? "bg-[var(--brand-soft)]" : ""}`}
                    >
                      <span
                        className={`mb-2 grid h-10 w-10 place-items-center rounded-2xl ${
                          pos === 0 ? "bg-[var(--warn-bg)] text-warn" : pos === 1 ? "bg-[var(--info-bg)] text-brand2" : "bg-[var(--glass-bg-2)] text-muted"
                        }`}
                      >
                        {isFirst ? <Crown size={20} /> : <Medal size={19} />}
                      </span>
                      <div className="w-full truncate text-xs font-extrabold sm:text-sm">{shortName(r.name)}</div>
                      <div className="text-[11px] text-faint">سطح {fa(lv.level)}</div>
                      <div className="mt-1.5 text-sm font-extrabold text-brand2 sm:text-base">{fa(r.total)}</div>
                    </div>
                  );
                })}
              </div>

              {rest.length > 0 && (
                <div className="glass-solid overflow-hidden">
                  {rest.map((r, i) => (
                    <div key={r.id} className={`flex items-center gap-3 border-b border-[var(--glass-border)] px-4 py-3 last:border-0 ${r.id === user.id ? "bg-[var(--brand-soft)]" : ""}`}>
                      <span className="grid h-8 w-8 flex-none place-items-center rounded-xl bg-[var(--glass-bg-2)] text-xs font-extrabold">{fa(i + 4)}</span>
                      <span className="flex-1 font-bold text-sm">{shortName(r.name)}</span>
                      <span className="text-xs text-faint">سطح {fa(calculateLevel(r.total).level)}</span>
                      <span className="font-extrabold">{fa(r.total)}</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>

        {/* Missions Column */}
        <aside className="grid content-start gap-3">
          <SectionTitle>مأموریت‌های روزانه و چالش هفتگی</SectionTitle>
          <MissionsCard initial={missions} />
        </aside>
      </div>

      {/* Achievement Badges */}
      <section>
        <SectionTitle>نشان‌های افتخار ({fa(have.size)} / {fa(BADGES.length)})</SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {BADGES.map((b) => {
            const unlocked = have.has(b.key);
            return (
              <div key={b.key} className={`glass p-4 ${unlocked ? "" : "opacity-60"}`}>
                <div className="flex items-center gap-3">
                  <span className={`grid h-11 w-11 flex-none place-items-center rounded-2xl ${tierStyle(b.tier, unlocked)}`}>
                    <Award size={22} />
                  </span>
                  <div className="min-w-0">
                    <div className="truncate font-bold">{b.name}</div>
                    <div className="text-xs text-muted">{b.description}</div>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center justify-between">
                  {unlocked ? <span className="badge badge-ok">دریافت شده</span> : <span className="badge">قفل</span>}
                  <span className="text-[11px] text-faint">
                    {b.tier === "gold" ? "طلایی" : b.tier === "cyan" ? "الماسی" : b.tier === "silver" ? "نقره‌ای" : "برنزی"}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
