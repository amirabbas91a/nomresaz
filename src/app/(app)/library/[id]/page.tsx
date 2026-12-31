import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { ArrowRight, Download, Eye } from "lucide-react";
import { db } from "@/db";
import { files, libraryProgress, resources, subjects } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { gate } from "@/lib/gate";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { PdfReader } from "@/components/PdfReader";
import { ImageViewer } from "@/components/FileViewer";

export const metadata = { title: "مطالعه کتاب" };

export default async function LibraryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  // هر سه بررسی هم‌زمان؛ پشت سر هم بودنشان باز شدن فایل را عقب می‌انداخت.
  const [user] = await Promise.all([requireUser(), gate("library"), ensureUpgradedSchema()]);
  if (!Number.isInteger(id)) notFound();

  const [[row], [prog]] = await Promise.all([
    db
      .select({ r: resources, sub: subjects.name, mime: files.mime })
      .from(resources)
      .leftJoin(subjects, eq(subjects.id, resources.subjectId))
      .leftJoin(files, eq(files.id, resources.fileId))
      .where(eq(resources.id, id)),
    db
      .select()
      .from(libraryProgress)
      .where(and(eq(libraryProgress.userId, user.id), eq(libraryProgress.resourceId, id))),
  ]);

  if (!row) notFound();
  const { r, sub, mime } = row;
  if (r.status !== "published" && user.permissions.length === 0) notFound();

  return (
    <div className="grid gap-4">
      {mime === "application/pdf" && (
        <>
          <link rel="preconnect" href="https://cdnjs.cloudflare.com" crossOrigin="anonymous" />
          <link rel="preload" as="script" href="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js" />
          <link rel="preload" as="script" href="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js" />
        </>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link prefetch={false} href="/library" className="btn btn-sm"><ArrowRight size={15} />بازگشت به کتابخانه</Link>
        <div className="flex flex-wrap gap-2 text-xs">
          {sub && <span className="badge badge-info">{sub}</span>}
          {r.grade && <span className="badge">پایه {r.grade}</span>}
          {r.publisher && <span className="badge">{r.publisher}</span>}
        </div>
      </div>

      <div className="glass-solid p-5">
        <h1 className="m-0 text-xl font-extrabold">{r.title}</h1>
        {r.description && <p className="mb-0 mt-1 text-sm text-muted">{r.description}</p>}
        {r.licenseNote && <div className="mt-2 text-xs text-faint">حقوق و منبع: {r.licenseNote}</div>}
        {r.fileId && (
          <div className="mt-4 flex flex-wrap gap-2">
            {mime === "application/pdf" || mime?.startsWith("image/") ? (
              <a href="#file-viewer" className="btn btn-sm flex-1 sm:flex-none"><Eye size={15} />مشاهده داخل سایت</a>
            ) : (
              <a href={`/api/files/${r.fileId}`} target="_blank" rel="noopener noreferrer" className="btn btn-sm flex-1 sm:flex-none"><Eye size={15} />مشاهده فایل</a>
            )}
            {r.allowDownload && <a href={`/api/files/${r.fileId}?dl=1`} download className="btn btn-primary btn-sm flex-1 sm:flex-none"><Download size={15} />دانلود فایل</a>}
          </div>
        )}
      </div>

      {r.fileId && mime === "application/pdf" ? (
        <div id="file-viewer">
        <PdfReader
          resourceId={r.id}
          fileUrl={`/api/files/${r.fileId}`}
          title={r.title}
          initialPage={prog?.lastPage ?? 1}
          totalPages={r.pageCount}
          allowDownload={r.allowDownload}
        />
        </div>
      ) : r.fileId && mime?.startsWith("image/") ? (
        <div id="file-viewer">
          <ImageViewer fileUrl={`/api/files/${r.fileId}`} title={r.title} />
        </div>
      ) : r.fileId && mime?.startsWith("video/") ? (
        <div className="glass-solid p-4">
          <video src={`/api/files/${r.fileId}`} controls playsInline preload="metadata" className="mx-auto max-h-[75vh] w-full rounded-xl bg-black" />
        </div>
      ) : r.externalUrl ? (
        <div className="glass-solid p-6 text-center">
          <a href={r.externalUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary">باز کردن منبع</a>
        </div>
      ) : r.fileId ? (
        <div className="glass-solid p-6 text-center">
          <p className="m-0 text-sm text-muted">این فایل داخل سایت نمایش داده نمی‌شود؛ با دکمه‌های «مشاهده فایل» یا «دانلود فایل» در بالای صفحه بازش کن.</p>
        </div>
      ) : null}
    </div>
  );
}
