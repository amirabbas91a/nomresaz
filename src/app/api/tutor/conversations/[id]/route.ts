import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { tutorConversations, tutorMessages } from "@/db/schema";
import { handler, HttpError, needUser } from "@/lib/api";
import { ensureUpgradedSchema } from "@/lib/migrate";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const GET = handler<Ctx>(async (_req, ctx) => {
  await ensureUpgradedSchema();
  const user = await needUser();
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, "گفت‌وگو یافت نشد.");
  const [conv] = await db.select().from(tutorConversations).where(and(eq(tutorConversations.id, id), eq(tutorConversations.userId, user.id)));
  if (!conv) throw new HttpError(404, "گفت‌وگو یافت نشد.");
  const messages = await db
    .select({ id: tutorMessages.id, role: tutorMessages.role, content: tutorMessages.content, createdAt: tutorMessages.createdAt })
    .from(tutorMessages)
    .where(eq(tutorMessages.conversationId, id))
    .orderBy(asc(tutorMessages.createdAt));
  return { conversation: conv, messages };
});

export const DELETE = handler<Ctx>(async (_req, ctx) => {
  await ensureUpgradedSchema();
  const user = await needUser();
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(404, "گفت‌وگو یافت نشد.");
  await db.delete(tutorConversations).where(and(eq(tutorConversations.id, id), eq(tutorConversations.userId, user.id)));
  return { ok: true };
});
