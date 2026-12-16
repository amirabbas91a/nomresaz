import { isAiConfiguredAsync } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import { gate } from "@/lib/gate";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getActiveSubjects } from "@/lib/settings";
import { PageHeader } from "@/components/ui";
import { StudentTutorClient } from "@/components/StudentTutorClient";

export const metadata = { title: "دستیار هوشمند درسی" };

export default async function TutorPage() {
  await requireUser();
  await gate("ai");
  await ensureUpgradedSchema();
  const [configured, subs] = await Promise.all([isAiConfiguredAsync(), getActiveSubjects()]);
  return (
    <>
      <PageHeader
        title="دستیار هوشمند درسی"
        subtitle="رفع اشکال مرحله‌به‌مرحله، خلاصه‌سازی، مثال ساده و طراحی سؤال تمرینی برای پایه نهم."
      />
      <StudentTutorClient configured={configured} subjects={subs.map((s) => ({ id: s.id, name: s.name }))} />
    </>
  );
}
