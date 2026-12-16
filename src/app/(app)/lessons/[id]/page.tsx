import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, ne } from "drizzle-orm";
import { ArrowRight, BookOpen, Clock, Download, FileText } from "lucide-react";
import { db } from "@/db";
import { files, lessonProgress, lessons, resources, subjects } from "@/db/schema";
import { hasPerm, requireUser } from "@/lib/auth";
import { fa, formatJalali } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { LessonReader } from "@/components/LessonReader";
import { SectionTitle } from "@/components/ui";

export const metadata = { title: "مطالعه درس‌نامه" };

export default async function LessonDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  await ensureUpgradedSchema();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();

  const [[row], [prog]] = await Promise.all([
    db
      .select({ l: lessons, sub: subjects.name, fileName: files.name })
      .from(lessons)
      .leftJoin(subjects, eq(subjects.id, lessons.subjectId))
      .leftJoin(files, eq(files.id, lessons.fileId))
      .where(eq(lessons.id, id)),
    db.select().from(lessonProgress).where(and(eq(lessonProgress.userId, user.id), eq(lessonProgress.lessonId, id))),
  ]);

  if (!row) notFound();
  const { l, sub, fileName } = row;
  if (l.status !== "published" && !hasPerm(user, "lessons")) notFound();

  const [relatedLessons, relatedResources] = l.subjectId
    ? await Promise.all([
        db
          .select({ id: lessons.id, title: lessons.title, chapter: lessons.chapter, readMinutes: lessons.readMinutes })
          .from(lessons)
          .where(and(eq(lessons.subjectId, l.subjectId), eq(lessons.status, "published"), ne(lessons.id, l.id)))
          .orderBy(desc(lessons.publishedAt))
          .limit(3),
        db
          .select({ id: resources.id, title: resources.title, kind: resources.kind })
          .from(resources)
          .where(and(eq(resources.subjectId, l.subjectId), eq(resources.status, "published")))
          .orderBy(desc(resources.createdAt))
          .limit(3),
      ])
    : [[], []];

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link prefetch={false} href="/lessons" className="btn btn-sm"><ArrowRight size={15} />بازگشت به درس‌خانه</Link>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          {sub && <span className="badge badge-info">{sub}</span>}
          {l.chapter && <span className="badge">{l.chapter}</span>}
          <span className="inline-flex items-center gap-1"><Clock size={13} />{fa(l.readMinutes)} دقیقه</span>
          <span>{formatJalali(l.publishedAt ?? l.updatedAt)}</span>
        </div>
      </div>

      <header className="glass-solid overflow-hidden">
        {l.imageUrl && !l.videoUrl && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={l.imageUrl} alt={l.title} className="max-h-72 w-full object-cover" />
        )}
        <div className="p-5 md:p-6">
          <h1 className="m-0 text-2xl font-extrabold sm:text-3xl">{l.title}</h1>
          {l.summary && <p className="mb-0 mt-2 max-w-[68ch] text-sm leading-7 text-muted">{l.summary}</p>}
          {l.videoUrl && <video src={l.videoUrl} controls playsInline preload="metadata" className="mt-4 max-h-[440px] w-full rounded-2xl bg-black" />}
          {l.fileId && (
            <div className="mt-4">
              <a href={`/api/files/${l.fileId}?dl=1`} className="btn btn-sm">
                <Download size={15} />
                دانلود فایل پیوست{fileName ? `: ${fileName}` : ""}
              </a>
            </div>
          )}
        </div>
      </header>

      <LessonReader lessonId={l.id} body={l.body} initialBookmarked={prog?.bookmarked ?? false} initialPct={prog?.scrollPct ?? 0} />

      {(relatedLessons.length > 0 || relatedResources.length > 0) && (
        <section className="grid gap-4 border-t border-[var(--glass-border)] pt-6">
          <SectionTitle>مطالب و منابع مرتبط</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {relatedLessons.map((rl) => (
              <Link key={`l-${rl.id}`} href={`/lessons/${rl.id}`} className="glass card-hover flex items-start gap-3 p-4">
                <span className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-[var(--brand-soft)] text-brand2"><BookOpen size={17} /></span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold">{rl.title}</div>
                  <div className="text-xs text-muted">{rl.chapter ?? "درس‌نامه"} — {fa(rl.readMinutes)} دقیقه</div>
                </div>
              </Link>
            ))}
            {relatedResources.map((rr) => (
              <Link key={`r-${rr.id}`} href={`/library/${rr.id}`} className="glass card-hover flex items-start gap-3 p-4">
                <span className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-[var(--teal-soft)] text-teal"><FileText size={17} /></span>
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold">{rr.title}</div>
                  <div className="text-xs text-muted">منبع کتابخانه ({rr.kind})</div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
