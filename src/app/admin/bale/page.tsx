import { requireAdminPage } from "@/lib/auth";
import { BaleBotManager } from "@/components/BaleBotManager";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "ربات و هشتگ‌های بله" };

export default async function AdminBalePage() {
  await requireAdminPage("settings");
  return (
    <>
      <PageHeader
        title="ربات و هشتگ‌های بله"
        subtitle="ارسال مستقیم پیام‌های کانال و ربات بله به صفحات کتابخانه، لذت فوتبال، تکالیف، اطلاعیه‌ها، درس‌ها و صفحات سفارشی."
      />
      <BaleBotManager />
    </>
  );
}
