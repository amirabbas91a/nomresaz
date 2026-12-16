import { and, desc, eq, ilike } from "drizzle-orm";
import { db } from "@/db";
import { subjects, tutorConversations } from "@/db/schema";
import { handler, needUser } from "@/lib/api";
import { ensureUpgradedSchema } from "@/lib/migrate";

export const dynamic = "force-dynamic";

export const GET = handler(async (req) => {
  await ensureUpgradedSchema();
  const user = await needUser();
  const q = new URL(req.url).searchParams.get("q")?.trim();
  const rows = await db
    .select({
      id: tutorConversations.id,
      title: tutorConversations.title,
      subjectId: tutorConversations.subjectId,
      subjectName: subjects.name,
      updatedAt: tutorConversations.updatedAt,
    })
    .from(tutorConversations)
    .leftJoin(subjects, eq(subjects.id, tutorConversations.subjectId))
    .where(and(eq(tutorConversations.userId, user.id), q ? ilike(tutorConversations.title, `%${q.slice(0, 60)}%`) : undefined))
    .orderBy(desc(tutorConversations.updatedAt))
    .limit(60);
  return { rows };
});
