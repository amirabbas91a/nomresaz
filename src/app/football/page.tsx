import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { ArrowRight, Calendar, Newspaper, Trophy, Users } from "lucide-react";
import { db } from "@/db";
import { footballItems, footballLeagues, footballMatches } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { fa, formatJalali } from "@/lib/jalali";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { MarkdownView } from "@/components/MarkdownView";
import { Empty } from "@/components/ui";

export const dynamic = "force-dynamic";
export const metadata = { title: "لذت فوتبال" };

const KINDS: Record<string, string> = {
  all: "همه",
  news: "اخبار",
  report: "گزارش",
  video: "ویدئو",
  player: "بازیکنان",
  analysis: "تحلیل",
};

const MATCH_STATUS: Record<string, string> = {
  scheduled: "برنامه‌ریزی‌شده",
  live: "در حال برگزاری",
  finished: "پایان‌یافته",
  postponed: "معوق",
};

export default async function FootballPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  await ensureUpgradedSchema();
  const [user, sp] = await Promise.all([getCurrentUser(), searchParams]);
  const kind = sp.kind && KINDS[sp.kind] ? sp.kind : "all";

  const [items, leagues, matches] = await Promise.all([
    db.select().from(footballItems).where(eq(footballItems.status, "published")).orderBy(desc(footballItems.pinned), desc(footballItems.createdAt)).limit(40),
    db.select().from(footballLeagues).where(eq(footballLeagues.status, "published")).orderBy(desc(footballLeagues.createdAt)).limit(10),
    db.select().from(footballMatches).orderBy(desc(footballMatches.updatedAt)).limit(20),
  ]);

  const filtered = kind === "all" ? items : items.filter((i) => i.kind === kind);

  return (
    <main id="main-content" className="mx-auto max-w-[1200px] px-4 py-8">
      {/* Stadium-inspired Hero */}
      <section className="relative mb-8 overflow-hidden rounded-3xl border border-emerald-400/25 bg-gradient-to-bl from-[#062e26] via-[#0a1f44] to-[#08122b] p-6 text-white shadow-xl md:p-10">
        <div className="pointer-events-none absolute -end-20 -top-20 h-64 w-64 rounded-full bg-emerald-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 start-10 h-64 w-64 rounded-full bg-blue-500/25 blur-3xl" />
        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-extrabold text-emerald-200">
              <Trophy size={14} /> فضای ورزشی نمره‌ساز
            </span>
            <h1 className="m-0 text-3xl font-extrabold md:text-4xl">لذت فوتبال</h1>
            <p className="mb-0 mt-2 max-w-xl text-sm text-blue-100/85">اخبار، گزارش‌ها، تحلیل‌های فنی، جدول لیگ‌ها و نتایج تأییدشده مسابقات فوتبال.</p>
          </div>
          <Link prefetch={false} href={user ? "/dashboard" : "/"} className="btn bg-white/15 text-white hover:bg-white/25">
            <ArrowRight size={16} />
            {user ? "بازگشت به داشبورد" : "صفحه اصلی"}
          </Link>
        </div>
      </section>

      {/* Filter Chips */}
      <div className="chip-row mb-6">
        {Object.entries(KINDS).map(([k, l]) => (
          <Link prefetch={false} key={k} href={k === "all" ? "/football" : `/football?kind=${k}`} className="chip" aria-pressed={kind === k}>{l}</Link>
        ))}
      </div>

      <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr]">
        {/* News / Reports / Videos / Players */}
        <section className="grid content-start gap-4">
          <h2 className="m-0 flex items-center gap-2 text-lg font-extrabold"><Newspaper size={19} className="text-brand" />مطالب و گزارش‌ها</h2>
          {filtered.length === 0 ? (
            <Empty title="هنوز مطلبی منتشر نشده است" text="مدیران ورزشی می‌توانند از پنل مدیریت مطالب و تحلیل‌ها را اضافه کنند." />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {filtered.map((it) => (
                <article key={it.id} className="glass-solid flex flex-col overflow-hidden">
                  {it.imageUrl && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img src={it.imageUrl} alt={it.title} loading="lazy" className="h-44 w-full object-cover" />
                  )}
                  {it.videoUrl && !it.imageUrl && (
                    <video src={it.videoUrl} controls playsInline preload="metadata" className="h-44 w-full bg-black" />
                  )}
                  <div className="flex flex-1 flex-col p-5">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="badge badge-info">{KINDS[it.kind] ?? it.kind}</span>
                      <span className="text-xs text-faint">{formatJalali(it.publishedAt ?? it.createdAt)}</span>
                    </div>
                    <h3 className="m-0 font-extrabold">{it.title}</h3>
                    {it.summary && it.summary.trim() !== it.body.trim() && (
                      <p className="mb-0 mt-2 text-sm text-muted">{it.summary}</p>
                    )}
                    {it.body && (
                      <div className="mb-0 mt-2 line-clamp-5 text-sm leading-7 text-muted [&_.prose-fa]:text-sm [&_.prose-fa]:leading-7 [&_.prose-fa_p]:m-0">
                        <MarkdownView text={it.body} />
                      </div>
                    )}
                    {it.licenseNote && <div className="mt-auto pt-3 text-[11px] text-faint">منبع: {it.licenseNote}</div>}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Matches & Leagues */}
        <aside className="grid content-start gap-6">
          <section className="glass-solid grid gap-3 p-5">
            <h2 className="m-0 flex items-center gap-2 text-base font-extrabold"><Calendar size={18} className="text-brand" />برنامه و نتایج مسابقات</h2>
            {matches.length === 0 ? (
              <p className="m-0 text-sm text-muted">مسابقه‌ای ثبت نشده است.</p>
            ) : (
              <div className="grid gap-3">
                {matches.map((m) => (
                  <div key={m.id} className="glass-2 p-3.5 text-sm">
                    <div className="mb-1 flex items-center justify-between text-xs text-muted">
                      <span>{m.matchAt ? `${formatJalali(m.matchAt, true)} (${m.timezone})` : "زمان نامشخص"}</span>
                      <span className="badge">{MATCH_STATUS[m.status] ?? m.status}</span>
                    </div>
                    <div className="flex items-center justify-between font-extrabold">
                      <span>{m.homeTeam}</span>
                      <span className="num rounded-lg bg-[var(--brand-soft)] px-2.5 py-0.5 text-brand">
                        {m.homeScore !== null && m.awayScore !== null ? `${fa(m.homeScore)} - ${fa(m.awayScore)}` : "vs"}
                      </span>
                      <span>{m.awayTeam}</span>
                    </div>
                    {(m.venue || m.sourceNote) && (
                      <div className="mt-1.5 text-[11px] text-faint">{[m.venue, m.sourceNote].filter(Boolean).join(" · ")}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {leagues.map((lg) => (
            <section key={lg.id} className="glass-solid grid gap-3 p-5">
              <div className="flex items-center justify-between">
                <h2 className="m-0 flex items-center gap-2 text-base font-extrabold"><Users size={18} className="text-brand" />{lg.name}</h2>
                <span className="badge">{lg.season}</span>
              </div>
              {lg.description && <p className="m-0 text-xs text-muted">{lg.description}</p>}
              {lg.standings.length > 0 && (
                <div className="tbl-wrap">
                  <table className="tbl text-xs">
                    <thead><tr><th>تیم</th><th>بازی</th><th>تفاضل</th><th>امتیاز</th></tr></thead>
                    <tbody>
                      {lg.standings.map((r, i) => (
                        <tr key={i}>
                          <td className="font-bold">{r.team}</td>
                          <td className="num">{fa(r.played)}</td>
                          <td className="num">{fa(r.gf - r.ga)}</td>
                          <td className="num font-extrabold text-brand">{fa(r.points)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
        </aside>
      </div>
    </main>
  );
}
