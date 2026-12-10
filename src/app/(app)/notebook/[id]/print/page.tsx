import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ArrowRight } from "lucide-react";
import { db } from "@/db";
import { notebooks, subjects } from "@/db/schema";
import { hasPerm, requireUser } from "@/lib/auth";
import { gate } from "@/lib/gate";
import { formatJalali } from "@/lib/jalali";
import { getSite } from "@/lib/settings";
import { MarkdownView } from "@/components/MarkdownView";
import { PrintButton } from "@/components/PrintButton";

export const metadata = { title: "خروجی PDF نکته‌نامه" };

export default async function NotebookPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  await gate("notebook");
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();

  const [[nb], site] = await Promise.all([db.select().from(notebooks).where(eq(notebooks.id, id)), getSite()]);
  if (!nb) notFound();
  if (nb.userId !== user.id && nb.status !== "published" && !hasPerm(user, "notebooks")) notFound();
  const [sub] = nb.subjectId ? await db.select().from(subjects).where(eq(subjects.id, nb.subjectId)) : [];

  return (
    <div className="mx-auto max-w-[820px] print:max-w-none">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link prefetch={false} href={`/notebook/${nb.id}`} className="btn btn-sm">
          <ArrowRight size={16} />
          بازگشت به نکته‌نامه
        </Link>
        <PrintButton />
      </div>

      {/* Cover Page */}
      <section className="glass-solid mb-8 flex min-h-[540px] flex-col items-center justify-center rounded-2xl border p-10 text-center print:min-h-[92vh] print:break-after-page print:border-0 print:bg-white print:text-slate-900 print:shadow-none">
        <span className="mb-4 text-base font-extrabold text-brand">{site.siteName}</span>
        {(nb.coverImageUrl || sub?.imageUrl) && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={nb.coverImageUrl || sub?.imageUrl || ""}
            alt={nb.title}
            className="mb-6 max-h-56 rounded-2xl object-contain shadow-md"
          />
        )}
        <h1 className="m-0 text-3xl font-extrabold leading-relaxed">{nb.title}</h1>
        {nb.description && <p className="mt-3 max-w-lg text-sm text-muted">{nb.description}</p>}
        <div className="mt-8 grid gap-2 text-sm text-muted">
          {sub && <div>درس: <strong className="text-[var(--ink)]">{sub.name}</strong></div>}
          {sub?.teacher && <div>استاد: <strong className="text-[var(--ink)]">{sub.teacher}</strong></div>}
          <div>تاریخ: {formatJalali(nb.publishedAt ?? nb.updatedAt)}</div>
        </div>
      </section>

      {/* Content */}
      <section className="glass-solid rounded-2xl p-8 print:bg-white print:p-0 print:text-slate-900 print:shadow-none">
        <MarkdownView text={nb.content || "متنی ثبت نشده است."} />
      </section>
    </div>
  );
}
