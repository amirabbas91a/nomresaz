import Link from "next/link";
import { and, asc, desc, eq, gte, isNull, lte, notInArray, or, sql } from "drizzle-orm";
import {
  AlertCircle, ArrowLeft, Award, BookOpen, Bot, CalendarClock, CheckCircle2, ClipboardCheck,
  Flame, GraduationCap, Lightbulb, Sparkles, Star, Target, TrendingUp, Trophy,
} from "lucide-react";
import { db } from "@/db";
import {
  ads, announcements, assignmentDone, assignments, exams, lessonProgress, lessons,
  pointEvents, studyTasks, subjects, userBadges, users,
} from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getDisabledFeatures } from "@/lib/settings";
import { fa, formatJalali, JALALI_MONTHS, todayJalaliString, toJalali, WEEKDAYS } from "@/lib/jalali";
import { BADGES, calculateLevel, getLearningStreak, getMissions } from "@/lib/points";
import { Empty, SectionTitle, StatCard } from "@/components/ui";
import { DashboardCharts } from "@/components/DashboardCharts";
import { MissionsCard } from "@/components/MissionsCard";
import { DashboardAnnouncementSlider } from "@/components/DashboardAnnouncementSlider";

export const metadata = { title: "داشبورد" };

export default async function Dashboard() {
  await ensureUpgradedSchema();
  const [user, off] = await Promise.all([requireUser(), getDisabledFeatures()]);
  const now = new Date();
  const todayJ = toJalali(now);
  const todayStr = todayJalaliString();
  const isStaff = user.permissions.length > 0;
  const doneSub = db.select({ id: assignmentDone.assignmentId }).from(assignmentDone).where(eq(assignmentDone.userId, user.id));

  const [
    statsRes,
    badges,
    todo,
    openExams,
    news,
    sliderRows,
    adRows,
    todayTasks,
    gradedTrendRes,
    subjectPerfRes,
    activityRes,
    recentEvents,
    resumeLessons,
    uPrivacyRes,
    streak,
    missions,
  ] = await Promise.all([
    db
      .execute<{ pts: number; higher: number; ex_count: number; assign_done: number; assign_total: number; today_min: number; week_min: number }>(sql`
        SELECT
          coalesce((SELECT sum(${pointEvents.points}) FROM ${pointEvents} WHERE ${pointEvents.userId} = ${user.id}), 0)::int AS pts,
          (SELECT count(*)::int FROM (
            SELECT user_id, sum(points) s FROM point_events GROUP BY user_id
            HAVING sum(points) > coalesce((SELECT sum(points) FROM point_events WHERE user_id = ${user.id}), 0)
          ) t) AS higher,
          (SELECT count(*)::int FROM exam_attempts WHERE user_id = ${user.id} AND status IN ('submitted', 'graded')) AS ex_count,
          (SELECT count(*)::int FROM assignment_done WHERE user_id = ${user.id}) AS assign_done,
          (SELECT count(*)::int FROM assignments WHERE status = 'active') AS assign_total,
          coalesce((SELECT sum(minutes) FROM study_logs WHERE user_id = ${user.id} AND log_date = ${todayStr}), 0)::int AS today_min,
          coalesce((SELECT sum(minutes) FROM study_logs WHERE user_id = ${user.id} AND created_at > now() - interval '7 days'), 0)::int AS week_min
      `)
      .then((r) => r.rows[0] ?? { pts: 0, higher: 0, ex_count: 0, assign_done: 0, assign_total: 0, today_min: 0, week_min: 0 }),
    db.select().from(userBadges).where(eq(userBadges.userId, user.id)).orderBy(desc(userBadges.awardedAt)),
    off.has("assignments")
      ? Promise.resolve([])
      : db
          .select({ a: assignments, sub: subjects.name })
          .from(assignments)
          .leftJoin(subjects, eq(subjects.id, assignments.subjectId))
          .where(and(eq(assignments.status, "active"), notInArray(assignments.id, sql`(${doneSub})`), or(isNull(assignments.dueDate), gte(assignments.dueDate, now))))
          .orderBy(asc(assignments.dueDate))
          .limit(4),
    off.has("exams")
      ? Promise.resolve([])
      : db
          .select()
          .from(exams)
          .where(and(eq(exams.status, "published"), or(isNull(exams.startsAt), lte(exams.startsAt, now)), or(isNull(exams.endsAt), gte(exams.endsAt, now))))
          .orderBy(desc(exams.createdAt))
          .limit(4),
    off.has("announcements")
      ? Promise.resolve([])
      : db
          .select()
          .from(announcements)
          .where(
            and(
              eq(announcements.status, "published"),
              eq(announcements.active, true),
              or(isNull(announcements.startsAt), lte(announcements.startsAt, now)),
              or(isNull(announcements.endsAt), gte(announcements.endsAt, now)),
              isStaff ? undefined : or(eq(announcements.audience, "all"), eq(announcements.audience, "students")),
            ),
          )
          .orderBy(desc(announcements.pinned), desc(announcements.createdAt))
          .limit(3),
    off.has("announcements")
      ? Promise.resolve([])
      : db
          .select()
          .from(announcements)
          .where(
            and(
              eq(announcements.status, "published"),
              eq(announcements.active, true),
              or(isNull(announcements.startsAt), lte(announcements.startsAt, now)),
              or(isNull(announcements.endsAt), gte(announcements.endsAt, now)),
              isStaff ? undefined : or(eq(announcements.audience, "all"), eq(announcements.audience, "students")),
            ),
          )
          .orderBy(desc(announcements.showOnDashboard), desc(announcements.pinned), asc(announcements.sortOrder), desc(announcements.createdAt))
          .limit(12),
    off.has("ads")
      ? Promise.resolve([])
      : db
          .select()
          .from(ads)
          .where(and(eq(ads.active, true), eq(ads.placement, "dashboard"), or(isNull(ads.startsAt), lte(ads.startsAt, now)), or(isNull(ads.endsAt), gte(ads.endsAt, now))))
          .limit(1),
    db
      .select({ id: studyTasks.id, title: studyTasks.title, plannedMinutes: studyTasks.plannedMinutes, done: studyTasks.done, sub: subjects.name })
      .from(studyTasks)
      .leftJoin(subjects, eq(subjects.id, studyTasks.subjectId))
      .where(and(eq(studyTasks.userId, user.id), eq(studyTasks.planDate, todayStr)))
      .orderBy(asc(studyTasks.done), desc(studyTasks.id))
      .limit(4),
    db.execute<{ title: string; pct: number }>(sql`
      SELECT e.title, round((a.score::numeric / a.max_score::numeric) * 100)::int AS pct
      FROM exam_attempts a
      INNER JOIN exams e ON e.id = a.exam_id
      WHERE a.user_id = ${user.id} AND a.status = 'graded' AND a.max_score > 0
      ORDER BY a.submitted_at ASC NULLS LAST, a.started_at ASC
      LIMIT 8
    `),
    db.execute<{ name: string; avg_pct: number; cnt: number }>(sql`
      SELECT coalesce(s.name, 'عمومی') AS name,
             round(avg((a.score::numeric / a.max_score::numeric) * 100))::int AS avg_pct,
             count(*)::int AS cnt
      FROM exam_attempts a
      INNER JOIN exams e ON e.id = a.exam_id
      LEFT JOIN subjects s ON s.id = e.subject_id
      WHERE a.user_id = ${user.id} AND a.status = 'graded' AND a.max_score > 0
      GROUP BY coalesce(s.name, 'عمومی')
      ORDER BY avg_pct DESC
    `),
    db.execute<{ d: string; n: number }>(sql`
      SELECT d, count(*)::int AS n FROM (
        SELECT to_char((started_at AT TIME ZONE 'Asia/Tehran')::date, 'YYYY-MM-DD') AS d FROM exam_attempts WHERE user_id = ${user.id} AND started_at > now() - interval '7 days'
        UNION ALL
        SELECT to_char((done_at AT TIME ZONE 'Asia/Tehran')::date, 'YYYY-MM-DD') AS d FROM assignment_done WHERE user_id = ${user.id} AND done_at > now() - interval '7 days'
        UNION ALL
        SELECT to_char((updated_at AT TIME ZONE 'Asia/Tehran')::date, 'YYYY-MM-DD') AS d FROM lesson_progress WHERE user_id = ${user.id} AND updated_at > now() - interval '7 days'
        UNION ALL
        SELECT to_char((created_at AT TIME ZONE 'Asia/Tehran')::date, 'YYYY-MM-DD') AS d FROM study_logs WHERE user_id = ${user.id} AND created_at > now() - interval '7 days'
        UNION ALL
        SELECT to_char((done_at AT TIME ZONE 'Asia/Tehran')::date, 'YYYY-MM-DD') AS d FROM study_tasks WHERE user_id = ${user.id} AND done = true AND done_at > now() - interval '7 days'
      ) t GROUP BY d
    `),
    db
      .select({ id: pointEvents.id, points: pointEvents.points, reason: pointEvents.reason, createdAt: pointEvents.createdAt })
      .from(pointEvents)
      .where(eq(pointEvents.userId, user.id))
      .orderBy(desc(pointEvents.createdAt))
      .limit(5),
    db
      .select({ id: lessons.id, title: lessons.title, pct: lessonProgress.scrollPct, sub: subjects.name })
      .from(lessonProgress)
      .innerJoin(lessons, eq(lessons.id, lessonProgress.lessonId))
      .leftJoin(subjects, eq(subjects.id, lessons.subjectId))
      .where(and(eq(lessonProgress.userId, user.id), eq(lessons.status, "published")))
      .orderBy(desc(lessonProgress.updatedAt))
      .limit(3),
    db.select({ privacy: users.privacy }).from(users).where(eq(users.id, user.id)),
    getLearningStreak(user.id),
    getMissions(user.id),
  ]);

  const level = calculateLevel(statsRes.pts);
  const dailyGoal = uPrivacyRes[0]?.privacy?.dailyGoalMin ?? 60;
  const goalPct = Math.min(100, Math.round((statsRes.today_min / Math.max(1, dailyGoal)) * 100));
  const trend = gradedTrendRes.rows.map((r) => ({ label: r.title, value: Number(r.pct) }));
  const subjectPerf = subjectPerfRes.rows.map((r) => ({
    label: r.name,
    value: Number(r.avg_pct),
    hint: `${fa(r.cnt)} آزمون`,
  }));
  const avgScore = trend.length ? Math.round(trend.reduce((s, x) => s + x.value, 0) / trend.length) : null;

  const actMap = new Map(activityRes.rows.map((r) => [r.d, Number(r.n)]));
  const activity = Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(now.getTime() - (6 - i) * 86400_000);
    const key = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(dt);
    const j = toJalali(dt);
    return { label: `${fa(j.jd)} ${JALALI_MONTHS[j.jm - 1].slice(0, 3)}`, value: actMap.get(key) ?? 0 };
  });

  const strengths = subjectPerf.filter((s) => s.value >= 75).slice(0, 3);
  const needsFocus = [...subjectPerf].reverse().filter((s) => s.value < 75).slice(0, 3);

  // Real rule-based smart recommendations (zero hallucinated data)
  const recommendations: { title: string; detail: string; href: string }[] = [];
  if (todo[0]) {
    recommendations.push({
      title: `تکمیل تکلیف «${todo[0].a.title}»`,
      detail: todo[0].a.dueDate ? `مهلت: ${formatJalali(todo[0].a.dueDate, true)}` : "در فهرست تکالیف باز قرار دارد.",
      href: "/assignments",
    });
  }
  if (needsFocus[0]) {
    recommendations.push({
      title: `تمرین بیشتر در درس ${needsFocus[0].label}`,
      detail: `میانگین فعلی ${fa(needsFocus[0].value)}٪ — مرور درس‌نامه‌ها یا پرسش از دستیار درسی کمک می‌کند.`,
      href: "/lessons",
    });
  }
  if (resumeLessons.find((l) => l.pct > 0 && l.pct < 95)) {
    const rl = resumeLessons.find((l) => l.pct > 0 && l.pct < 95)!;
    recommendations.push({
      title: `ادامه مطالعه «${rl.title}»`,
      detail: `${fa(rl.pct)}٪ از این درس‌نامه را خوانده‌ای.`,
      href: `/lessons/${rl.id}`,
    });
  }
  if (openExams[0]) {
    recommendations.push({
      title: `شرکت در آزمون «${openExams[0].title}»`,
      detail: `${fa(openExams[0].durationMin)} دقیقه زمان پاسخ‌گویی.`,
      href: `/exams/${openExams[0].id}`,
    });
  }
  if (recommendations.length === 0) {
    recommendations.push({
      title: "ثبت برنامه مطالعاتی امروز",
      detail: "اهداف کوتاه روزانه را در برنامه‌ریز بچین و زمان مطالعه‌ات را ثبت کن.",
      href: "/planner",
    });
  }

  // Top-of-dashboard announcement slider: announcements the admin selected
  // for the dashboard; until any are selected, fall back to the latest
  // published announcements that have an image so the slider is never empty.
  const selectedForSlider = sliderRows.filter((a) => a.showOnDashboard);
  const sliderSource = selectedForSlider.length > 0 ? selectedForSlider : sliderRows.filter((a) => a.coverImageUrl || a.imageUrl);
  const sliderItems = sliderSource.slice(0, 6).map((a) => ({
    id: a.id,
    title: a.title,
    body: a.body,
    coverImageUrl: a.coverImageUrl,
    imageUrl: a.imageUrl,
    pinned: a.pinned,
    dateLabel: formatJalali(a.createdAt),
  }));

  const greeting = todayJ.h < 12 ? "صبح بخیر" : todayJ.h < 17 ? "ظهر بخیر" : todayJ.h < 21 ? "عصر بخیر" : "شب بخیر";
  const dateLine = `${WEEKDAYS[todayJ.weekday]}، ${fa(todayJ.jd)} ${JALALI_MONTHS[todayJ.jm - 1]} ${fa(todayJ.jy)}`;

  return (
    <div className="grid gap-6">
      {/* Announcement slider — first thing the student sees */}
      {sliderItems.length > 0 && <DashboardAnnouncementSlider items={sliderItems} />}

      {/* Command Center Welcome Banner */}
      <section className="glass-float fade-up relative overflow-hidden p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-teal">{dateLine}</div>
            <h1 className="m-0 mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
              {greeting}، {user.name.split(" ")[0]}
            </h1>
            <p className="m-0 mt-1 text-sm text-muted">
              {user.roleName} — پایه {user.grade}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className={`badge !px-3 !py-1 ${streak.current > 0 ? "badge-warn" : ""}`}>
              <Flame size={14} />
              استمرار: {fa(streak.current)} روز
            </span>
            <Link href="/planner" className="btn btn-sm btn-primary">
              <Target size={15} />
              برنامه امروز
            </Link>
            {!off.has("ai") && (
              <Link href="/tutor" className="btn btn-sm btn-violet">
                <Bot size={15} />
                دستیار درسی
              </Link>
            )}
          </div>
        </div>

        <div className="mt-5 grid gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-bold">
              <Sparkles size={14} className="text-violet" />
              سطح {fa(level.level)}: {level.title}
            </span>
            <span className="text-muted">
              {fa(level.currentLevelXp)} از {fa(level.nextLevelXp)} امتیاز تا سطح {fa(level.level + 1)}
            </span>
          </div>
          <div className="xp-track">
            <div className="xp-fill" style={{ width: `${Math.max(2, level.pct)}%` }} />
          </div>
        </div>
      </section>

      {/* Core Real KPIs */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4" aria-label="آمار کلی">
        <StatCard label="امتیاز کل (XP)" value={statsRes.pts} hint={`سطح ${fa(level.level)}`} icon={<Star size={19} />} tone="violet" />
        <StatCard
          label="رتبه کل"
          value={statsRes.pts > 0 ? fa(Number(statsRes.higher) + 1) : "—"}
          hint={statsRes.pts > 0 ? "بر پایه امتیاز واقعی" : "هنوز امتیازی ثبت نشده"}
          icon={<Trophy size={19} />}
          tone="warn"
        />
        <StatCard
          label="آزمون‌های داده‌شده"
          value={statsRes.ex_count}
          hint={avgScore !== null ? `میانگین ${fa(avgScore)}٪` : "بدون نمره تصحیح‌شده"}
          icon={<GraduationCap size={19} />}
          tone="teal"
        />
        <StatCard
          label="تکالیف تکمیل‌شده"
          value={statsRes.assign_done}
          hint={statsRes.assign_total > 0 ? `از ${fa(statsRes.assign_total)} تکلیف فعال` : "بدون تکلیف فعال"}
          icon={<ClipboardCheck size={19} />}
          tone="ok"
        />
      </section>

      {/* Main 2-Column Command Grid */}
      <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
        <div className="grid content-start gap-6">
          <DashboardCharts
            trend={trend}
            subjects={subjectPerf}
            activity={activity}
            avgScore={avgScore}
            weeklyMinutes={statsRes.week_min}
          />

          {/* Continue Learning */}
          {resumeLessons.length > 0 && (
            <section>
              <SectionTitle right={<Link href="/lessons" className="text-xs font-bold text-brand2 sm:text-sm">همه درس‌ها</Link>}>
                ادامه مطالعه
              </SectionTitle>
              <div className="grid gap-3 sm:grid-cols-3">
                {resumeLessons.map((l) => (
                  <Link key={l.id} href={`/lessons/${l.id}`} className="glass card-hover grid gap-2 p-4">
                    <div className="flex items-center justify-between gap-2 text-xs text-muted">
                      <span className="truncate">{l.sub ?? "عمومی"}</span>
                      <span className="font-bold text-teal">{fa(l.pct)}٪</span>
                    </div>
                    <div className="line-clamp-2 text-sm font-extrabold">{l.title}</div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-[var(--glass-bg-2)]">
                      <div className="h-full rounded-full bg-[var(--teal)]" style={{ width: `${Math.max(4, l.pct)}%` }} />
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Upcoming Assignments */}
          <section>
            <SectionTitle right={<Link href="/assignments" className="text-xs font-bold text-brand2 sm:text-sm">همه تکالیف</Link>}>
              تکالیف باقی‌مانده
            </SectionTitle>
            {todo.length === 0 ? (
              <Empty title="تکلیف باز نداری" text="وقتی تکلیف جدیدی ثبت شود اینجا نمایش داده می‌شود." />
            ) : (
              <div className="grid gap-3">
                {todo.map(({ a, sub }) => (
                  <Link key={a.id} href="/assignments" className="glass card-hover flex items-center gap-3.5 p-4">
                    <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-[var(--warn-bg)] text-warn">
                      <CalendarClock size={19} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-bold">{a.title}</div>
                      <div className="text-xs text-muted">{sub ?? "عمومی"} — مهلت {formatJalali(a.dueDate, true)}</div>
                    </div>
                    <ArrowLeft size={16} className="flex-none text-faint" />
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Active Exams */}
          <section>
            <SectionTitle right={<Link href="/exams" className="text-xs font-bold text-brand2 sm:text-sm">همه آزمون‌ها</Link>}>
              آزمون‌های پیش‌رو و فعال
            </SectionTitle>
            {openExams.length === 0 ? (
              <Empty title="آزمون فعالی وجود ندارد" text="آزمون‌های منتشرشده و در بازه زمانی اینجا ظاهر می‌شوند." />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {openExams.map((e) => (
                  <Link key={e.id} href={`/exams/${e.id}`} className="glass card-hover block p-4 sm:p-5">
                    <h3 className="m-0 text-sm font-extrabold sm:text-base">{e.title}</h3>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs text-muted">
                      <span>{fa(e.durationMin)} دقیقه</span>
                      <span>{fa((e.questions as unknown[]).length)} سؤال</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Recent Activity */}
          <section>
            <SectionTitle>فعالیت‌های اخیر</SectionTitle>
            {recentEvents.length === 0 ? (
              <Empty title="هنوز فعالیتی ثبت نشده" text="با شرکت در آزمون، مطالعه درس یا انجام تکلیف اینجا تاریخچه ثبت می‌شود." />
            ) : (
              <div className="glass-solid divide-y divide-[var(--glass-border)]">
                {recentEvents.map((ev) => (
                  <div key={ev.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{ev.reason || "فعالیت آموزشی"}</div>
                      <div className="text-xs text-faint">{formatJalali(ev.createdAt, true)}</div>
                    </div>
                    <span className={`badge flex-none ${ev.points >= 0 ? "badge-ok" : "badge-danger"}`}>
                      {ev.points >= 0 ? `+${fa(ev.points)}` : fa(ev.points)} امتیاز
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Aside */}
        <aside className="grid content-start gap-6">
          {/* Daily Study Goal & Today's Tasks */}
          <section className="glass p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="m-0 text-base font-extrabold">برنامه و هدف امروز</h2>
              <Link href="/planner" className="text-xs font-bold text-brand2">مدیریت</Link>
            </div>
            <div className="mb-3 flex items-center justify-between text-xs">
              <span className="text-muted">مطالعه ثبت‌شده امروز</span>
              <span className="font-bold text-teal">{fa(statsRes.today_min)} از {fa(dailyGoal)} دقیقه</span>
            </div>
            <div className="xp-track mb-4">
              <div className="xp-fill" style={{ width: `${Math.max(statsRes.today_min > 0 ? 4 : 0, goalPct)}%` }} />
            </div>
            {todayTasks.length === 0 ? (
              <p className="m-0 text-xs text-muted">برای امروز هدفی ثبت نکرده‌ای. از برنامه‌ریز مطالعاتی اضافه کن.</p>
            ) : (
              <ul className="m-0 grid list-none gap-2 p-0">
                {todayTasks.map((t) => (
                  <li key={t.id} className="glass-2 flex items-center gap-2.5 px-3 py-2 text-xs">
                    <CheckCircle2 size={15} className={t.done ? "flex-none text-ok" : "flex-none text-faint"} />
                    <span className={`min-w-0 flex-1 truncate font-semibold ${t.done ? "text-faint line-through" : ""}`}>{t.title}</span>
                    <span className="text-faint">{fa(t.plannedMinutes)} د</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Daily & Weekly Missions */}
          <section>
            <SectionTitle>مأموریت‌های امروز و هفته</SectionTitle>
            <MissionsCard initial={missions} compact />
          </section>

          {/* Strengths & Focus */}
          {(strengths.length > 0 || needsFocus.length > 0) && (
            <section className="glass grid gap-3 p-4 sm:p-5">
              <h2 className="m-0 text-base font-extrabold">نقاط قوت و مباحث نیازمند تمرین</h2>
              {strengths.length > 0 && (
                <div className="grid gap-1.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-ok"><TrendingUp size={14} />نقاط قوت</div>
                  <div className="flex flex-wrap gap-1.5">
                    {strengths.map((s) => (
                      <span key={s.label} className="badge badge-ok">{s.label} ({fa(s.value)}٪)</span>
                    ))}
                  </div>
                </div>
              )}
              {needsFocus.length > 0 && (
                <div className="grid gap-1.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-warn"><AlertCircle size={14} />نیازمند تمرین بیشتر</div>
                  <div className="flex flex-wrap gap-1.5">
                    {needsFocus.map((s) => (
                      <span key={s.label} className="badge badge-warn">{s.label} ({fa(s.value)}٪)</span>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Smart Recommendations */}
          <section>
            <SectionTitle>پیشنهادهای هوشمند</SectionTitle>
            <div className="glass grid gap-2 p-3.5">
              {recommendations.map((rec, i) => (
                <Link key={i} href={rec.href} className="glass-2 flex items-start gap-2.5 p-3 transition hover:border-[var(--brand-2)]">
                  <Lightbulb size={16} className="mt-0.5 flex-none text-teal" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold leading-5 sm:text-sm">{rec.title}</div>
                    <div className="mt-0.5 text-[11px] text-muted">{rec.detail}</div>
                  </div>
                </Link>
              ))}
            </div>
          </section>

          {/* Badges */}
          <section>
            <SectionTitle right={<Link href="/leaderboard" className="text-xs font-bold text-brand2">همه ({fa(BADGES.length)})</Link>}>
              نشان‌های من ({fa(badges.length)})
            </SectionTitle>
            {badges.length === 0 ? (
              <Empty title="هنوز نشانی نگرفته‌ای" text="با مطالعه، تکلیف و آزمون نشان‌های افتخار آزاد می‌شوند." />
            ) : (
              <div className="glass grid gap-2 p-3.5">
                {badges.slice(0, 4).map((b) => {
                  const d = BADGES.find((x) => x.key === b.badgeKey);
                  return (
                    <div key={b.badgeKey} className="glass-2 flex items-center gap-3 p-2.5">
                      <Award size={18} className="flex-none text-ok" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold sm:text-sm">{d?.name ?? b.badgeKey}</div>
                        <div className="truncate text-[11px] text-muted">{d?.description}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Announcements */}
          {news.length > 0 && (
            <section>
              <SectionTitle right={<Link href="/announcements" className="text-xs font-bold text-brand2">آرشیو</Link>}>
                اطلاعیه‌های مهم
              </SectionTitle>
              <div className="grid gap-2.5">
                {news.map((n) => (
                  <Link prefetch={false} key={n.id} href={`/announcements/${n.id}`} className="glass card-hover block p-4">
                    <div className="text-sm font-extrabold">{n.title || "اطلاعیه"}</div>
                    {n.body && <p className="m-0 mt-1 line-clamp-2 text-xs text-muted">{n.body}</p>}
                  </Link>
                ))}
              </div>
            </section>
          )}

          {adRows.map((a) => (
            <a key={a.id} href={a.linkUrl ? `/api/ads/${a.id}/click` : undefined} target="_blank" rel="noopener sponsored" className="glass block p-4">
              <span className="badge badge-warn mb-1">تبلیغ</span>
              <div className="font-extrabold">{a.title}</div>
              <p className="m-0 text-sm text-muted">{a.description}</p>
            </a>
          ))}
        </aside>
      </div>
    </div>
  );
}
