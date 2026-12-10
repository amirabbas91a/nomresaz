import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";

let migrated = false;

export async function ensureUpgradedSchema() {
  if (migrated) return;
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
    ALTER TABLE notebooks ADD COLUMN IF NOT EXISTS description text;
    ALTER TABLE notebooks ADD COLUMN IF NOT EXISTS cover_image_url text;
  `);
  migrated = true;
}
