import Link from "next/link";
import type { ReactNode } from "react";
import { and, asc, desc, eq, gte, isNull, lte, or, sql } from "drizzle-orm";
import { ArrowLeft, BookOpen, CalendarDays, ExternalLink, NotebookPen, Send, Sparkles } from "lucide-react";
import { db } from "@/db";
import { ads, announcements, assignments, contests, events, exams, notebooks, programs, resources, subjects, surveys, users } from "@/db/schema";
import type { SessionUser } from "@/lib/auth";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getHomeSections, getSetting } from "@/lib/settings";
import { formatJalali } from "@/lib/jalali";
import { AnnouncementSlider } from "./AnnouncementSlider";
import { SectionTitle } from "./ui";

function Card({ title, more, children }: { title: string; more?: string; children: ReactNode }) {
  return (
    <section className="fade-up">
      <SectionTitle right={more ? <Link prefetch={false} href={more} className="inline-flex items-center gap-1 text-sm font-bold text-brand">مشاهده همه<ArrowLeft size={15} /></Link> : undefined}>{title}</SectionTitle>
      {children}
    </section>
  );
}

const windowOk = (s: typeof exams.startsAt, e: typeof exams.endsAt, now: Date) => and(or(isNull(s), lte(s, now)), or(isNull(e), gte(e, now)));

export async function HomeSections({ user, off }: { user: SessionUser | null; off: Set<string> }) {
  await ensureUpgradedSchema();
  const [sectionsAll, baleUrl] = await Promise.all([
    getHomeSections(),
    getSetting("bale_url", "https://ble.ir/moaalem2"),
  ]);
  const sections = sectionsAll.filter((s) => s.visible);
  const now = new Date();

  const nodes = await Promise.all(
    sections.map(async (s): Promise<ReactNode> => {
      switch (s.key) {
        case "programs": {
          if (off.has("contests")) return null;
          const rows = await db.select().from(programs).where(and(eq(programs.kind, "special"), eq(programs.active, true))).orderBy(asc(programs.sortOrder)).limit(3);
          if (!rows.length) return null;
          return (
            <div key={s.key}>
              <Card title={s.title}>
                <div className="grid gap-4 md:grid-cols-3">
                  {rows.map((p) => (
                    <article key={p.id} className="glass card-hover overflow-hidden">
                      {p.imageUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img src={p.imageUrl} alt="" loading="lazy" className="h-36 w-full object-cover" />}
                      <div className="p-5"><h3 className="m-0 font-extrabold">{p.title}</h3>{p.body && <p className="mb-0 mt-1 line-clamp-3 text-sm text-muted">{p.body}</p>}</div>
                    </article>
                  ))}
                </div>
              </Card>
            </div>
          );
        }
        case "announcements": {
          if (off.has("announcements")) return null;
          const isStaff = (user?.permissions.length ?? 0) > 0;
          const rows = await db
            .select()
            .from(announcements)
            .where(
              and(
                eq(announcements.status, "published"),
                eq(announcements.active, true),
                or(isNull(announcements.startsAt), lte(announcements.startsAt, now)),
                or(isNull(announcements.endsAt), gte(announcements.endsAt, now)),
                isStaff ? undefined : or(eq(announcements.audience, "all"), eq(announcements.audience, "students")),
              ),
            )
            .orderBy(desc(announcements.pinned), asc(announcements.sortOrder), desc(announcements.createdAt))
            .limit(12);
          if (!rows.length) return null;
          const sliderItems = rows.map((a) => ({
            id: a.id,
            title: a.title,
            body: a.body,
            coverImageUrl: a.coverImageUrl,
            imageUrl: a.imageUrl,
            pinned: a.pinned,
            dateLabel: formatJalali(a.createdAt),
          }));
          return (
            <div key={s.key}>
              <Card title={s.title || "اطلاعیه‌ها"} more="/announcements">
                <AnnouncementSlider items={sliderItems} />
              </Card>
            </div>
          );
        }
        case "notebooks": {
          if (off.has("notebook")) return null;
          const pubRows = await db
            .select({ n: notebooks, sub: subjects.name, owner: users.name })
            .from(notebooks)
            .leftJoin(subjects, eq(subjects.id, notebooks.subjectId))
            .innerJoin(users, eq(users.id, notebooks.userId))
            .where(eq(notebooks.status, "published"))
            .orderBy(desc(notebooks.publishedAt), desc(notebooks.updatedAt))
            .limit(4);
          return (
            <div key={s.key}>
              <Card title={s.title || "نکته‌نامه"} more={user ? "/notebook" : "/login"}>
                <div className="grid gap-4">
                  <div className="glass flex flex-wrap items-center justify-between gap-4 p-5">
                    <div className="flex items-center gap-3">
                      <span className="grid h-12 w-12 flex-none place-items-center rounded-2xl bg-[var(--brand-soft)] text-brand">
                        <NotebookPen size={23} />
                      </span>
                      <div>
                        <h3 className="m-0 font-extrabold">نکته‌نامه‌ساز هوشمند</h3>
                        <p className="m-0 text-sm text-muted">با عکس از جزوه، ضبط صدا یا تایپ، نکته‌نامه منظم بساز و خروجی Word و PDF بگیر.</p>
                      </div>
                    </div>
                    <Link prefetch={false} href={user ? "/notebook" : "/login"} className="btn btn-primary">
                      <Sparkles size={16} />
                      ساخت نکته‌نامه جدید
                    </Link>
                  </div>
                  {pubRows.length > 0 && (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      {pubRows.map(({ n, sub, owner }) => (
                        <Link prefetch={false} key={n.id} href={user ? `/notebook/${n.id}` : "/login"} className="glass card-hover block p-4">
                          <div className="mb-1 flex items-center gap-2">
                            <NotebookPen size={16} className="text-brand" />
                            <h3 className="m-0 truncate text-sm font-extrabold">{n.title}</h3>
                          </div>
                          <div className="text-xs text-muted">{sub ?? "عمومی"} · {owner.split(" ")[0]}</div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </Card>
            </div>
          );
        }
        case "assignments": {
          if (!user || off.has("assignments")) return null;
          const rows = await db.select({ a: assignments, sub: subjects.name }).from(assignments).leftJoin(subjects, eq(subjects.id, assignments.subjectId)).where(and(eq(assignments.status, "active"), or(isNull(assignments.dueDate), gte(assignments.dueDate, now)))).orderBy(asc(assignments.dueDate)).limit(4);
          if (!rows.length) return null;
          return (
            <div key={s.key}>
              <Card title={s.title} more="/assignments">
                <div className="grid gap-3 md:grid-cols-2">{rows.map(({ a, sub }) => (
                  <Link prefetch={false} key={a.id} href="/assignments" className="glass card-hover block p-5">
                    <div className="flex items-center justify-between gap-2"><h3 className="m-0 font-extrabold">{a.title}</h3>{sub && <span className="badge badge-info">{sub}</span>}</div>
                    <div className="mt-2 text-xs text-muted">مهلت: {formatJalali(a.dueDate, true)}</div>
                  </Link>
                ))}</div>
              </Card>
            </div>
          );
        }
        case "exams": {
          if (!user || off.has("exams")) return null;
          const rows = await db.select().from(exams).where(and(eq(exams.status, "published"), windowOk(exams.startsAt, exams.endsAt, now))).orderBy(desc(exams.createdAt)).limit(4);
          if (!rows.length) return null;
          return (
            <div key={s.key}>
              <Card title={s.title} more="/exams">
                <div className="grid gap-3 md:grid-cols-2">{rows.map((e) => (
                  <Link prefetch={false} key={e.id} href={`/exams/${e.id}`} className="glass card-hover block p-5"><h3 className="m-0 font-extrabold">{e.title}</h3><div className="mt-2 text-xs text-muted">{e.durationMin} دقیقه · {(e.questions as unknown[]).length} سؤال</div></Link>
                ))}</div>
              </Card>
            </div>
          );
        }
        case "surveys": {
          if (!user || off.has("surveys")) return null;
          const rows = await db.select().from(surveys).where(and(eq(surveys.status, "published"), windowOk(surveys.startsAt as never, surveys.endsAt as never, now))).orderBy(desc(surveys.createdAt)).limit(3);
          if (!rows.length) return null;
          return (
            <div key={s.key}>
              <Card title={s.title} more="/surveys">
                <div className="grid gap-3 md:grid-cols-3">{rows.map((e) => (
                  <Link prefetch={false} key={e.id} href={`/surveys/${e.id}`} className="glass card-hover block p-5"><h3 className="m-0 font-extrabold">{e.title}</h3>{e.anonymous && <span className="badge mt-2">ناشناس</span>}</Link>
                ))}</div>
              </Card>
            </div>
          );
        }
        case "resources": {
          if (!user || off.has("library")) return null;
          const rows = await db.select({ r: resources, sub: subjects.name }).from(resources).leftJoin(subjects, eq(subjects.id, resources.subjectId)).where(eq(resources.status, "published")).orderBy(desc(resources.createdAt)).limit(4);
          if (!rows.length) return null;
          return (
            <div key={s.key}>
              <Card title={s.title} more="/library">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{rows.map(({ r, sub }) => (
                  <Link prefetch={false} key={r.id} href="/library" className="glass card-hover block p-5"><BookOpen size={20} className="text-brand" /><h3 className="m-0 mt-2 text-sm font-extrabold">{r.title}</h3><div className="mt-1 text-xs text-muted">{sub ?? "عمومی"}</div></Link>
                ))}</div>
              </Card>
            </div>
          );
        }
        case "events": {
          if (off.has("calendar")) return null;
          const rows = await db.select().from(events).where(gte(events.startsAt, now)).orderBy(asc(events.startsAt)).limit(4);
          if (!rows.length) return null;
          return (
            <div key={s.key}>
              <Card title={s.title} more="/calendar">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{rows.map((e) => (
                  <div key={e.id} className="glass p-5" style={{ borderInlineStart: `4px solid ${e.color ?? "var(--brand)"}` }}><CalendarDays size={18} className="text-brand" /><h3 className="m-0 mt-1 text-sm font-extrabold">{e.title}</h3><div className="mt-1 text-xs text-muted">{formatJalali(e.startsAt, true)}</div></div>
                ))}</div>
              </Card>
            </div>
          );
        }
        case "contests": {
          if (off.has("contests")) return null;
          const rows = await db.select().from(contests).where(and(eq(contests.status, "published"), or(isNull(contests.endsAt), gte(contests.endsAt, now)))).orderBy(desc(contests.createdAt)).limit(3);
          if (!rows.length) return null;
          return (
            <div key={s.key}>
              <Card title={s.title} more="/contests">
                <div className="grid gap-3 md:grid-cols-3">{rows.map((c) => (
                  <Link prefetch={false} key={c.id} href="/contests" className="glass card-hover block p-5"><h3 className="m-0 font-extrabold">{c.title}</h3><p className="mb-0 mt-1 line-clamp-2 text-sm text-muted">{c.description}</p></Link>
                ))}</div>
              </Card>
            </div>
          );
        }
        case "ads": {
          if (off.has("ads")) return null;
          const rows = await db.select().from(ads).where(and(eq(ads.active, true), eq(ads.placement, "home"), or(isNull(ads.startsAt), lte(ads.startsAt, now)), or(isNull(ads.endsAt), gte(ads.endsAt, now)))).orderBy(sql`random()`).limit(2);
          if (!rows.length) return null;
          return (
            <div key={s.key}>
              <Card title={s.title}>
                <div className="grid gap-3 md:grid-cols-2">{rows.map((a) => (
                  <a key={a.id} href={a.linkUrl ? `/api/ads/${a.id}/click` : undefined} target="_blank" rel="noopener sponsored" className="glass card-hover flex items-center gap-4 overflow-hidden p-4">
                    {a.imageUrl && /* eslint-disable-next-line @next/next/no-img-element */ <img src={a.imageUrl} alt="" loading="lazy" className="h-20 w-20 flex-none rounded-2xl object-cover" />}
                    <div className="min-w-0"><span className="badge badge-warn mb-1">تبلیغ</span><h3 className="m-0 truncate font-extrabold">{a.title}</h3>{a.description && <p className="m-0 line-clamp-2 text-sm text-muted">{a.description}</p>}</div>
                    {a.linkUrl && <ExternalLink size={16} className="ms-auto flex-none text-faint" />}
                  </a>
                ))}</div>
              </Card>
            </div>
          );
        }
        case "ayat": {
          if (off.has("contests")) return null;
          const [p] = await db.select().from(programs).where(and(eq(programs.kind, "ayat"), eq(programs.active, true))).orderBy(asc(programs.sortOrder)).limit(1);
          if (!p) return null;
          return (
            <div key={s.key}>
              <Card title={s.title}>
                <div className="glass relative overflow-hidden p-8 text-center">
                  <div className="pointer-events-none absolute -top-10 start-1/2 h-40 w-72 -translate-x-1/2 rounded-full bg-[var(--teal)] opacity-20 blur-3xl" />
                  <h3 className="relative m-0 text-xl font-extrabold">{p.title}</h3>
                  {p.body && <p className="relative mx-auto mb-0 mt-3 max-w-2xl whitespace-pre-line text-lg leading-loose">{p.body}</p>}
                </div>
              </Card>
            </div>
          );
        }
        case "bale": {
          return (
            <div key={s.key}>
              <Card title={s.title}>
                <a href={baleUrl} target="_blank" rel="noopener noreferrer" className="glass card-hover flex flex-wrap items-center justify-between gap-3 p-5">
                  <div><h3 className="m-0 font-extrabold">کانال نمره‌ساز در بله</h3><p className="m-0 text-sm text-muted">اطلاعیه‌ها و نکته‌نامه‌ها را در کانال @moaalem2 دنبال کنید.</p></div>
                  <span className="btn btn-primary"><Send size={17} />عضویت در کانال</span>
                </a>
              </Card>
            </div>
          );
        }
        default:
          return null;
      }
    }),
  );

  return <div className="grid gap-10">{nodes.filter(Boolean)}</div>;
}
