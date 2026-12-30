import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { announcements } from "@/db/schema";
import { requireAdminPage } from "@/lib/auth";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { AnnouncementBuilder } from "@/components/AnnouncementBuilder";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "صفحه‌ساز اطلاعیه" };

function toLocalInput(d: Date | null) {
  if (!d) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default async function AdminAnnouncementEditPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage("announcements");
  await ensureUpgradedSchema();
  const raw = (await params).id;

  if (raw === "new") {
    return (
      <>
        <PageHeader title="ساخت اطلاعیه جدید" subtitle="صفحه‌ساز حرفه‌ای — با ترکیب متن، تیتر، عکس، ویدیو، لینک و دکمه" />
        <AnnouncementBuilder
          initial={{
            id: null,
            title: "",
            body: "",
            link: "",
            imageUrl: "",
            coverImageUrl: "",
            blocks: [],
            sortOrder: 0,
            active: true,
            startsAt: "",
            endsAt: "",
            audience: "all",
            pinned: false,
            showOnDashboard: false,
            status: "draft",
          }}
        />
      </>
    );
  }

  const id = Number(raw);
  if (!Number.isInteger(id)) notFound();
  const [a] = await db.select().from(announcements).where(eq(announcements.id, id));
  if (!a) notFound();

  return (
    <>
      <PageHeader title={a.title || "ویرایش اطلاعیه"} subtitle="صفحه‌ساز اطلاعیه دیجیتال" />
      <AnnouncementBuilder
        initial={{
          id: a.id,
          title: a.title ?? "",
          body: a.body ?? "",
          link: a.link ?? "",
          imageUrl: a.imageUrl ?? "",
          coverImageUrl: a.coverImageUrl ?? "",
          blocks: a.blocks ?? [],
          sortOrder: a.sortOrder,
          active: a.active,
          startsAt: toLocalInput(a.startsAt),
          endsAt: toLocalInput(a.endsAt),
          audience: (a.audience as "all" | "students" | "staff") || "all",
          pinned: a.pinned,
          showOnDashboard: a.showOnDashboard,
          status: (a.status as "draft" | "published" | "archived") || "draft",
        }}
      />
    </>
  );
}
