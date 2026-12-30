import { requireAdminPage } from "@/lib/auth";
import { ensureTipsSchema } from "@/lib/tips-schema";
import { PageHeader } from "@/components/ui";
import { AdminTipsManager } from "@/components/AdminTipsManager";

export const dynamic = "force-dynamic";
export const metadata = { title: "مدیریت نکته‌های درسی" };

export default async function AdminTipsPage() {
  await requireAdminPage("subjects");
  await ensureTipsSchema();
  return (
    <>
      <PageHeader
        title="نکته‌های درسی"
        subtitle="درس‌ها، درس‌های کتاب و نکته‌ها؛ پیش‌نویس‌های PDF کتاب را اینجا بررسی و منتشر کنید."
      />
      <AdminTipsManager />
    </>
  );
}
