import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { assignmentDone, assignments, assignmentSubmissions, files } from "@/db/schema";
import { handler, HttpError, needFeature, needPerm, needUser, readJson } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { awardPoints, checkBadges } from "@/lib/points";

type Ctx = { params: Promise<{ id: string }> };

const submitSchema = z.object({
  body: z.string().trim().max(8000).default(""),
  fileId: z.string().uuid().nullable().optional(),
  status: z.enum(["in_progress", "submitted"]).default("submitted"),
});

export const POST = handler<Ctx>(async (req, ctx) => {
  await ensureUpgradedSchema();
  const user = await needUser();
  await needFeature("assignments");
  const assignmentId = Number((await ctx.params).id);
  if (!Number.isInteger(assignmentId) || assignmentId <= 0) throw new HttpError(400, "شناسه نامعتبر");
  const [assignment] = await db.select({ id: assignments.id, title: assignments.title }).from(assignments).where(eq(assignments.id, assignmentId));
  if (!assignment) throw new HttpError(404, "تکلیف یافت نشد.");

  const b = submitSchema.parse(await readJson(req));
  if (b.status === "submitted" && !b.body.trim() && !b.fileId) {
    throw new HttpError(400, "برای ارسال، متن پاسخ یا یک فایل پیوست وارد کنید.");
  }

  if (b.fileId) {
    const [f] = await db.select({ id: files.id, ownerId: files.ownerId }).from(files).where(eq(files.id, b.fileId));
    if (!f || (f.ownerId !== user.id && user.permissions.length === 0)) {
      throw new HttpError(403, "فایل پیوست متعلق به شما نیست.");
    }
  }

  const now = new Date();
  const [row] = await db
    .insert(assignmentSubmissions)
    .values({
      assignmentId,
      userId: user.id,
      status: b.status,
      body: b.body,
      fileId: b.fileId ?? null,
      submittedAt: b.status === "submitted" ? now : null,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [assignmentSubmissions.assignmentId, assignmentSubmissions.userId],
      set: {
        status: b.status,
        body: b.body,
        fileId: b.fileId ?? null,
        ...(b.status === "submitted" ? { submittedAt: now } : {}),
        updatedAt: now,
      },
    })
    .returning();

  if (b.status === "submitted") {
    await db.insert(assignmentDone).values({ userId: user.id, assignmentId }).onConflictDoNothing();
    await awardPoints({ userId: user.id, kind: "assignment", refId: assignmentId, points: 10, reason: `ارسال پاسخ «${assignment.title}»` });
    await checkBadges(user.id);
  }

  return { ok: true, submission: row };
});

const reviewSchema = z.object({
  submissionId: z.number().int().positive(),
  status: z.enum(["reviewed", "needs_revision"]),
  feedback: z.string().trim().max(4000).default(""),
});

export const PATCH = handler<Ctx>(async (req, ctx) => {
  await ensureUpgradedSchema();
  const reviewer = await needPerm("assignments");
  const assignmentId = Number((await ctx.params).id);
  if (!Number.isInteger(assignmentId) || assignmentId <= 0) throw new HttpError(400, "شناسه نامعتبر");
  const b = reviewSchema.parse(await readJson(req));

  const [row] = await db
    .update(assignmentSubmissions)
    .set({
      status: b.status,
      feedback: b.feedback || null,
      reviewedBy: reviewer.id,
      reviewedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(and(eq(assignmentSubmissions.id, b.submissionId), eq(assignmentSubmissions.assignmentId, assignmentId)))
    .returning();
  if (!row) throw new HttpError(404, "تحویل تکلیف یافت نشد.");

  await logAudit({ user: reviewer, action: "assignment.submission.review", entity: "assignment_submissions", entityId: String(row.id), reason: b.status });
  return { ok: true, submission: row };
});
