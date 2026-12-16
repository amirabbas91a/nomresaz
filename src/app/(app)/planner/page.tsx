import { and, asc, desc, eq, gte, inArray, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { assignments, exams, studyLogs, studyTasks, subjects, users } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { formatJalali, todayJalaliString, toJalali, WEEKDAYS } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getActiveSubjects } from "@/lib/settings";
import { PageHeader } from "@/components/ui";
import { StudyPlannerClient } from "@/components/StudyPlannerClient";

export const metadata = { title: "برنامه مطالعاتی" };

export default async function PlannerPage() {
  const user = await requireUser();
  await ensureUpgradedSchema();
  const now = new Date();
  const todayStr = todayJalaliString();
  const jNow = toJalali(now);
  const weekStart = new Date(now.getTime() - jNow.weekday * 86400_000);

  const weekMeta = Array.from({ length: 7 }, (_, i) => {
    const dt = new Date(weekStart.getTime() + i * 86400_000);
    const j = toJalali(dt);
    const date = `${j.jy}/${String(j.jm).padStart(2, "0")}/${String(j.jd).padStart(2, "0")}`;
    return { date, weekday: WEEKDAYS[j.weekday], dayNum: j.jd, isToday: date === todayStr };
  });
  const weekDates = weekMeta.map((w) => w.date);

  const [subs, tasks, logs, uRow, upAssign, upExams] = await Promise.all([
    getActiveSubjects(),
    db
      .select({
        id: studyTasks.id,
        title: studyTasks.title,
        planDate: studyTasks.planDate,
        plannedMinutes: studyTasks.plannedMinutes,
        priority: studyTasks.priority,
        done: studyTasks.done,
        subjectId: studyTasks.subjectId,
        subjectName: subjects.name,
      })
      .from(studyTasks)
      .leftJoin(subjects, eq(subjects.id, studyTasks.subjectId))
      .where(and(eq(studyTasks.userId, user.id), inArray(studyTasks.planDate, weekDates)))
      .orderBy(asc(studyTasks.done), desc(studyTasks.id)),
    db
      .select({ logDate: studyLogs.logDate, minutes: studyLogs.minutes })
      .from(studyLogs)
      .where(and(eq(studyLogs.userId, user.id), inArray(studyLogs.logDate, weekDates))),
    db.select({ privacy: users.privacy }).from(users).where(eq(users.id, user.id)),
    db
      .select({ id: assignments.id, title: assignments.title, dueDate: assignments.dueDate })
      .from(assignments)
      .where(and(eq(assignments.status, "active"), or(isNull(assignments.dueDate), gte(assignments.dueDate, now))))
      .orderBy(asc(assignments.dueDate))
      .limit(4),
    db
      .select({ id: exams.id, title: exams.title, startsAt: exams.startsAt, endsAt: exams.endsAt })
      .from(exams)
      .where(and(eq(exams.status, "published"), or(isNull(exams.endsAt), gte(exams.endsAt, now))))
      .orderBy(asc(exams.startsAt))
      .limit(3),
  ]);

  const minsByDate = new Map<string, number>();
  for (const l of logs) {
    minsByDate.set(l.logDate, (minsByDate.get(l.logDate) ?? 0) + l.minutes);
  }
  const weekDays = weekMeta.map((w) => ({ ...w, minutes: minsByDate.get(w.date) ?? 0 }));
  const initialTodayMin = minsByDate.get(todayStr) ?? 0;
  const initialGoalMin = uRow[0]?.privacy?.dailyGoalMin ?? 60;

  const upcoming = [
    ...upExams.map((e) => ({
      id: e.id,
      title: e.title,
      due: e.endsAt ? `تا ${formatJalali(e.endsAt, true)}` : formatJalali(e.startsAt, true),
      kind: "exam" as const,
      href: `/exams/${e.id}`,
    })),
    ...upAssign.map((a) => ({
      id: a.id,
      title: a.title,
      due: a.dueDate ? `مهلت ${formatJalali(a.dueDate, true)}` : "بدون مهلت",
      kind: "assignment" as const,
      href: "/assignments",
    })),
  ].slice(0, 6);

  return (
    <>
      <PageHeader
        title="برنامه‌ریز مطالعاتی"
        subtitle="برنامه روزانه و هفتگی خودت را بچین، با تایمر تمرکز مطالعه کن و پیشرفتت را ثبت کن."
      />
      <StudyPlannerClient
        todayStr={todayStr}
        weekDays={weekDays}
        initialTasks={tasks}
        subjects={subs.map((s) => ({ id: s.id, name: s.name }))}
        initialTodayMin={initialTodayMin}
        initialGoalMin={initialGoalMin}
        upcoming={upcoming}
      />
    </>
  );
}
