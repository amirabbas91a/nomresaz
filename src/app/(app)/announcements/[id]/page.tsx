import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { ArrowRight, ExternalLink, Pin } from "lucide-react";
import { db } from "@/db";
import { announcements } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { gate } from "@/lib/gate";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { formatJalali } from "@/lib/jalali";
import { AnnouncementBlocks } from "@/components/AnnouncementBlocks";

export const metadata = { title: "اطلاعیه" };

export default async function AnnouncementDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  await gate("announcements");
  await ensureUpgradedSchema();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();

  const [a] = await db.select().from(announcements).where(eq(announcements.id, id));
  if (!a) notFound();

  const isStaff = user.permissions.length > 0;
  const now = new Date();
  if (!isStaff) {
    if ((a.status !== "published" && a.status !== "archived") || !a.active) notFound();
    if (a.startsAt && a.startsAt > now) notFound();
    if (a.endsAt && a.endsAt < now) notFound();
    if (a.audience === "staff") notFound();
  }

  const heroImg = a.coverImageUrl || a.imageUrl;

  return (
    <article className="mx-auto grid max-w-4xl gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link prefetch={false} href="/announcements" className="btn btn-sm">
          <ArrowRight size={16} />
          بازگشت به اطلاعیه‌ها
        </Link>
        <div className="flex items-center gap-2">
          {a.status === "archived" && <span className="badge">بایگانی</span>}
          {a.pinned && (
            <span className="badge badge-warn">
              <Pin size={13} />
              ویژه
            </span>
          )}
          <span className="text-xs text-muted">{formatJalali(a.createdAt, true)}</span>
        </div>
      </div>

      <div className="glass-solid overflow-hidden">
        {heroImg && (
          <div className="bg-blue-50/40 dark:bg-slate-950/30">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={heroImg} alt={a.title || "اطلاعیه"} className="mx-auto max-h-[460px] w-full object-contain" />
          </div>
        )}

        <div className="grid gap-5 p-6 md:p-8">
          {a.title && <h1 className="m-0 text-2xl font-extrabold leading-relaxed md:text-3xl">{a.title}</h1>}
          {a.body && <p className="m-0 whitespace-pre-line text-base leading-8 text-muted">{a.body}</p>}
          {a.blocks?.length > 0 && <AnnouncementBlocks blocks={a.blocks} />}
          {a.link && (
            <div className="pt-2">
              <a href={a.link} target="_blank" rel="noopener noreferrer" className="btn btn-primary inline-flex items-center gap-2">
                مشاهده پیوند
                <ExternalLink size={16} />
              </a>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
