import { requireAdminPage } from "@/lib/auth";
import { gate } from "@/lib/gate";
import { isAiConfiguredAsync } from "@/lib/ai";
import { Assistant } from "@/components/Assistant";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "ChatGPT - نمره‌ساز" };

export default async function AssistantPage() {
  await requireAdminPage("ai");
  await gate("ai");
  const configured = await isAiConfiguredAsync();
  return (
    <>
      <PageHeader title="ChatGPT - نمره‌ساز" subtitle="دستیار مدیریتی؛ فقط با ابزارهای امن سرور کار می‌کند و عملیات حساس را با تأیید شما اجرا می‌کند." />
      <Assistant configured={configured} />
    </>
  );
}
