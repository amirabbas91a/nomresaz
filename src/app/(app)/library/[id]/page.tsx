import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { resources } from "@/db/schema";
import { requireUser } from "@/lib/auth";
import { gate } from "@/lib/gate";
import { ensureUpgradedSchema } from "@/lib/migrate";

export const metadata = { title: "دانلود فایل" };

// نمایشگر داخل سایت و ابزارهایش برداشته شده است؛
// مسیر مستقیم هر منبع کتابخانه فقط به دانلود فایل می‌رسد.
export default async function LibraryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const [user] = await Promise.all([requireUser(), gate("library"), ensureUpgradedSchema()]);
  if (!Number.isInteger(id)) notFound();

  const [r] = await db.select().from(resources).where(eq(resources.id, id));
  if (!r) notFound();
  if (r.status !== "published" && user.permissions.length === 0) notFound();

  if (r.fileId && r.allowDownload) redirect(`/api/files/${r.fileId}?dl=1`);
  if (!r.fileId && r.externalUrl && /^https?:\/\//i.test(r.externalUrl)) redirect(r.externalUrl);
  redirect("/library");
}
