import { createHash } from "node:crypto";
import { and, desc, eq, ne } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/db";
import { sessions } from "@/db/schema";
import { handler, needUser } from "@/lib/api";
import { SESSION_COOKIE } from "@/lib/auth";

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export const GET = handler(async () => {
  const user = await needUser();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const curHash = token ? sha(token) : "";
  const rows = await db
    .select({ id: sessions.id, tokenHash: sessions.tokenHash, createdAt: sessions.createdAt, expiresAt: sessions.expiresAt })
    .from(sessions)
    .where(eq(sessions.userId, user.id))
    .orderBy(desc(sessions.createdAt))
    .limit(20);
  return {
    items: rows.map((r) => ({
      id: r.id,
      current: r.tokenHash === curHash,
      createdAt: r.createdAt,
      expiresAt: r.expiresAt,
    })),
  };
});

export const DELETE = handler(async () => {
  const user = await needUser();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const curHash = token ? sha(token) : "";
  if (curHash) {
    await db.delete(sessions).where(and(eq(sessions.userId, user.id), ne(sessions.tokenHash, curHash)));
  }
  return { ok: true };
});
