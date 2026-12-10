import Link from "next/link";
import { notFound } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import { ArrowRight } from "lucide-react";
import { db } from "@/db";
import { helpGuides } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { fa, formatJalali } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { MarkdownView } from "@/components/MarkdownView";

export const dynamic = "force-dynamic";
export const metadata = { title: "راهنما" };

export default async function HelpDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await ensureUpgradedSchema();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();

  const [user, [g]] = await Promise.all([
    getCurrentUser(),
    db.select().from(helpGuides).where(eq(helpGuides.id, id)),
  ]);
  if (!g) notFound();

  const isStaff = (user?.permissions.length ?? 0) > 0;
  if (!isStaff) {
    if (g.status !== "published") notFound();
    if (g.visibility === "staff") notFound();
    if (g.visibility === "auth" && !user) notFound();
  }

  await db.update(helpGuides).set({ views: sql`${helpGuides.views} + 1` }).where(eq(helpGuides.id, id));
  const videoSrc = g.videoFileId ? `/api/files/${g.videoFileId}` : g.videoUrl;

  return (
    <main className="mx-auto grid max-w-4xl gap-5 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link prefetch={false} href="/help" className="btn btn-sm">
          <ArrowRight size={16} />
          بازگشت به راهنما
        </Link>
        <span className="text-xs text-muted">{formatJalali(g.updatedAt)} · {fa(g.views + 1)} بازدید</span>
      </div>

      <article className="glass-solid grid gap-5 overflow-hidden p-6 md:p-8">
        <h1 className="m-0 text-2xl font-extrabold md:text-3xl">{g.title}</h1>
        {g.summary && <p className="m-0 text-sm text-muted">{g.summary}</p>}

        {videoSrc && (
          <video
            src={videoSrc}
            poster={g.thumbnailUrl ?? undefined}
            controls
            playsInline
            preload="metadata"
            className="max-h-[520px] w-full rounded-2xl bg-black shadow-lg"
          />
        )}

        {g.body && <MarkdownView text={g.body} />}
      </article>
    </main>
  );
}
