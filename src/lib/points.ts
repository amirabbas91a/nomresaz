import "server-only";
import { and, count, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  assignmentDone,
  contestEntries,
  examAttempts,
  lessonProgress,
  notes,
  pointEvents,
  studyLogs,
  studyTasks,
  userBadges,
} from "@/db/schema";
import { toJalali, todayJalaliString } from "./jalali";

export type BadgeDef = {
  key: string;
  name: string;
  description: string;
  tier: "bronze" | "silver" | "gold" | "cyan";
};

export const BADGES: BadgeDef[] = [
  { key: "first_exam", name: "شروع‌کننده آزمون", description: "نخستین آزمون خود را به پایان رساندید.", tier: "bronze" },
  { key: "five_exams", name: "استاد تمرین", description: "پنج آزمون را با موفقیت کامل کردید.", tier: "silver" },
  { key: "high_score", name: "قهرمان آزمون", description: "در یک آزمون حداقل ۹۰٪ نمره گرفتید.", tier: "gold" },
  { key: "perfect_score", name: "نمره کامل", description: "در یک آزمون ۱۰۰٪ نمره را کسب کردید.", tier: "cyan" },
  { key: "first_lesson", name: "آغاز مسیر یادگیری", description: "نخستین درس‌نامه را تا انتها مطالعه کردید.", tier: "bronze" },
  { key: "five_lessons", name: "تسلط بر درس‌ها", description: "پنج درس‌نامه را به‌طور کامل خواندید.", tier: "silver" },
  { key: "diligent", name: "کوشا", description: "پنج تکلیف را تکمیل کردید.", tier: "silver" },
  { key: "ten_assignments", name: "منظم و پیگیر", description: "ده تکلیف را با موفقیت به پایان رساندید.", tier: "gold" },
  { key: "planner_starter", name: "برنامه‌ریز هوشمند", description: "اولین جلسه مطالعه را در برنامه‌ریز ثبت کردید.", tier: "bronze" },
  { key: "study_streak_3", name: "استمرار ۳ روزه", description: "۳ روز پیاپی فعالیت آموزشی ثبت کردید.", tier: "silver" },
  { key: "study_streak_7", name: "استمرار ۷ روزه", description: "یک هفته کامل بدون وقفه مطالعه داشتید.", tier: "gold" },
  { key: "contest_joined", name: "مسابقه‌دهنده", description: "در یک مسابقه علمی یا آموزشی شرکت کردید.", tier: "bronze" },
  { key: "note_taker", name: "یادداشت‌بردار", description: "نخستین یادداشت شخصی خود را نوشتید.", tier: "bronze" },
];

export type LevelInfo = {
  level: number;
  title: string;
  xp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  pct: number;
};

const LEVEL_TITLES = [
  "تازه‌وارد",
  "کاوشگر",
  "پویا",
  "سخت‌کوش",
  "ماهر",
  "برگزیده",
  "پیشگام",
  "ستاره علمی",
  "استاد پایه نهم",
  "افسانه نمره‌ساز",
];

/** Progressive level curve: each level N requires 100 * N XP cumulatively. */
export function calculateLevel(xpRaw: number): LevelInfo {
  const xp = Math.max(0, Math.floor(xpRaw));
  let level = 1;
  let floor = 0;
  let span = 100;
  while (xp >= floor + span && level < 50) {
    floor += span;
    level += 1;
    span = level * 100;
  }
  const currentLevelXp = xp - floor;
  const pct = Math.min(100, Math.round((currentLevelXp / span) * 100));
  const titleIdx = Math.min(LEVEL_TITLES.length - 1, Math.floor((level - 1) / 2));
  return {
    level,
    title: LEVEL_TITLES[titleIdx],
    xp,
    currentLevelXp,
    nextLevelXp: span,
    pct,
  };
}

function dayKeyFromDate(d: Date): string {
  const j = toJalali(d);
  return `${j.jy}/${String(j.jm).padStart(2, "0")}/${String(j.jd).padStart(2, "0")}`;
}

/** Computes consecutive active Tehran days (today or yesterday inclusive). */
export async function getLearningStreak(userId: string): Promise<{ current: number; activeToday: boolean }> {
  const res = await db.execute<{ d: string }>(sql`
    SELECT DISTINCT d FROM (
      SELECT to_char((created_at AT TIME ZONE 'Asia/Tehran')::date, 'YYYY-MM-DD') AS d
        FROM point_events WHERE user_id = ${userId} AND created_at > now() - interval '60 days'
      UNION
      SELECT to_char((started_at AT TIME ZONE 'Asia/Tehran')::date, 'YYYY-MM-DD') AS d
        FROM exam_attempts WHERE user_id = ${userId} AND started_at > now() - interval '60 days'
      UNION
      SELECT to_char((done_at AT TIME ZONE 'Asia/Tehran')::date, 'YYYY-MM-DD') AS d
        FROM assignment_done WHERE user_id = ${userId} AND done_at > now() - interval '60 days'
      UNION
      SELECT to_char((updated_at AT TIME ZONE 'Asia/Tehran')::date, 'YYYY-MM-DD') AS d
        FROM lesson_progress WHERE user_id = ${userId} AND updated_at > now() - interval '60 days'
      UNION
      SELECT to_char((created_at AT TIME ZONE 'Asia/Tehran')::date, 'YYYY-MM-DD') AS d
        FROM study_logs WHERE user_id = ${userId} AND created_at > now() - interval '60 days'
      UNION
      SELECT to_char((done_at AT TIME ZONE 'Asia/Tehran')::date, 'YYYY-MM-DD') AS d
        FROM study_tasks WHERE user_id = ${userId} AND done = true AND done_at > now() - interval '60 days'
    ) t
  `);
  const set = new Set(res.rows.map((r) => r.d));
  const fmt = (offsetDays: number) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(
      new Date(Date.now() - offsetDays * 86400_000),
    );
  const activeToday = set.has(fmt(0));
  let offset = activeToday ? 0 : 1;
  let current = 0;
  while (set.has(fmt(offset)) && current < 60) {
    current += 1;
    offset += 1;
  }
  return { current, activeToday };
}

export type MissionItem = {
  key: string;
  refId: string;
  scope: "daily" | "weekly";
  title: string;
  progress: number;
  target: number;
  xp: number;
  claimed: boolean;
  href: string;
};

/** Real DB-backed daily missions and weekly challenges with server-verifiable claim status. */
export async function getMissions(userId: string): Promise<MissionItem[]> {
  const todayStr = todayJalaliString();
  const now = new Date();
  const jNow = toJalali(now);
  const weekStart = new Date(now.getTime() - jNow.weekday * 86400_000);
  const weekRef = `w-${dayKeyFromDate(weekStart)}`;
  const dayRef = `d-${todayStr}`;

  const [countsRes, claimedRes] = await Promise.all([
    db.execute<{
      today_study: number;
      today_tasks: number;
      today_lessons: number;
      week_exams: number;
      week_assignments: number;
    }>(sql`
      SELECT
        coalesce((SELECT sum(minutes) FROM study_logs WHERE user_id = ${userId} AND log_date = ${todayStr}), 0)::int AS today_study,
        (SELECT count(*)::int FROM study_tasks WHERE user_id = ${userId} AND done = true AND plan_date = ${todayStr}) AS today_tasks,
        (SELECT count(*)::int FROM lesson_progress WHERE user_id = ${userId} AND scroll_pct >= 80 AND (updated_at AT TIME ZONE 'Asia/Tehran')::date = (now() AT TIME ZONE 'Asia/Tehran')::date) AS today_lessons,
        (SELECT count(*)::int FROM exam_attempts WHERE user_id = ${userId} AND status IN ('submitted', 'graded') AND started_at >= ${weekStart}) AS week_exams,
        (SELECT count(*)::int FROM assignment_done WHERE user_id = ${userId} AND done_at >= ${weekStart}) AS week_assignments
    `),
    db
      .select({ refId: pointEvents.refId })
      .from(pointEvents)
      .where(
        and(
          eq(pointEvents.userId, userId),
          sql`${pointEvents.kind} = 'mission' AND (${pointEvents.refId} LIKE ${`%:${dayRef}`} OR ${pointEvents.refId} LIKE ${`%:${weekRef}`})`,
        ),
      ),
  ]);

  const claimed = new Set(claimedRes.map((r) => r.refId));
  const c = countsRes.rows[0] ?? { today_study: 0, today_tasks: 0, today_lessons: 0, week_exams: 0, week_assignments: 0 };

  const defs: Omit<MissionItem, "claimed">[] = [
    {
      key: "daily_study_20",
      refId: `daily_study_20:${dayRef}`,
      scope: "daily",
      title: "۲۰ دقیقه مطالعه متمرکز ثبت کن",
      progress: Math.min(20, c.today_study),
      target: 20,
      xp: 15,
      href: "/planner",
    },
    {
      key: "daily_task_1",
      refId: `daily_task_1:${dayRef}`,
      scope: "daily",
      title: "۱ هدف مطالعاتی امروز را کامل کن",
      progress: Math.min(1, c.today_tasks),
      target: 1,
      xp: 10,
      href: "/planner",
    },
    {
      key: "daily_lesson_1",
      refId: `daily_lesson_1:${dayRef}`,
      scope: "daily",
      title: "۱ درس‌نامه را تا ۸۰٪ بخوان",
      progress: Math.min(1, c.today_lessons),
      target: 1,
      xp: 15,
      href: "/lessons",
    },
    {
      key: "weekly_exam_2",
      refId: `weekly_exam_2:${weekRef}`,
      scope: "weekly",
      title: "در ۲ آزمون این هفته شرکت کن",
      progress: Math.min(2, c.week_exams),
      target: 2,
      xp: 40,
      href: "/exams",
    },
    {
      key: "weekly_assign_3",
      refId: `weekly_assign_3:${weekRef}`,
      scope: "weekly",
      title: "۳ تکلیف را در این هفته تکمیل کن",
      progress: Math.min(3, c.week_assignments),
      target: 3,
      xp: 35,
      href: "/assignments",
    },
  ];

  // Note: claimedRef check for daily uses `key:d-YYYY/MM/DD` which ends with `:${todayStr}` — wait `d-` precedes todayStr, so match on `%:${dayRef}`!
  return defs.map((m) => ({ ...m, claimed: claimed.has(m.refId) }));
}

/** Awards points once per (user, kind, refId). Returns true if newly awarded. */
export async function awardPoints(p: { userId: string; kind: string; refId: string | number; points: number; reason?: string; by?: string }) {
  if (p.points === 0) return false;
  const res = await db
    .insert(pointEvents)
    .values({ userId: p.userId, kind: p.kind, refId: String(p.refId), points: p.points, reason: p.reason, createdBy: p.by })
    .onConflictDoNothing()
    .returning({ id: pointEvents.id });
  return res.length > 0;
}

export async function checkBadges(userId: string) {
  const [[ex], [hi], [perf], [ls], [ct], [as], [nt], [sl], [st], streak] = await Promise.all([
    db.select({ n: count() }).from(examAttempts).where(and(eq(examAttempts.userId, userId), sql`${examAttempts.status} in ('submitted','graded')`)),
    db.select({ n: count() }).from(examAttempts).where(and(eq(examAttempts.userId, userId), eq(examAttempts.status, "graded"), sql`${examAttempts.maxScore} > 0 and ${examAttempts.score} / ${examAttempts.maxScore} >= 0.9`)),
    db.select({ n: count() }).from(examAttempts).where(and(eq(examAttempts.userId, userId), eq(examAttempts.status, "graded"), sql`${examAttempts.maxScore} > 0 and ${examAttempts.score} >= ${examAttempts.maxScore}`)),
    db.select({ n: count() }).from(lessonProgress).where(and(eq(lessonProgress.userId, userId), sql`${lessonProgress.scrollPct} >= 90`)),
    db.select({ n: count() }).from(contestEntries).where(eq(contestEntries.userId, userId)),
    db.select({ n: count() }).from(assignmentDone).where(eq(assignmentDone.userId, userId)),
    db.select({ n: count() }).from(notes).where(eq(notes.userId, userId)),
    db.select({ n: count() }).from(studyLogs).where(eq(studyLogs.userId, userId)),
    db.select({ n: count() }).from(studyTasks).where(and(eq(studyTasks.userId, userId), eq(studyTasks.done, true))),
    getLearningStreak(userId).catch(() => ({ current: 0, activeToday: false })),
  ]);

  const earned: string[] = [];
  if (ex.n >= 1) earned.push("first_exam");
  if (ex.n >= 5) earned.push("five_exams");
  if (hi.n >= 1) earned.push("high_score");
  if (perf.n >= 1) earned.push("perfect_score");
  if (ls.n >= 1) earned.push("first_lesson");
  if (ls.n >= 5) earned.push("five_lessons");
  if (ct.n >= 1) earned.push("contest_joined");
  if (as.n >= 5) earned.push("diligent");
  if (as.n >= 10) earned.push("ten_assignments");
  if (nt.n >= 1) earned.push("note_taker");
  if (sl.n >= 1 || st.n >= 1) earned.push("planner_starter");
  if (streak.current >= 3) earned.push("study_streak_3");
  if (streak.current >= 7) earned.push("study_streak_7");

  if (earned.length) {
    await db.insert(userBadges).values(earned.map((badgeKey) => ({ userId, badgeKey }))).onConflictDoNothing();
  }
}
