import Link from "next/link";
import { sql, type SQL } from "drizzle-orm";
import { Search as SearchIcon } from "lucide-react";
import { db } from "@/db";
import { requireUser } from "@/lib/auth";
import { gate } from "@/lib/gate";
import { fa } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getDisabledFeatures } from "@/lib/settings";
import { Empty, PageHeader } from "@/components/ui";

export const metadata = { title: "جست‌وجو" };
type Hit = { type: string; title: string; snippet: string | null; href: string };

const TYPES: Record<string, string> = {
  lessons: "درس‌خانه",
  library: "کتابخانه",
  notebook: "نکته‌نامه",
  tips: "نکته‌های درسی",
  notes: "یادداشت‌های من",
  assignments: "تکالیف",
  exams: "آزمون‌ها",
  announcements: "اطلاعیه‌ها",
  programs: "برنامه‌ها",
  events: "تقویم",
  pages: "صفحه‌ها",
};

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string; type?: string }> }) {
  await ensureUpgradedSchema();
  const [user, sp, off] = await Promise.all([requireUser(), searchParams, getDisabledFeatures()]);
  await gate("search");
  const q = (sp.q ?? "").trim().slice(0, 100);
  const type = sp.type && TYPES[sp.type] ? sp.type : undefined;
  const isStaff = user.permissions.length > 0;

  let allHits: Hit[] = [];
  if (q.length >= 2) {
    const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
    const parts: SQL[] = [];

    parts.push(sql`(
      SELECT 'lessons'::text AS type, title, coalesce(summary, left(body, 120)) AS snippet, '/lessons/' || id AS href
      FROM lessons
      WHERE status = 'published' AND (title ILIKE ${like} OR body ILIKE ${like} OR chapter ILIKE ${like})
      LIMIT 8
    )`);

    if (!off.has("library")) {
      parts.push(sql`(
        SELECT 'library'::text AS type, title, left(description, 120) AS snippet, ${`/library?q=${encodeURIComponent(q)}`}::text AS href
        FROM resources
        WHERE status = 'published' AND (title ILIKE ${like} OR description ILIKE ${like} OR chapter ILIKE ${like})
        LIMIT 8
      )`);
    }
    if (!off.has("notebook")) {
      parts.push(sql`(
        SELECT 'notebook'::text AS type, title, left(content, 120) AS snippet, '/notebook/' || id AS href
        FROM notebooks
        WHERE (status = 'published' OR user_id = ${user.id}) AND (title ILIKE ${like} OR content ILIKE ${like})
        LIMIT 8
      )`);
    }
    if (!off.has("tips")) {
      parts.push(sql`(
        SELECT 'tips'::text AS type, title, left(body, 120) AS snippet, ${`/tips?q=${encodeURIComponent(q)}`}::text AS href
        FROM tips
        WHERE status = 'published' AND (title ILIKE ${like} OR body ILIKE ${like} OR topic ILIKE ${like})
        LIMIT 8
      )`);
    }
    if (!off.has("notes")) {
      parts.push(sql`(
        SELECT 'notes'::text AS type, title, left(body, 120) AS snippet, '/notes'::text AS href
        FROM notes
        WHERE user_id = ${user.id} AND (title ILIKE ${like} OR body ILIKE ${like})
        LIMIT 8
      )`);
    }
    if (!off.has("assignments")) {
      parts.push(sql`(
        SELECT 'assignments'::text AS type, title, left(description, 120) AS snippet, '/assignments'::text AS href
        FROM assignments
        WHERE status = 'active' AND (title ILIKE ${like} OR description ILIKE ${like})
        LIMIT 8
      )`);
    }
    if (!off.has("exams")) {
      parts.push(sql`(
        SELECT 'exams'::text AS type, title, left(description, 120) AS snippet, '/exams/' || id AS href
        FROM exams
        WHERE status = 'published' AND (title ILIKE ${like} OR description ILIKE ${like})
        LIMIT 8
      )`);
    }
    if (!off.has("announcements")) {
      parts.push(sql`(
        SELECT 'announcements'::text AS type, coalesce(nullif(title, ''), 'اطلاعیه') AS title, left(body, 120) AS snippet, '/announcements/' || id AS href
        FROM announcements
        WHERE status = 'published' AND active = true
          AND (starts_at IS NULL OR starts_at <= now())
          AND (ends_at IS NULL OR ends_at >= now())
          ${isStaff ? sql`` : sql`AND audience IN ('all', 'students')`}
          AND (title ILIKE ${like} OR body ILIKE ${like})
        LIMIT 8
      )`);
    }
    if (!off.has("contests")) {
      parts.push(sql`(
        SELECT 'programs'::text AS type, title, left(body, 120) AS snippet, '/contests'::text AS href
        FROM programs
        WHERE active = true AND (title ILIKE ${like} OR body ILIKE ${like})
        LIMIT 8
      )`);
    }
    if (!off.has("calendar")) {
      parts.push(sql`(
        SELECT 'events'::text AS type, title, left(description, 120) AS snippet, '/calendar'::text AS href
        FROM events
        WHERE title ILIKE ${like} OR description ILIKE ${like}
        ORDER BY starts_at DESC
        LIMIT 8
      )`);
    }
    parts.push(sql`(
      SELECT 'pages'::text AS type, title, left(description, 120) AS snippet, '/p/' || slug AS href
      FROM pages
      WHERE status = 'published'
        ${isStaff ? sql`` : sql`AND access_level IN ('public', 'auth')`}
        AND title ILIKE ${like}
      LIMIT 8
    )`);

    const unionQuery = sql.join(parts, sql` UNION ALL `);
    const res = await db.execute<Hit>(unionQuery);
    allHits = res.rows;
  }

  const counts = allHits.reduce<Record<string, number>>((a, h) => ({ ...a, [h.type]: (a[h.type] ?? 0) + 1 }), {});
  const hits = type ? allHits.filter((h) => h.type === type) : allHits;

  return (
    <>
      <PageHeader title="جست‌وجوی سراسری" subtitle="فقط محتوایی که اجازه دیدنش را دارید نمایش داده می‌شود." />
      <form className="glass mb-4 flex gap-2 p-3" role="search">
        <div className="relative min-w-0 flex-1">
          <SearchIcon size={17} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint" />
          <input name="q" defaultValue={q} className="input !ps-10" placeholder="حداقل ۲ نویسه…" aria-label="عبارت جست‌وجو" autoFocus />
        </div>
        {type && <input type="hidden" name="type" value={type} />}
        <button className="btn btn-primary flex-none">جست‌وجو</button>
      </form>
      {q.length >= 2 && (
        <div className="chip-row mb-5">
          <Link className="chip" aria-pressed={!type} href={`/search?q=${encodeURIComponent(q)}`}>
            همه ({fa(allHits.length)})
          </Link>
          {Object.entries(TYPES).map(([k, l]) =>
            counts[k] ? (
              <Link key={k} className="chip" aria-pressed={type === k} href={`/search?q=${encodeURIComponent(q)}&type=${k}`}>
                {l} ({fa(counts[k])})
              </Link>
            ) : null,
          )}
        </div>
      )}
      {q.length < 2 ? (
        <Empty title="عبارتی وارد کنید" text="در درس‌خانه، کتابخانه، نکته‌نامه، نکته‌ها، تکالیف، آزمون‌ها و… جست‌وجو می‌شود." />
      ) : hits.length === 0 ? (
        <Empty title="نتیجه‌ای یافت نشد" />
      ) : (
        <div className="grid gap-3">
          {hits.map((h, i) => (
            <Link key={`${h.type}-${i}`} href={h.href} className="glass card-hover block p-4">
              <div className="flex items-center gap-2">
                <span className="badge badge-info flex-none">{TYPES[h.type] ?? h.type}</span>
                <span className="min-w-0 truncate font-extrabold">{h.title}</span>
              </div>
              {h.snippet && <p className="m-0 mt-1 line-clamp-2 text-sm text-muted">{h.snippet}</p>}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
