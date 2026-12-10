import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { db } from "@/db";
import { staffThreadMembers, staffThreads, users } from "@/db/schema";
import { requireAdminPage } from "@/lib/auth";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { StaffMessenger } from "@/components/StaffMessenger";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "پیام‌رسان مدیران" };

export default async function AdminMessagesPage() {
  const user = await requireAdminPage("messages");
  await ensureUpgradedSchema();

  const myMems = await db.select().from(staffThreadMembers).where(eq(staffThreadMembers.userId, user.id));
  const ids = myMems.map((m) => m.threadId);
  const [threads, staffUsers] = await Promise.all([
    user.isOwner
      ? db.select().from(staffThreads).orderBy(desc(staffThreads.updatedAt)).limit(50)
      : ids.length
        ? db.select().from(staffThreads).where(inArray(staffThreads.id, ids)).orderBy(desc(staffThreads.updatedAt)).limit(50)
        : Promise.resolve([]),
    db.select({ id: users.id, name: users.name, roleKey: users.roleKey }).from(users).where(and(eq(users.active, true), ne(users.roleKey, "student"))),
  ]);

  return (
    <>
      <PageHeader title="پیام‌رسان اختصاصی مدیران" subtitle="گفت‌وگوی امن داخلی، گروه‌های کاری و کانال اطلاعیه یک‌طرفه" />
      <StaffMessenger
        initialThreads={threads.map((t) => ({ id: t.id, type: t.type, title: t.title, updatedAt: t.updatedAt.toISOString() }))}
        staffUsers={staffUsers}
        currentUserId={user.id}
        isOwner={user.isOwner}
      />
    </>
  );
}
