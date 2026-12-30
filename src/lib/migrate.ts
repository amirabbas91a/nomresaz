import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

import { hasSchemaMarker, markSchemaInCache } from "@/lib/settings";

const SCHEMA_MARKER = "schema_v5";
let migrated = false;
let dashboardSliderMigrated = false;
let migratePromise: Promise<void> | null = null;

export async function ensureUpgradedSchema() {
  if (migrated || hasSchemaMarker(SCHEMA_MARKER)) {
    migrated = true;
    if (!dashboardSliderMigrated) {
      await db.execute(sql`ALTER TABLE announcements ADD COLUMN IF NOT EXISTS show_on_dashboard boolean NOT NULL DEFAULT false`);
      dashboardSliderMigrated = true;
    }
    return;
  }
  if (migratePromise) return migratePromise;

  migratePromise = (async () => {
    const existing = await db.execute(sql`SELECT 1 FROM settings WHERE key = ${SCHEMA_MARKER} LIMIT 1`);
    if (existing.rows.length > 0) {
      migrated = true;
      markSchemaInCache(SCHEMA_MARKER);
      if (!dashboardSliderMigrated) {
        await db.execute(sql`ALTER TABLE announcements ADD COLUMN IF NOT EXISTS show_on_dashboard boolean NOT NULL DEFAULT false`);
        dashboardSliderMigrated = true;
      }
      return;
    }

    await db.execute(sql`
    ALTER TABLE announcements ALTER COLUMN title DROP NOT NULL;
    ALTER TABLE announcements ALTER COLUMN body DROP NOT NULL;
    ALTER TABLE announcements ALTER COLUMN title SET DEFAULT '';
    ALTER TABLE announcements ALTER COLUMN body SET DEFAULT '';
    ALTER TABLE announcements ADD COLUMN IF NOT EXISTS cover_image_url text;
    ALTER TABLE announcements ADD COLUMN IF NOT EXISTS blocks jsonb NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE announcements ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;
    ALTER TABLE announcements ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;
    ALTER TABLE announcements ADD COLUMN IF NOT EXISTS starts_at timestamptz;
    ALTER TABLE announcements ADD COLUMN IF NOT EXISTS ends_at timestamptz;
    ALTER TABLE announcements ADD COLUMN IF NOT EXISTS audience text NOT NULL DEFAULT 'all';
    ALTER TABLE announcements ADD COLUMN IF NOT EXISTS show_on_dashboard boolean NOT NULL DEFAULT false;

    ALTER TABLE notebooks ADD COLUMN IF NOT EXISTS description text;
    ALTER TABLE notebooks ADD COLUMN IF NOT EXISTS cover_image_url text;

    ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url text;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS cover_url text;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS bio text;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy jsonb NOT NULL DEFAULT '{}'::jsonb;

    ALTER TABLE resources ADD COLUMN IF NOT EXISTS grade text;
    ALTER TABLE resources ADD COLUMN IF NOT EXISTS academic_year text;
    ALTER TABLE resources ADD COLUMN IF NOT EXISTS publisher text;
    ALTER TABLE resources ADD COLUMN IF NOT EXISTS cover_image_url text;
    ALTER TABLE resources ADD COLUMN IF NOT EXISTS page_count integer;
    ALTER TABLE resources ADD COLUMN IF NOT EXISTS license_note text;
    ALTER TABLE resources ADD COLUMN IF NOT EXISTS allow_download boolean NOT NULL DEFAULT true;
    ALTER TABLE resources ADD COLUMN IF NOT EXISTS allow_print boolean NOT NULL DEFAULT true;

    ALTER TABLE pages ADD COLUMN IF NOT EXISTS description text;
    ALTER TABLE pages ADD COLUMN IF NOT EXISTS social_image text;
    ALTER TABLE pages ADD COLUMN IF NOT EXISTS access_level text NOT NULL DEFAULT 'public';
    ALTER TABLE pages ADD COLUMN IF NOT EXISTS template text NOT NULL DEFAULT 'standard';
    ALTER TABLE pages ADD COLUMN IF NOT EXISTS versions jsonb NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE pages ADD COLUMN IF NOT EXISTS updated_by uuid REFERENCES users(id) ON DELETE SET NULL;
    ALTER TABLE pages ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

    CREATE TABLE IF NOT EXISTS file_uploads (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      owner_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name text NOT NULL,
      mime text NOT NULL,
      total_size integer NOT NULL,
      chunk_size integer NOT NULL DEFAULT 1048576,
      total_chunks integer NOT NULL,
      uploaded_chunks integer[] NOT NULL DEFAULT '{}',
      is_public boolean NOT NULL DEFAULT false,
      status text NOT NULL DEFAULT 'uploading',
      file_id uuid REFERENCES files(id) ON DELETE SET NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS file_chunks (
      upload_id uuid NOT NULL REFERENCES file_uploads(id) ON DELETE CASCADE,
      chunk_index integer NOT NULL,
      data bytea NOT NULL,
      size integer NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (upload_id, chunk_index)
    );

    CREATE TABLE IF NOT EXISTS football_items (
      id serial PRIMARY KEY,
      kind text NOT NULL DEFAULT 'news',
      title text NOT NULL,
      summary text,
      body text NOT NULL DEFAULT '',
      image_url text,
      video_url text,
      tags text[] NOT NULL DEFAULT '{}',
      author_name text,
      license_note text,
      pinned boolean NOT NULL DEFAULT false,
      status text NOT NULL DEFAULT 'draft',
      published_at timestamptz,
      created_by uuid REFERENCES users(id) ON DELETE SET NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS football_leagues (
      id serial PRIMARY KEY,
      name text NOT NULL,
      season text NOT NULL DEFAULT '۱۴۰۵',
      description text,
      logo_url text,
      standings jsonb NOT NULL DEFAULT '[]'::jsonb,
      status text NOT NULL DEFAULT 'published',
      created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS football_matches (
      id serial PRIMARY KEY,
      league_id integer REFERENCES football_leagues(id) ON DELETE SET NULL,
      home_team text NOT NULL,
      away_team text NOT NULL,
      home_score integer,
      away_score integer,
      match_at timestamptz,
      timezone text NOT NULL DEFAULT 'Asia/Tehran',
      venue text,
      status text NOT NULL DEFAULT 'scheduled',
      source_note text,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS lessons (
      id serial PRIMARY KEY,
      subject_id integer REFERENCES subjects(id) ON DELETE SET NULL,
      grade text NOT NULL DEFAULT 'نهم',
      chapter text,
      topic text,
      title text NOT NULL,
      summary text,
      body text NOT NULL DEFAULT '',
      image_url text,
      video_url text,
      file_id uuid REFERENCES files(id) ON DELETE SET NULL,
      tags text[] NOT NULL DEFAULT '{}',
      read_minutes integer NOT NULL DEFAULT 5,
      author_id uuid REFERENCES users(id) ON DELETE SET NULL,
      author_name text,
      status text NOT NULL DEFAULT 'draft',
      starts_at timestamptz,
      published_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS lesson_progress (
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      lesson_id integer NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      scroll_pct integer NOT NULL DEFAULT 0,
      bookmarked boolean NOT NULL DEFAULT false,
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, lesson_id)
    );

    CREATE TABLE IF NOT EXISTS help_guides (
      id serial PRIMARY KEY,
      title text NOT NULL,
      summary text,
      body text NOT NULL DEFAULT '',
      category text NOT NULL DEFAULT 'start',
      tags text[] NOT NULL DEFAULT '{}',
      video_file_id uuid REFERENCES files(id) ON DELETE SET NULL,
      video_url text,
      thumbnail_url text,
      duration_sec integer,
      visibility text NOT NULL DEFAULT 'public',
      status text NOT NULL DEFAULT 'draft',
      views integer NOT NULL DEFAULT 0,
      sort_order integer NOT NULL DEFAULT 0,
      author_id uuid REFERENCES users(id) ON DELETE SET NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS staff_threads (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      type text NOT NULL DEFAULT 'direct',
      title text NOT NULL DEFAULT 'گفت‌وگو',
      topic text,
      created_by uuid REFERENCES users(id) ON DELETE SET NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS staff_thread_members (
      thread_id uuid NOT NULL REFERENCES staff_threads(id) ON DELETE CASCADE,
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role text NOT NULL DEFAULT 'member',
      last_read_at timestamptz,
      PRIMARY KEY (thread_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS staff_messages (
      id serial PRIMARY KEY,
      thread_id uuid NOT NULL REFERENCES staff_threads(id) ON DELETE CASCADE,
      sender_id uuid REFERENCES users(id) ON DELETE SET NULL,
      sender_name text NOT NULL,
      body text NOT NULL,
      file_id uuid REFERENCES files(id) ON DELETE SET NULL,
      file_type text,
      pinned boolean NOT NULL DEFAULT false,
      edited_at timestamptz,
      deleted_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS library_progress (
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      resource_id integer NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
      last_page integer NOT NULL DEFAULT 1,
      updated_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, resource_id)
    );

    CREATE TABLE IF NOT EXISTS content_reports (
      id serial PRIMARY KEY,
      reporter_id uuid REFERENCES users(id) ON DELETE SET NULL,
      entity_type text NOT NULL,
      entity_id text NOT NULL,
      reason text NOT NULL,
      status text NOT NULL DEFAULT 'open',
      resolution_note text,
      resolved_by uuid REFERENCES users(id) ON DELETE SET NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS notification_reads (
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      notif_key text NOT NULL,
      read_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, notif_key)
    );

    CREATE TABLE IF NOT EXISTS global_notices (
      id serial PRIMARY KEY,
      title text NOT NULL,
      body text NOT NULL,
      kind text NOT NULL DEFAULT 'info',
      image_url text,
      video_url text,
      link text,
      audience text NOT NULL DEFAULT 'all',
      starts_at timestamptz,
      ends_at timestamptz,
      active boolean NOT NULL DEFAULT true,
      created_by uuid REFERENCES users(id) ON DELETE SET NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS study_tasks (
      id serial PRIMARY KEY,
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject_id integer REFERENCES subjects(id) ON DELETE SET NULL,
      title text NOT NULL,
      plan_date text NOT NULL,
      planned_minutes integer NOT NULL DEFAULT 30,
      priority text NOT NULL DEFAULT 'normal',
      done boolean NOT NULL DEFAULT false,
      done_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS study_tasks_user_date_idx ON study_tasks (user_id, plan_date);

    CREATE TABLE IF NOT EXISTS study_logs (
      id serial PRIMARY KEY,
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject_id integer REFERENCES subjects(id) ON DELETE SET NULL,
      log_date text NOT NULL,
      minutes integer NOT NULL,
      note text,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS study_logs_user_date_idx ON study_logs (user_id, log_date);

    CREATE TABLE IF NOT EXISTS assignment_submissions (
      id serial PRIMARY KEY,
      assignment_id integer NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status text NOT NULL DEFAULT 'in_progress',
      body text NOT NULL DEFAULT '',
      file_id uuid REFERENCES files(id) ON DELETE SET NULL,
      feedback text,
      reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at timestamptz,
      submitted_at timestamptz,
      updated_at timestamptz NOT NULL DEFAULT now(),
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE UNIQUE INDEX IF NOT EXISTS assign_sub_unique_idx ON assignment_submissions (assignment_id, user_id);
    CREATE INDEX IF NOT EXISTS assign_sub_status_idx ON assignment_submissions (status);

    CREATE TABLE IF NOT EXISTS resource_bookmarks (
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      resource_id integer NOT NULL REFERENCES resources(id) ON DELETE CASCADE,
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, resource_id)
    );

    CREATE TABLE IF NOT EXISTS tutor_conversations (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject_id integer REFERENCES subjects(id) ON DELETE SET NULL,
      title text NOT NULL DEFAULT 'پرسش جدید',
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS tutor_conv_user_idx ON tutor_conversations (user_id);

    CREATE TABLE IF NOT EXISTS tutor_messages (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      conversation_id uuid NOT NULL REFERENCES tutor_conversations(id) ON DELETE CASCADE,
      role text NOT NULL,
      content text NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS tutor_msg_conv_idx ON tutor_messages (conversation_id);

    INSERT INTO roles (key, name, permissions, is_system)
    VALUES (
      'teacher',
      'معلم / دبیر',
      ARRAY['subjects','library','lessons','assignments','exams','results','announcements','calendar','suggestions']::text[],
      false
    )
    ON CONFLICT (key) DO NOTHING;
  `);
    await db.execute(sql`
      INSERT INTO settings (key, value) VALUES (${SCHEMA_MARKER}, 'true'::jsonb)
      ON CONFLICT (key) DO UPDATE SET value = 'true'::jsonb
    `);
    migrated = true;
    markSchemaInCache(SCHEMA_MARKER);
  })().catch((err) => {
    migratePromise = null;
    throw err;
  });

  return migratePromise;
}
