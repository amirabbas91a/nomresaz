import { sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { notificationReads } from "@/db/schema";
import { handler, needUser, readJson } from "@/lib/api";
import { formatJalali } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getDisabledFeatures } from "@/lib/settings";

export const dynamic = "force-dynamic";

type NotifItem = { id: string; title: string; body: string; href: string; kind: string; read: boolean };

export const GET = handler(async () => {
  await ensureUpgradedSchema();
  const [user, off] = await Promise.all([needUser(), getDisabledFeatures()]);
  const isStaff = user.permissions.length > 0;
  const needAssignments = !off.has("assignments");
  const needExams = !off.has("exams");
  const needCalendar = !off.has("calendar");
  const needAnnouncements = !off.has("announcements");

  const res = await db.execute<{
    assignments: { id: number; title: string; due_date: string | null }[] | null;
    exams: { id: number; title: string; ends_at: string | null }[] | null;
    events: { id: number; title: string; starts_at: string }[] | null;
    announcements: { id: number; title: string | null; body: string | null }[] | null;
    reviews: { id: number; assignment_id: number; title: string; status: string }[] | null;
    reads: string[] | null;
  }>(sql`
    SELECT
      ${needAssignments
        ? sql`(SELECT coalesce(json_agg(t), '[]'::json) FROM (
            SELECT a.id, a.title, a.due_date FROM assignments a
            WHERE a.status = 'active'
              AND a.due_date >= now()
              AND a.due_date <= now() + interval '4 days'
              AND NOT EXISTS (SELECT 1 FROM assignment_done d WHERE d.assignment_id = a.id AND d.user_id = ${user.id})
            ORDER BY a.due_date ASC LIMIT 4
          ) t)`
        : sql`'[]'::json`} AS assignments,
      ${needExams
        ? sql`(SELECT coalesce(json_agg(t), '[]'::json) FROM (
            SELECT e.id, e.title, e.ends_at FROM exams e
            WHERE e.status = 'published'
              AND (e.starts_at IS NULL OR e.starts_at <= now())
              AND (e.ends_at IS NULL OR e.ends_at >= now())
              AND NOT EXISTS (SELECT 1 FROM exam_attempts a WHERE a.exam_id = e.id AND a.user_id = ${user.id} AND a.status IN ('submitted','graded'))
            ORDER BY e.created_at DESC LIMIT 3
          ) t)`
        : sql`'[]'::json`} AS exams,
      ${needCalendar
        ? sql`(SELECT coalesce(json_agg(t), '[]'::json) FROM (
            SELECT id, title, starts_at FROM events
            WHERE starts_at >= now() AND starts_at <= now() + interval '3 days'
            ORDER BY starts_at ASC LIMIT 3
          ) t)`
        : sql`'[]'::json`} AS events,
      ${needAnnouncements
        ? sql`(SELECT coalesce(json_agg(t), '[]'::json) FROM (
            SELECT id, title, body FROM announcements
            WHERE status = 'published' AND active = true
              AND (starts_at IS NULL OR starts_at <= now())
              AND (ends_at IS NULL OR ends_at >= now())
              ${isStaff ? sql`` : sql`AND audience IN ('all', 'students')`}
            ORDER BY pinned DESC, created_at DESC LIMIT 4
          ) t)`
        : sql`'[]'::json`} AS announcements,
      ${needAssignments
        ? sql`(SELECT coalesce(json_agg(t), '[]'::json) FROM (
            SELECT s.id, s.assignment_id, a.title, s.status
            FROM assignment_submissions s
            INNER JOIN assignments a ON a.id = s.assignment_id
            WHERE s.user_id = ${user.id}
              AND s.status IN ('reviewed', 'needs_revision')
              AND s.reviewed_at > now() - interval '14 days'
            ORDER BY s.reviewed_at DESC LIMIT 3
          ) t)`
        : sql`'[]'::json`} AS reviews,
      (SELECT coalesce(json_agg(notif_key), '[]'::json) FROM notification_reads WHERE user_id = ${user.id}) AS reads
  `);

  const row = res.rows[0];
  const readSet = new Set(row?.reads ?? []);
  const items: NotifItem[] = [];

  for (const r of row?.reviews ?? []) {
    const id = `r${r.id}-${r.status}`;
    items.push({
      id,
      kind: "review",
      title: r.status === "reviewed" ? `تکلیف بررسی شد: ${r.title}` : `نیازمند اصلاح: ${r.title}`,
      body: "بازخورد معلم برای این تکلیف ثبت شده است.",
      href: "/assignments",
      read: readSet.has(id),
    });
  }
  for (const ex of row?.exams ?? []) {
    const id = `x${ex.id}`;
    items.push({
      id,
      kind: "exam",
      title: `آزمون فعال: ${ex.title}`,
      body: ex.ends_at ? `مهلت تا ${formatJalali(ex.ends_at, true)}` : "آماده شرکت در آزمون",
      href: `/exams/${ex.id}`,
      read: readSet.has(id),
    });
  }
  for (const a of row?.assignments ?? []) {
    const id = `a${a.id}`;
    items.push({
      id,
      kind: "assignment",
      title: `مهلت تکلیف: ${a.title}`,
      body: `تا ${formatJalali(a.due_date, true)}`,
      href: "/assignments",
      read: readSet.has(id),
    });
  }
  for (const e of row?.events ?? []) {
    const id = `e${e.id}`;
    items.push({
      id,
      kind: "event",
      title: `یادآوری: ${e.title}`,
      body: formatJalali(e.starts_at, true),
      href: "/calendar",
      read: readSet.has(id),
    });
  }
  for (const a of row?.announcements ?? []) {
    const id = `n${a.id}`;
    items.push({
      id,
      kind: "announcement",
      title: a.title || "اطلاعیه",
      body: a.body || "",
      href: `/announcements/${a.id}`,
      read: readSet.has(id),
    });
  }

  const unreadCount = items.filter((i) => !i.read).length;
  return { items, unreadCount };
});

const markSchema = z.object({
  keys: z.array(z.string().trim().min(1).max(80)).min(1).max(50),
});

export const POST = handler(async (req) => {
  await ensureUpgradedSchema();
  const user = await needUser();
  const { keys } = markSchema.parse(await readJson(req));
  await db
    .insert(notificationReads)
    .values(keys.map((notifKey) => ({ userId: user.id, notifKey })))
    .onConflictDoNothing();
  return { ok: true };
});
