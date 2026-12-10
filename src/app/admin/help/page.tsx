import { asc, desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { files, fileUploads, helpGuides } from "@/db/schema";
import { requireAdminPage } from "@/lib/auth";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getSetting } from "@/lib/settings";
import { AdminHelpManager } from "@/components/AdminHelpManager";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "مدیریت راهنما و ویدئوها" };

export default async function AdminHelpPage() {
  const user = await requireAdminPage("help");
  await ensureUpgradedSchema();

  const [guides, storageAgg, activeUps, limits] = await Promise.all([
    db.select().from(helpGuides).orderBy(asc(helpGuides.sortOrder), desc(helpGuides.createdAt)).limit(200),
    db.select({ totalBytes: sql<number>`coalesce(sum(${files.size}), 0)::bigint` }).from(files).where(eq(files.ownerId, user.id)),
    db.select({ id: fileUploads.id }).from(fileUploads).where(eq(fileUploads.status, "uploading")),
    getSetting<{ maxFileMb?: number; quotaPerAdminMb?: number }>("upload_limits", {}),
  ]);

  const usedMb = Math.round(Number(storageAgg[0]?.totalBytes ?? 0) / (1024 * 1024));
  const errorCount = guides.filter((g) => g.status === "error").length;

  return (
    <>
      <PageHeader title="مدیریت راهنما و ویدئوهای آموزشی" subtitle="آپلود چندبخشی و ادامه‌پذیر، کنترل سهمیه و انتشار آموزش‌های تصویری" />
      <AdminHelpManager
        isOwner={user.isOwner}
        guides={guides.map((g) => ({
          id: g.id,
          title: g.title,
          summary: g.summary,
          body: g.body,
          category: g.category,
          videoFileId: g.videoFileId,
          videoUrl: g.videoUrl,
          thumbnailUrl: g.thumbnailUrl,
          visibility: g.visibility,
          status: g.status,
          views: g.views,
          sortOrder: g.sortOrder,
          updatedAt: g.updatedAt.toISOString(),
        }))}
        stats={{
          videoCount: guides.filter((g) => g.videoFileId || g.videoUrl).length,
          usedMb,
          quotaMb: limits.quotaPerAdminMb ?? 500,
          maxFileMb: limits.maxFileMb ?? 60,
          activeUploads: activeUps.length,
          errorCount,
        }}
      />
    </>
  );
}
