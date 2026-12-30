import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

// Idempotent DDL for the redesigned «نکته‌های درسی» section. Kept separate from
// migrate.ts so settings.ts can call it before any subjects query (the subjects
// table gains an `icon` column that drizzle selects everywhere).
let done = false;
let promise: Promise<void> | null = null;

const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
const AR_DIGITS = "٠١٢٣٤٥٦٧٨٩";

export function parseFaNumber(text: string): number | null {
  const normalized = text.replace(/[۰-۹٠-٩]/g, (d) => {
    const fa = FA_DIGITS.indexOf(d);
    return String(fa >= 0 ? fa : AR_DIGITS.indexOf(d));
  });
  const m = normalized.match(/\d+/);
  return m ? Number(m[0]) : null;
}

async function backfillChapters() {
  // Existing tips only carry a free-text chapter label (e.g. «۱ و ۲»). Turn each
  // distinct label into a real book-lesson row and link the tips to it, so old
  // content shows up in the new subject → book lesson → tip flow untouched.
  const rows = await db.execute<{ subject_id: number | null; chapter: string }>(sql`
    SELECT DISTINCT subject_id, chapter FROM tips
    WHERE chapter_id IS NULL AND chapter IS NOT NULL AND btrim(chapter) <> ''
  `);
  for (const row of rows.rows) {
    const label = row.chapter.trim();
    const number = parseFaNumber(label) ?? 1;
    const title = /درس|فصل/.test(label) ? label : `درس ${label}`;
    const existing = await db.execute<{ id: number }>(sql`
      SELECT id FROM tip_chapters
      WHERE subject_id IS NOT DISTINCT FROM ${row.subject_id} AND title = ${title}
      LIMIT 1
    `);
    let chapterId = existing.rows[0]?.id;
    if (!chapterId) {
      const inserted = await db.execute<{ id: number }>(sql`
        INSERT INTO tip_chapters (subject_id, number, title, sort_order)
        VALUES (${row.subject_id}, ${number}, ${title}, ${number})
        RETURNING id
      `);
      chapterId = inserted.rows[0].id;
    }
    await db.execute(sql`
      UPDATE tips SET chapter_id = ${chapterId}
      WHERE chapter_id IS NULL AND chapter = ${row.chapter}
        AND subject_id IS NOT DISTINCT FROM ${row.subject_id}
    `);
  }
}

export async function ensureTipsSchema() {
  if (done) return;
  if (promise) return promise;
  promise = (async () => {
    await db.execute(sql`
      ALTER TABLE subjects ADD COLUMN IF NOT EXISTS icon text;

      CREATE TABLE IF NOT EXISTS tip_chapters (
        id serial PRIMARY KEY,
        subject_id integer REFERENCES subjects(id) ON DELETE CASCADE,
        number integer NOT NULL DEFAULT 1,
        title text NOT NULL,
        icon text,
        sort_order integer NOT NULL DEFAULT 0,
        active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS tip_chapters_subject_idx ON tip_chapters (subject_id);

      ALTER TABLE tips ADD COLUMN IF NOT EXISTS chapter_id integer REFERENCES tip_chapters(id) ON DELETE SET NULL;
      ALTER TABLE tips ADD COLUMN IF NOT EXISTS icon text;
      ALTER TABLE tips ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;
      ALTER TABLE tips ADD COLUMN IF NOT EXISTS source_file_id uuid REFERENCES files(id) ON DELETE SET NULL;
      ALTER TABLE tips ADD COLUMN IF NOT EXISTS source_page integer;

      CREATE TABLE IF NOT EXISTS tip_progress (
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        tip_id integer NOT NULL REFERENCES tips(id) ON DELETE CASCADE,
        studied_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, tip_id)
      );
      CREATE INDEX IF NOT EXISTS tip_progress_user_idx ON tip_progress (user_id);
    `);
    await backfillChapters();
    done = true;
  })().catch((err) => {
    promise = null;
    throw err;
  });
  return promise;
}
