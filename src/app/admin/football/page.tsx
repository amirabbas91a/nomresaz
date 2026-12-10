import { desc } from "drizzle-orm";
import { db } from "@/db";
import { footballItems, footballLeagues, footballMatches } from "@/db/schema";
import { requireAdminPage } from "@/lib/auth";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { AdminFootballManager } from "@/components/AdminFootballManager";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "مدیریت لذت فوتبال" };

export default async function AdminFootballPage() {
  await requireAdminPage("football");
  await ensureUpgradedSchema();
  const [items, leagues, matches] = await Promise.all([
    db.select().from(footballItems).orderBy(desc(footballItems.createdAt)).limit(100),
    db.select().from(footballLeagues).orderBy(desc(footballLeagues.createdAt)).limit(50),
    db.select().from(footballMatches).orderBy(desc(footballMatches.updatedAt)).limit(100),
  ]);
  return (
    <>
      <PageHeader title="مدیریت لذت فوتبال" subtitle="ثبت اخبار، گزارش‌ها، مسابقات و لیگ‌ها با منبع و زمان مشخص" />
      <AdminFootballManager
        items={items.map((i) => ({ id: i.id, kind: i.kind, title: i.title, status: i.status, createdAt: i.createdAt.toISOString() }))}
        leagues={leagues.map((l) => ({ id: l.id, name: l.name, season: l.season }))}
        matches={matches.map((m) => ({ id: m.id, homeTeam: m.homeTeam, awayTeam: m.awayTeam, homeScore: m.homeScore, awayScore: m.awayScore, status: m.status }))}
      />
    </>
  );
}
