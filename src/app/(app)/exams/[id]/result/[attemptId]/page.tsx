import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { BookOpen, Bot, CheckCircle2, Hourglass, MinusCircle, XCircle } from "lucide-react";
import { db } from "@/db";
import { examAttempts, exams, subjects } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { gate } from "@/lib/gate";
import { computeAttempt } from "@/lib/exam";
import { fa, formatJalali } from "@/lib/jalali";
import { HorizontalBarChart, PageHeader, ProgressRing } from "@/components/ui";

export const metadata = { title: "نتیجه آزمون" };

const TYPE_LABEL: Record<string, string> = {
  mcq: "چهارگزینه‌ای",
  multi: "چندانتخابی",
  tf: "درست / نادرست",
  blank: "جای خالی",
  short: "پاسخ کوتاه",
  essay: "تشریحی",
};

function isEmpty(v: unknown) {
  return v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0) || (typeof v === "string" && !v.trim());
}

export default async function ExamResult({ params }: { params: Promise<{ id: string; attemptId: string }> }) {
  const user = await requireUser();
  await gate("exams");
  const p = await params;
  const [att] = await db.select().from(examAttempts).where(and(eq(examAttempts.id, Number(p.attemptId)), eq(examAttempts.userId, user.id)));
  if (!att || att.status === "in_progress") notFound();
  const [[examRow]] = await Promise.all([
    db.select({ e: exams, sub: subjects.name }).from(exams).leftJoin(subjects, eq(subjects.id, exams.subjectId)).where(eq(exams.id, att.examId)),
  ]);
  if (!examRow) notFound();
  const exam = examRow.e;
  const r = computeAttempt(exam.questions, att.answers, att.manualScores);
  const pct = r.max > 0 ? Math.round((r.score / r.max) * 100) : 0;

  let correctCnt = 0;
  let wrongCnt = 0;
  let emptyCnt = 0;
  let pendingCnt = 0;
  const byType = new Map<string, { score: number; max: number; count: number }>();

  for (const q of exam.questions) {
    const got = r.detail[q.id];
    const empty = isEmpty(att.answers[q.id]);
    if (got === null) pendingCnt++;
    else if (empty) emptyCnt++;
    else if (got >= q.marks && q.marks > 0) correctCnt++;
    else wrongCnt++;

    const cur = byType.get(q.type) ?? { score: 0, max: 0, count: 0 };
    cur.count += 1;
    cur.max += q.marks;
    if (got !== null) cur.score += got;
    byType.set(q.type, cur);
  }

  const typeBars = Array.from(byType.entries()).map(([k, v]) => ({
    label: TYPE_LABEL[k] ?? k,
    value: v.max > 0 ? (v.score / v.max) * 100 : 0,
    hint: `${fa(v.count)} سؤال`,
    tone: (v.max > 0 && v.score / v.max >= 0.8 ? "ok" : v.max > 0 && v.score / v.max >= 0.5 ? "brand" : "warn") as "ok" | "brand" | "warn",
  }));

  const ringColor = pct >= 80 ? "var(--ok)" : pct >= 55 ? "var(--brand-2)" : "var(--warn)";

  return (
    <div className="grid gap-6">
      <PageHeader
        title={`نتیجه: ${exam.title}`}
        subtitle={`${examRow.sub ?? "عمومی"} — ارسال‌شده در ${formatJalali(att.submittedAt, true)}`}
        actions={
          <div className="flex flex-wrap gap-2">
            {exam.subjectId && (
              <Link href={`/lessons?subject=${exam.subjectId}`} className="btn btn-sm">
                <BookOpen size={15} />
                مرور درس‌نامه‌ها
              </Link>
            )}
            <Link href="/tutor" className="btn btn-sm btn-violet">
              <Bot size={15} />
              رفع اشکال با دستیار
            </Link>
            <Link href="/exams" className="btn btn-sm">بازگشت به آزمون‌ها</Link>
          </div>
        }
      />

      {!exam.showResult ? (
        <div className="glass p-8 text-center">
          <CheckCircle2 className="mx-auto text-ok" size={40} />
          <p className="mt-3 font-extrabold">پاسخ‌های شما با موفقیت ثبت شد.</p>
          <p className="m-0 text-sm text-muted">نمایش نتیجه برای این آزمون توسط مدیر غیرفعال شده است.</p>
        </div>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
            <section className="glass-float flex flex-wrap items-center gap-6 p-5 sm:p-6">
              <ProgressRing value={pct} size={124} stroke={11} color={ringColor} label={`${fa(pct)}٪`} sublabel={`${fa(r.score)} از ${fa(r.max)}`} />
              <div className="grid min-w-[200px] flex-1 grid-cols-2 gap-3">
                <div className="glass-2 p-3 text-center">
                  <div className="text-xl font-extrabold text-ok">{fa(correctCnt)}</div>
                  <div className="text-xs text-muted">پاسخ صحیح</div>
                </div>
                <div className="glass-2 p-3 text-center">
                  <div className="text-xl font-extrabold text-danger">{fa(wrongCnt)}</div>
                  <div className="text-xs text-muted">پاسخ اشتباه</div>
                </div>
                <div className="glass-2 p-3 text-center">
                  <div className="text-xl font-extrabold text-muted">{fa(emptyCnt)}</div>
                  <div className="text-xs text-muted">بی‌پاسخ</div>
                </div>
                <div className="glass-2 p-3 text-center">
                  <div className="text-xl font-extrabold text-warn">{fa(pendingCnt)}</div>
                  <div className="text-xs text-muted">در انتظار تصحیح</div>
                </div>
              </div>
            </section>

            <section className="glass p-5">
              <h2 className="m-0 mb-3 text-base font-extrabold">عملکرد بر اساس نوع سؤال</h2>
              <HorizontalBarChart data={typeBars} />
            </section>
          </div>

          {att.status === "submitted" && (
            <div className="badge badge-warn !rounded-xl !px-3.5 !py-2">
              <Hourglass size={15} />
              نمره نهایی پس از تصحیح سؤال‌های تشریحی توسط معلم مشخص می‌شود.
            </div>
          )}

          <section className="grid gap-3">
            <h2 className="m-0 text-lg font-extrabold">بررسی تک‌تک سؤال‌ها</h2>
            {exam.questions.map((q, i) => {
              const got = r.detail[q.id];
              const empty = isEmpty(att.answers[q.id]);
              const ok = got !== null && got === q.marks && q.marks > 0;
              return (
                <article key={q.id} className="glass-solid p-5">
                  <div className="flex items-start gap-3">
                    {got === null ? (
                      <Hourglass className="mt-0.5 flex-none text-warn" size={20} />
                    ) : empty ? (
                      <MinusCircle className="mt-0.5 flex-none text-faint" size={20} />
                    ) : ok ? (
                      <CheckCircle2 className="mt-0.5 flex-none text-ok" size={20} />
                    ) : (
                      <XCircle className="mt-0.5 flex-none text-danger" size={20} />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-bold leading-7">{fa(i + 1)}. {q.text}</div>
                      <div className="mt-1.5 text-sm text-muted">پاسخ شما: <span className="text-ink">{answerText(q, att.answers[q.id])}</span></div>
                      {!ok && q.type !== "essay" && (
                        <div className="mt-0.5 text-sm text-ok">پاسخ صحیح: {answerText(q, q.correct)}</div>
                      )}
                      {q.explanation && (
                        <p className="mb-0 mt-2.5 rounded-xl bg-[var(--brand-soft)] p-3 text-sm leading-7">{q.explanation}</p>
                      )}
                    </div>
                    <span className="badge flex-none">{got === null ? "؟" : fa(got)} / {fa(q.marks)}</span>
                  </div>
                </article>
              );
            })}
          </section>
        </>
      )}
    </div>
  );
}

function answerText(q: { type: string; options?: string[] }, v: unknown): string {
  if (isEmpty(v)) return "بدون پاسخ";
  if (q.type === "mcq") return typeof v === "number" ? (q.options?.[v] ?? "—") : "—";
  if (q.type === "multi") return Array.isArray(v) ? v.map((i) => q.options?.[i as number]).filter(Boolean).join("، ") || "بدون پاسخ" : "—";
  if (q.type === "tf") return v === true ? "درست" : "نادرست";
  return String(v);
}
