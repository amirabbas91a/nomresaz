import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { pages } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getSite } from "@/lib/settings";
import { Logo } from "@/components/Logo";
import { PageBlocks } from "@/components/PageBlocks";
import { ThemeToggle } from "@/components/ThemeToggle";

export const dynamic = "force-dynamic";

export default async function PublicPage({ params }: { params: Promise<{ slug: string }> }) {
  await ensureUpgradedSchema();
  const slug = decodeURIComponent((await params).slug);
  const [[p], site, user] = await Promise.all([
    db.select().from(pages).where(and(eq(pages.slug, slug), eq(pages.status, "published"))),
    getSite(),
    getCurrentUser(),
  ]);
  if (!p) notFound();
  if (p.accessLevel === "auth" && !user) redirect("/login");
  if (p.accessLevel === "staff" && (!user || user.permissions.length === 0)) notFound();

  return (
    <>
      <header className="topbar-wrap sticky top-0 z-30">
        <div className="glass-float topbar mx-auto flex max-w-[960px] items-center justify-between">
          <Link href="/" className="topbar-logo flex items-center"><Logo name={site.siteName} /></Link>
          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <Link href={user ? "/dashboard" : "/login"} className="btn btn-primary btn-sm">{user ? "داشبورد" : "ورود به سامانه"}</Link>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-[960px] px-4 py-8 sm:py-10"><PageBlocks blocks={p.blocks} /></main>
    </>
  );
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  await ensureUpgradedSchema();
  const slug = decodeURIComponent((await params).slug);
  const [p] = await db.select({ t: pages.title, d: pages.description }).from(pages).where(and(eq(pages.slug, slug), eq(pages.status, "published")));
  return { title: p?.t ?? "صفحه", description: p?.d ?? undefined };
}
