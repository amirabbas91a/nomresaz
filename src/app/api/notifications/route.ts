import { sql } from "drizzle-orm";
import { db } from "@/db";
import { handler, needUser } from "@/lib/api";
import { formatJalali } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getDisabledFeatures } from "@/lib/settings";

export const dynamic = "force-dynamic";

type NotifItem = { id: string; title: string; body: string; href: string; kind: string };

export const GET = handler(async () => {
  await ensureUpgradedSchema();
  const [user, off] = await Promise.all([needUser(), getDisabledFeatures()]);
  const isStaff = user.permissions.length > 0;
  const needAssignments = !off.has("assignments");
  const needCalendar = !off.has("calendar");
  const needAnnouncements = !off.has("announcements");

  const res = await db.execute<{
    assignments: { id: number; title: string; due_date: string | null }[] | null;
    events: { id: number; title: string; starts_at: string }[] | null;
    announcements: { id: number; title: string | null; body: string | null }[] | null;
  }>(sql`
    SELECT
      ${needAssignments
        ? sql`(SELECT coalesce(json_agg(t), '[]'::json) FROM (
            SELECT a.id, a.title, a.due_date FROM assignments a
            WHERE a.status = 'active'
              AND a.due_date >= now()
              AND a.due_date <= now() + interval '3 days'
              AND NOT EXISTS (SELECT 1 FROM assignment_done d WHERE d.assignment_id = a.id AND d.user_id = ${user.id})
            ORDER BY a.due_date ASC LIMIT 4
          ) t)`
        : sql`'[]'::json`} AS assignments,
      ${needCalendar
        ? sql`(SELECT coalesce(json_agg(t), '[]'::json) FROM (
            SELECT id, title, starts_at FROM events
            WHERE starts_at >= now() AND starts_at <= now() + interval '2 days'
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
        : sql`'[]'::json`} AS announcements
  `);

  const row = res.rows[0];
  const items: NotifItem[] = [];
  for (const a of row?.assignments ?? []) {
    items.push({ id: `a${a.id}`, kind: "assignment", title: `مهلت تکلیف: ${a.title}`, body: `تا ${formatJalali(a.due_date, true)}`, href: "/assignments" });
  }
  for (const e of row?.events ?? []) {
    items.push({ id: `e${e.id}`, kind: "event", title: `یادآوری: ${e.title}`, body: formatJalali(e.starts_at, true), href: "/calendar" });
  }
  for (const a of row?.announcements ?? []) {
    items.push({ id: `n${a.id}`, kind: "announcement", title: a.title || "اطلاعیه", body: a.body || "", href: `/announcements/${a.id}` });
  }
  return { items };
});
