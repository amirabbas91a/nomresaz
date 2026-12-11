import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { NotebookPen } from "lucide-react";
import { db } from "@/db";
import { notebooks, subjects, users } from "@/db/schema";
import { hasPerm, requireUser } from "@/lib/auth";
import { gate } from "@/lib/gate";
import { formatJalali } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { ActionButton } from "@/components/SimpleActions";
import { Empty, PageHeader, StatusBadge } from "@/components/ui";

export const metadata = { title: "نکته‌نامه‌ها" };

export default async function NotebookHome({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requireUser();
  await gate("notebook");
  await ensureUpgradedSchema();
  const canCreate = hasPerm(user, "notebooks");
  const tab = canCreate && (await searchParams).tab !== "published" ? "mine" : "published";
  const rows = await db
    .select({ n: notebooks, sub: subjects.name, subImg: subjects.imageUrl, owner: users.name })
    .from(notebooks)
    .leftJoin(subjects, eq(subjects.id, notebooks.subjectId))
    .innerJoin(users, eq(users.id, notebooks.userId))
    .where(tab === "mine" ? eq(notebooks.userId, user.id) : eq(notebooks.status, "published"))
    .orderBy(desc(notebooks.updatedAt))
    .limit(100);

  return (
    <>
      <PageHeader
        title={canCreate ? "نکته‌نامه‌ساز هوشمند" : "نکته‌نامه‌ها"}
        subtitle={
          canCreate
            ? "با عکس از دفتر و جزوه، ضبط صدا یا تایپ، نکته‌نامه منظم بساز و خروجی Word و PDF بگیر"
            : "نکته‌نامه‌های درسی منتشرشده توسط دبیران و مدیران"
        }
        actions={canCreate ? <ActionButton url="/api/notebooks" label="نکته‌نامه جدید" icon="plus" className="btn btn-primary" redirectTo="/notebook/{id}" /> : undefined}
      />
      {canCreate && (
        <div className="mb-5 flex gap-2">
          <Link prefetch={false} href="/notebook" className="chip" aria-pressed={tab === "mine"}>نکته‌نامه‌های من</Link>
          <Link prefetch={false} href="/notebook?tab=published" className="chip" aria-pressed={tab === "published"}>منتشرشده‌ها</Link>
        </div>
      )}
      {rows.length === 0 ? (
        <Empty
          title={tab === "mine" ? "هنوز نکته‌نامه‌ای نساخته‌ای" : "نکته‌نامه منتشرشده‌ای وجود ندارد"}
          text={tab === "mine" ? "با دکمه «نکته‌نامه جدید» شروع کن." : undefined}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rows.map(({ n, sub, subImg, owner }) => {
            const img = n.coverImageUrl || subImg;
            return (
              <Link prefetch={false} key={n.id} href={`/notebook/${n.id}`} className="glass card-hover fade-up block overflow-hidden">
                {img && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={img} alt={n.title} loading="lazy" className="h-32 w-full object-cover" />
                )}
                <div className="p-5">
                  <div className="flex items-start gap-3">
                    <span className="grid h-11 w-11 flex-none place-items-center rounded-2xl bg-[var(--brand-soft)] text-brand">
                      <NotebookPen size={21} />
                    </span>
                    <div className="min-w-0">
                      <h3 className="m-0 truncate font-extrabold">{n.title}</h3>
                      <div className="mt-1 text-xs text-muted">
                        {sub ?? "بدون درس"}
                        {tab === "published" && ` · ${owner.split(" ")[0]}`}
                      </div>
                    </div>
                  </div>
                  {n.description && <p className="mb-0 mt-2 line-clamp-2 text-xs text-muted">{n.description}</p>}
                  <div className="mt-3 flex items-center justify-between">
                    <StatusBadge status={n.status} />
                    <span className="text-xs text-faint">{formatJalali(n.updatedAt)}</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
