import Link from "next/link";
import { and, asc, desc, eq, gte, isNull, lte, or } from "drizzle-orm";
import { ExternalLink, Pin } from "lucide-react";
import { db } from "@/db";
import { announcements } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { gate } from "@/lib/gate";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { formatJalali } from "@/lib/jalali";
import { AnnouncementSlider } from "@/components/AnnouncementSlider";
import { Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "اطلاعیه‌ها" };

export default async function AnnouncementsPage() {
  const user = await requireUser();
  await gate("announcements");
  await ensureUpgradedSchema();
  const now = new Date();
  const isStaff = user.permissions.length > 0;

  const rows = await db
    .select()
    .from(announcements)
    .where(
      and(
        eq(announcements.active, true),
        or(eq(announcements.status, "published"), eq(announcements.status, "archived")),
        or(isNull(announcements.startsAt), lte(announcements.startsAt, now)),
        or(isNull(announcements.endsAt), gte(announcements.endsAt, now)),
        isStaff ? undefined : or(eq(announcements.audience, "all"), eq(announcements.audience, "students")),
      ),
    )
    .orderBy(desc(announcements.pinned), asc(announcements.sortOrder), desc(announcements.createdAt))
    .limit(60);

  const published = rows.filter((r) => r.status === "published");
  const sliderItems = published.map((a) => ({
    id: a.id,
    title: a.title,
    body: a.body,
    coverImageUrl: a.coverImageUrl,
    imageUrl: a.imageUrl,
    pinned: a.pinned,
    dateLabel: formatJalali(a.createdAt),
  }));

  return (
    <div className="grid gap-8">
      <PageHeader title="اطلاعیه‌ها و مجله دیجیتال" subtitle="ورق بزنید یا روی هر برگه A4 کلیک کنید تا صفحه اختصاصی آن باز شود" />

      {rows.length === 0 ? (
        <Empty title="اطلاعیه‌ای ثبت نشده" />
      ) : (
        <>
          {sliderItems.length > 0 && <AnnouncementSlider items={sliderItems} />}

          <section>
            <h2 className="mb-4 text-lg font-extrabold">همه برگه‌های اطلاعیه</h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {rows.map((a) => {
                const img = a.coverImageUrl || a.imageUrl;
                return (
                  <Link
                    prefetch={false}
                    key={a.id}
                    href={`/announcements/${a.id}`}
                    className={`glass-solid card-hover fade-up flex flex-col overflow-hidden ${a.status === "archived" ? "opacity-70" : ""}`}
                  >
                    {img && (
                      <div className="aspect-[16/10] w-full overflow-hidden bg-blue-50/40 dark:bg-slate-950/30">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={img} alt={a.title || ""} loading="lazy" className="h-full w-full object-cover" />
                      </div>
                    )}
                    <div className="flex flex-1 flex-col p-5">
                      <div className="mb-2 flex flex-wrap items-center gap-2">
                        {a.pinned && (
                          <span className="badge badge-warn">
                            <Pin size={12} /> ویژه
                          </span>
                        )}
                        {a.status === "archived" && <span className="badge">بایگانی</span>}
                        <span className="text-xs text-faint">{formatJalali(a.createdAt)}</span>
                      </div>
                      {a.title && <h3 className="m-0 font-extrabold">{a.title}</h3>}
                      {a.body && <p className="mb-0 mt-2 line-clamp-3 whitespace-pre-line text-sm leading-7 text-muted">{a.body}</p>}
                      <div className="mt-auto flex items-center justify-between pt-4 text-xs font-bold text-brand">
                        <span>مشاهده کامل</span>
                        <ExternalLink size={14} />
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
