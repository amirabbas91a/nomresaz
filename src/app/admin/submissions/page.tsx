import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { assignments, assignmentSubmissions, files, subjects, users } from "@/db/schema";
import { requireAdminPage } from "@/lib/auth";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { AdminSubmissionsClient } from "@/components/AdminSubmissionsClient";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "تحویل تکالیف" };

export default async function AdminSubmissionsPage() {
  await requireAdminPage("assignments");
  await ensureUpgradedSchema();

  const rows = await db
    .select({
      id: assignmentSubmissions.id,
      assignmentId: assignmentSubmissions.assignmentId,
      assignmentTitle: assignments.title,
      studentName: users.name,
      studentGrade: users.grade,
      subjectName: subjects.name,
      status: assignmentSubmissions.status,
      body: assignmentSubmissions.body,
      fileId: assignmentSubmissions.fileId,
      fileName: files.name,
      feedback: assignmentSubmissions.feedback,
      submittedAt: assignmentSubmissions.submittedAt,
    })
    .from(assignmentSubmissions)
    .innerJoin(assignments, eq(assignments.id, assignmentSubmissions.assignmentId))
    .innerJoin(users, eq(users.id, assignmentSubmissions.userId))
    .leftJoin(subjects, eq(subjects.id, assignments.subjectId))
    .leftJoin(files, eq(files.id, assignmentSubmissions.fileId))
    .orderBy(desc(assignmentSubmissions.updatedAt))
    .limit(200);

  return (
    <>
      <PageHeader
        title="بررسی تحویل تکالیف"
        subtitle="پاسخ‌ها و فایل‌های ارسالی دانش‌آموزان را بررسی کنید و بازخورد ثبت نمایید."
        actions={<Link href="/admin/assignments" className="btn btn-sm">مدیریت تکالیف</Link>}
      />
      <AdminSubmissionsClient
        initial={rows.map((r) => ({
          ...r,
          submittedAt: r.submittedAt?.toISOString() ?? null,
        }))}
      />
    </>
  );
}
