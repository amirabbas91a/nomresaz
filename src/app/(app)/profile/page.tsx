import { createHash } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { sessions, users } from "@/db/schema";
import { requireUser, SESSION_COOKIE } from "@/lib/auth";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { ProfileForm } from "@/components/ProfileForm";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "حساب کاربری" };
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export default async function ProfilePage() {
  const user = await requireUser();
  await ensureUpgradedSchema();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const curHash = token ? sha(token) : "";

  const [[uRow], sessRows] = await Promise.all([
    db.select().from(users).where(eq(users.id, user.id)),
    db.select().from(sessions).where(eq(sessions.userId, user.id)).orderBy(desc(sessions.createdAt)).limit(20),
  ]);

  return (
    <>
      <PageHeader title="حساب کاربری و حریم خصوصی" subtitle={`${user.email} · ${user.roleName}`} />
      <div className="mx-auto max-w-2xl">
        <ProfileForm
          name={user.name}
          grade={user.grade}
          bio={uRow?.bio ?? ""}
          avatarUrl={uRow?.avatarUrl ?? ""}
          coverUrl={uRow?.coverUrl ?? ""}
          visible={user.leaderboardVisible}
          privacy={uRow?.privacy ?? {}}
          sessions={sessRows.map((s) => ({
            id: s.id,
            current: s.tokenHash === curHash,
            createdAt: s.createdAt.toISOString(),
            expiresAt: s.expiresAt.toISOString(),
          }))}
        />
      </div>
    </>
  );
}
