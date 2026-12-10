import { and, desc, eq, ilike, inArray, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { staffMessages, staffThreadMembers, staffThreads, users } from "@/db/schema";
import { handler, HttpError, needPerm, readJson } from "@/lib/api";
import { ensureUpgradedSchema } from "@/lib/migrate";

export const GET = handler(async (req) => {
  const user = await needPerm("messages");
  await ensureUpgradedSchema();
  const u = new URL(req.url);
  const threadId = u.searchParams.get("threadId");
  const q = u.searchParams.get("q")?.trim();

  if (threadId) {
    const [mem] = await db
      .select()
      .from(staffThreadMembers)
      .where(and(eq(staffThreadMembers.threadId, threadId), eq(staffThreadMembers.userId, user.id)));
    if (!mem && !user.isOwner) throw new HttpError(403, "به این گفت‌وگو دسترسی ندارید.");

    const conds = [eq(staffMessages.threadId, threadId), isNull(staffMessages.deletedAt)];
    if (q) conds.push(ilike(staffMessages.body, `%${q}%`));

    const [msgs, members] = await Promise.all([
      db.select().from(staffMessages).where(and(...conds)).orderBy(desc(staffMessages.createdAt)).limit(100),
      db
        .select({ id: users.id, name: users.name, role: staffThreadMembers.role })
        .from(staffThreadMembers)
        .innerJoin(users, eq(users.id, staffThreadMembers.userId))
        .where(eq(staffThreadMembers.threadId, threadId)),
    ]);

    if (mem) {
      await db
        .update(staffThreadMembers)
        .set({ lastReadAt: new Date() })
        .where(and(eq(staffThreadMembers.threadId, threadId), eq(staffThreadMembers.userId, user.id)));
    }
    return { messages: msgs.reverse(), members };
  }

  const myMems = await db.select().from(staffThreadMembers).where(eq(staffThreadMembers.userId, user.id));
  const ids = myMems.map((m) => m.threadId);
  const threads = user.isOwner
    ? await db.select().from(staffThreads).orderBy(desc(staffThreads.updatedAt)).limit(50)
    : ids.length
      ? await db.select().from(staffThreads).where(inArray(staffThreads.id, ids)).orderBy(desc(staffThreads.updatedAt)).limit(50)
      : [];

  const staffUsers = await db
    .select({ id: users.id, name: users.name, roleKey: users.roleKey })
    .from(users)
    .where(and(eq(users.active, true), ne(users.roleKey, "student")));

  return { threads, staffUsers };
});

export const POST = handler(async (req) => {
  const user = await needPerm("messages");
  await ensureUpgradedSchema();
  const raw = (await readJson(req)) as Record<string, unknown>;
  const action = raw.action as string;

  if (action === "create_thread") {
    const b = z.object({
      type: z.enum(["direct", "group", "broadcast"]),
      title: z.string().trim().min(1).max(160),
      memberIds: z.array(z.string().uuid()).optional(),
    }).parse(raw);

    if (b.type === "broadcast" && !user.isOwner) {
      throw new HttpError(403, "فقط مالک می‌تواند کانال اطلاعیه مدیریتی بسازد.");
    }

    const [t] = await db.insert(staffThreads).values({
      type: b.type,
      title: b.title,
      createdBy: user.id,
    }).returning();

    const members = Array.from(new Set([user.id, ...(b.memberIds ?? [])]));
    await db.insert(staffThreadMembers).values(
      members.map((uid) => ({ threadId: t.id, userId: uid, role: uid === user.id ? "owner" : "member" })),
    );
    return { thread: t };
  }

  if (action === "send") {
    const b = z.object({
      threadId: z.string().uuid(),
      body: z.string().trim().min(1).max(5000),
      fileId: z.string().uuid().optional().nullable(),
      fileType: z.string().max(60).optional().nullable(),
    }).parse(raw);

    const [thread] = await db.select().from(staffThreads).where(eq(staffThreads.id, b.threadId));
    if (!thread) throw new HttpError(404, "گفت‌وگو یافت نشد.");
    if (thread.type === "broadcast" && !user.isOwner && thread.createdBy !== user.id) {
      throw new HttpError(403, "فقط مالک یا سازنده کانال می‌تواند در کانال یک‌طرفه پیام بفرستد.");
    }

    const [mem] = await db
      .select()
      .from(staffThreadMembers)
      .where(and(eq(staffThreadMembers.threadId, b.threadId), eq(staffThreadMembers.userId, user.id)));
    if (!mem && !user.isOwner) throw new HttpError(403, "عضو این گفت‌وگو نیستید.");

    const [msg] = await db.insert(staffMessages).values({
      threadId: b.threadId,
      senderId: user.id,
      senderName: user.name,
      body: b.body,
      fileId: b.fileId ?? null,
      fileType: b.fileType ?? null,
    }).returning();

    await db.update(staffThreads).set({ updatedAt: new Date() }).where(eq(staffThreads.id, b.threadId));
    return { message: msg };
  }

  if (action === "pin" || action === "delete") {
    const b = z.object({ messageId: z.number().int() }).parse(raw);
    const [m] = await db.select().from(staffMessages).where(eq(staffMessages.id, b.messageId));
    if (!m) throw new HttpError(404, "پیام یافت نشد.");
    if (m.senderId !== user.id && !user.isOwner) throw new HttpError(403, "دسترسی ندارید.");
    if (action === "pin") {
      await db.update(staffMessages).set({ pinned: !m.pinned }).where(eq(staffMessages.id, m.id));
    } else {
      await db.update(staffMessages).set({ deletedAt: new Date() }).where(eq(staffMessages.id, m.id));
    }
    return { ok: true };
  }

  throw new HttpError(400, "عملیات نامعتبر است.");
});
