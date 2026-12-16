import Link from "next/link";
import { and, asc, desc, eq, gte, isNull, lt, or } from "drizzle-orm";
import { Download, Paperclip } from "lucide-react";
import { db } from "@/db";
import { assignmentDone, assignments, assignmentSubmissions, files, subjects } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { gate } from "@/lib/gate";
import { formatJalali } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getActiveSubjects } from "@/lib/settings";
import { AssignmentSubmissionBox } from "@/components/AssignmentSubmissionBox";
import { DoneToggle } from "@/components/DoneToggle";
import { Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "تکالیف" };
const TABS = [["today", "امروز"], ["tomorrow", "فردا"], ["upcoming", "همه پیش‌رو"], ["history", "سوابق"]] as const;

function tehranDayStart(offsetDays: number) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tehran", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  return new Date(new Date(`${f}T00:00:00+03:30`).getTime() + offsetDays * 86400_000);
}

export default async function Assignments({ searchParams }: { searchParams: Promise<{ tab?: string; subject?: string }> }) {
  const user = await requireUser();
  await gate("assignments");
  await ensureUpgradedSchema();
  const sp = await searchParams;
  const tab = TABS.some((t) => t[0] === sp.tab) ? sp.tab! : "upcoming";
  const conds = [];
  if (tab === "history") conds.push(or(eq(assignments.status, "archived"), lt(assignments.dueDate, tehranDayStart(0)))!);
  else {
    conds.push(eq(assignments.status, "active"));
    if (tab === "today") conds.push(and(gte(assignments.dueDate, tehranDayStart(0)), lt(assignments.dueDate, tehranDayStart(1)))!);
    else if (tab === "tomorrow") conds.push(and(gte(assignments.dueDate, tehranDayStart(1)), lt(assignments.dueDate, tehranDayStart(2)))!);
    else conds.push(or(isNull(assignments.dueDate), gte(assignments.dueDate, tehranDayStart(0)))!);
  }
  if (sp.subject && Number(sp.subject)) conds.push(eq(assignments.subjectId, Number(sp.subject)));

  const [rows, subs] = await Promise.all([
    db
      .select({
        a: assignments,
        sub: subjects.name,
        doneAt: assignmentDone.doneAt,
        submission: assignmentSubmissions,
        subFileName: files.name,
      })
      .from(assignments)
      .leftJoin(subjects, eq(subjects.id, assignments.subjectId))
      .leftJoin(assignmentDone, and(eq(assignmentDone.assignmentId, assignments.id), eq(assignmentDone.userId, user.id)))
      .leftJoin(assignmentSubmissions, and(eq(assignmentSubmissions.assignmentId, assignments.id), eq(assignmentSubmissions.userId, user.id)))
      .leftJoin(files, eq(files.id, assignmentSubmissions.fileId))
      .where(and(...conds))
      .orderBy(tab === "history" ? desc(assignments.dueDate) : asc(assignments.dueDate))
      .limit(100),
    getActiveSubjects(),
  ]);

  return (
    <>
      <PageHeader title="تکالیف" subtitle="توضیحات معلم را بخوان، پاسخ و فایل پیوستت را ارسال کن و بازخورد بگیر." />
      <div className="chip-row mb-3">{TABS.map(([k, l]) => <Link prefetch={false} key={k} href={`/assignments?tab=${k}${sp.subject ? `&subject=${sp.subject}` : ""}`} className="chip" aria-pressed={tab === k}>{l}</Link>)}</div>
      <div className="chip-row mb-6">
        <Link prefetch={false} href={`/assignments?tab=${tab}`} className="chip" aria-pressed={!sp.subject}>همه درس‌ها</Link>
        {subs.map((s) => <Link prefetch={false} key={s.id} href={`/assignments?tab=${tab}&subject=${s.id}`} className="chip" aria-pressed={sp.subject === String(s.id)}>{s.name}</Link>)}
      </div>
      {rows.length === 0 ? <Empty title="تکلیفی در این بخش نیست" /> : (
        <div className="grid gap-4">
          {rows.map(({ a, sub, doneAt, submission, subFileName }) => (
            <article key={a.id} className="glass p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="m-0 font-extrabold">{a.title}</h3>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                    {sub && <span className="badge badge-info">{sub}</span>}
                    <span>مهلت: {formatJalali(a.dueDate, true)}</span>
                    {a.status === "archived" && <span className="badge badge-warn">بایگانی</span>}
                  </div>
                </div>
                <DoneToggle id={a.id} done={!!doneAt} />
              </div>
              {a.description && <p className="mb-0 mt-3 whitespace-pre-line text-sm leading-7 text-muted">{a.description}</p>}
              {a.fileId && (
                <a href={`/api/files/${a.fileId}?dl=1`} className="btn btn-sm mt-3">
                  <Paperclip size={15} />
                  فایل پیوست تکلیف
                  <Download size={15} />
                </a>
              )}
              <AssignmentSubmissionBox
                assignmentId={a.id}
                isDone={!!doneAt}
                initial={
                  submission
                    ? {
                        status: submission.status,
                        body: submission.body,
                        fileId: submission.fileId,
                        fileName: subFileName,
                        feedback: submission.feedback,
                        submittedAt: submission.submittedAt?.toISOString() ?? null,
                        reviewedAt: submission.reviewedAt?.toISOString() ?? null,
                      }
                    : null
                }
              />
            </article>
          ))}
        </div>
      )}
    </>
  );
}
