import { count } from "drizzle-orm";
import { db } from "@/db";
import { roles, subjects } from "@/db/schema";
import { DEFAULT_ROLES } from "./permissions";

// Initial editable data. Everything here can be changed from the admin panel.
const INITIAL_SUBJECTS: { name: string; teacher: string | null }[] = [
  { name: "فارسی", teacher: "استاد قاسمی" },
  { name: "علوم", teacher: "استاد صادقی" },
  { name: "معارف", teacher: "آقای آبادی" },
  { name: "فن بیان", teacher: "آقای عابدی" },
  { name: "کمک‌های اولیه", teacher: "آقای جباری" },
  { name: "مشاوره", teacher: "آقای عاطفی‌پور" },
  { name: "نگارش", teacher: "آقای صابری" },
];

let seeded = false;

export async function ensureSeed() {
  if (seeded) return;
  await db.insert(roles).values(DEFAULT_ROLES).onConflictDoNothing();
  const [{ n }] = await db.select({ n: count() }).from(subjects);
  if (n === 0) {
    await db.insert(subjects).values(INITIAL_SUBJECTS.map((s, i) => ({ ...s, sortOrder: i + 1 })));
  }
  seeded = true;
}
