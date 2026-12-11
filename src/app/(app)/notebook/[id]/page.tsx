import { notFound } from "next/navigation";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { FileDown, Printer } from "lucide-react";
import { db } from "@/db";
import { notebooks, subjects } from "@/db/schema";
import { hasPerm, requireUser } from "@/lib/auth";
import { isBaleConfiguredAsync } from "@/lib/bale";
import { gate } from "@/lib/gate";
import { formatJalali } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getSetting } from "@/lib/settings";
import { MarkdownView } from "@/components/MarkdownView";
import { NotebookWorkspace } from "@/components/NotebookWorkspace";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "نکته‌نامه" };

export default async function NotebookPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  await gate("notebook");
  await ensureUpgradedSchema();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();

  const [[nb], subs, baleReady, baleChannelUrl] = await Promise.all([
    db.select().from(notebooks).where(eq(notebooks.id, id)),
    db.select({ id: subjects.id, name: subjects.name, teacher: subjects.teacher, imageUrl: subjects.imageUrl }).from(subjects).where(eq(subjects.active, true)).orderBy(asc(subjects.sortOrder)),
    isBaleConfiguredAsync(),
    getSetting("bale_url", "https://ble.ir/moaalem2"),
  ]);

  if (!nb) notFound();
  const canEdit = nb.userId === user.id && hasPerm(user, "notebooks");
  if (canEdit) {
    return (
      <>
        <PageHeader
          title={nb.title}
          subtitle="کارگاه هوشمند ساخت نکته‌نامه"
          actions={
            <Link prefetch={false} href="/notebook" className="btn">
              فهرست نکته‌نامه‌ها
            </Link>
          }
        />
        <NotebookWorkspace
          nb={{
            id: nb.id,
            title: nb.title,
            description: nb.description ?? "",
            coverImageUrl: nb.coverImageUrl ?? "",
            subjectId: nb.subjectId,
            style: nb.style,
            sources: nb.sources,
            content: nb.content,
            status: nb.status,
            statusNote: nb.statusNote,
            hasDocx: !!nb.docxFileId,
          }}
          subjects={subs}
          canPublishDirect={hasPerm(user, "notebooks")}
          baleReady={baleReady}
          baleChannelUrl={baleChannelUrl}
        />
      </>
    );
  }

  if (nb.status !== "published" && !(hasPerm(user, "notebooks") && nb.status === "pending")) notFound();
  const sub = subs.find((s) => s.id === nb.subjectId);
  return (
    <>
      <PageHeader
        title={nb.title}
        subtitle={`${sub?.name ?? ""}${sub?.teacher ? ` · ${sub.teacher}` : ""} · ${formatJalali(nb.publishedAt ?? nb.updatedAt)}`}
        actions={
          <>
            <Link prefetch={false} className="btn" href={`/notebook/${nb.id}/print`}>
              <Printer size={17} />
              چاپ / PDF
            </Link>
            {nb.docxFileId && (
              <a className="btn btn-primary" href={`/api/files/${nb.docxFileId}?dl=1`}>
                <FileDown size={17} />
                دانلود DOCX
              </a>
            )}
            <Link prefetch={false} href="/notebook?tab=published" className="btn">
              بازگشت
            </Link>
          </>
        }
      />
      {nb.status === "pending" && <div className="badge badge-warn mb-4 !rounded-xl !px-3 !py-2">این نکته‌نامه در انتظار تأیید است.</div>}
      <div className="glass-solid mx-auto max-w-3xl p-6 md:p-8">
        {nb.coverImageUrl && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={nb.coverImageUrl} alt={nb.title} className="mb-6 max-h-72 w-full rounded-2xl object-cover" />
        )}
        <MarkdownView text={nb.content} />
      </div>
    </>
  );
}
