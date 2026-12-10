import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { lessons, subjects } from "@/db/schema";
import { requireAdminPage } from "@/lib/auth";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { AdminLessonsManager } from "@/components/AdminLessonsManager";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "مدیریت درس‌خانه" };

export default async function AdminLessonsPage() {
  await requireAdminPage("lessons");
  await ensureUpgradedSchema();
  const [rows, subs] = await Promise.all([
    db.select({ l: lessons, sub: subjects.name }).from(lessons).leftJoin(subjects, eq(subjects.id, lessons.subjectId)).orderBy(desc(lessons.updatedAt)).limit(200),
    db.select({ id: subjects.id, name: subjects.name }).from(subjects).where(eq(subjects.active, true)).orderBy(asc(subjects.sortOrder)),
  ]);
  return (
    <>
      <PageHeader title="مدیریت درس‌خانه" subtitle="ایجاد، ویرایش و انتشار درس‌نامه‌ها به تفکیک درس و فصل" />
      <AdminLessonsManager
        items={rows.map(({ l, sub }) => ({ id: l.id, title: l.title, subjectName: sub, chapter: l.chapter, status: l.status }))}
        subjects={subs}
      />
    </>
  );
}
