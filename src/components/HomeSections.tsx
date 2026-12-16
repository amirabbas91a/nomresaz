import Link from "next/link";
import type { ReactNode } from "react";
import { sql } from "drizzle-orm";
import { ArrowLeft, BookOpen, CalendarDays, ExternalLink, NotebookPen, Send, Sparkles } from "lucide-react";
import { db } from "@/db";
import type { SessionUser } from "@/lib/auth";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getHomeCacheEpoch, getHomeSections, getSetting, invalidatePublicHomeCache } from "@/lib/settings";
import { fa, formatJalali } from "@/lib/jalali";
import { AnnouncementSlider } from "./AnnouncementSlider";
import { SectionTitle } from "./ui";

export { invalidatePublicHomeCache };

function Card({ title, more, children }: { title: string; more?: string; children: ReactNode }) {
  return (
    <section className="fade-up">
      <SectionTitle
        right={
          more ? (
            <Link prefetch={false} href={more} className="inline-flex items-center gap-1 text-sm font-bold text-brand">
              مشاهده همه
              <ArrowLeft size={15} />
            </Link>
          ) : undefined
        }
      >
        {title}
      </SectionTitle>
      {children}
    </section>
  );
}

type PublicProgram = { id: number; title: string; body: string | null; image_url: string | null };
type PublicAnnouncement = {
  id: number;
  title: string | null;
  body: string | null;
  cover_image_url: string | null;
  image_url: string | null;
  pinned: boolean;
  created_at: string;
};
type PublicNotebook = { id: number; title: string; sub: string | null; owner: string };
type PublicEvent = { id: number; title: string; color: string | null; starts_at: string };
type PublicContest = { id: number; title: string; description: string | null };
type PublicAd = { id: number; title: string; description: string | null; image_url: string | null; link_url: string | null };

type PublicHomeSnapshot = {
  programs: PublicProgram[];
  ayat: PublicProgram | null;
  announcements_public: PublicAnnouncement[];
  announcements_all: PublicAnnouncement[];
  notebooks: PublicNotebook[];
  events: PublicEvent[];
  contests: PublicContest[];
  ads: PublicAd[];
  epoch: number;
  expires: number;
};

type UserAssignment = { id: number; title: string; due_date: string | null; sub: string | null };
type UserExam = { id: number; title: string; duration_min: number; q_count: number };
type UserSurvey = { id: number; title: string; anonymous: boolean };
type UserResource = { id: number; title: string; sub: string | null };

type UserHomeSnapshot = {
  assignments: UserAssignment[];
  exams: UserExam[];
  surveys: UserSurvey[];
  resources: UserResource[];
};

const HOME_CACHE_TTL_MS = 25_000;
let publicHomeCache: PublicHomeSnapshot | null = null;
let publicHomePromise: Promise<PublicHomeSnapshot> | null = null;

async function getPublicHomeSnapshot(): Promise<PublicHomeSnapshot> {
  const now = Date.now();
  const epoch = getHomeCacheEpoch();
  if (publicHomeCache && publicHomeCache.expires > now && publicHomeCache.epoch === epoch) {
    return publicHomeCache;
  }
  if (publicHomePromise) return publicHomePromise;

  publicHomePromise = db
    .execute<{
      programs: PublicProgram[] | null;
      ayat: PublicProgram | null;
      announcements_public: PublicAnnouncement[] | null;
      announcements_all: PublicAnnouncement[] | null;
      notebooks: PublicNotebook[] | null;
      events: PublicEvent[] | null;
      contests: PublicContest[] | null;
      ads: PublicAd[] | null;
    }>(sql`
      SELECT
        (SELECT coalesce(json_agg(t), '[]'::json) FROM (
          SELECT id, title, body, image_url FROM programs
          WHERE kind = 'special' AND active = true
          ORDER BY sort_order ASC LIMIT 3
        ) t) AS programs,
        (SELECT row_to_json(t) FROM (
          SELECT id, title, body, image_url FROM programs
          WHERE kind = 'ayat' AND active = true
          ORDER BY sort_order ASC LIMIT 1
        ) t) AS ayat,
        (SELECT coalesce(json_agg(t), '[]'::json) FROM (
          SELECT id, title, body, cover_image_url, image_url, pinned, created_at FROM announcements
          WHERE status = 'published' AND active = true
            AND (starts_at IS NULL OR starts_at <= now())
            AND (ends_at IS NULL OR ends_at >= now())
            AND audience IN ('all', 'students')
          ORDER BY pinned DESC, sort_order ASC, created_at DESC LIMIT 12
        ) t) AS announcements_public,
        (SELECT coalesce(json_agg(t), '[]'::json) FROM (
          SELECT id, title, body, cover_image_url, image_url, pinned, created_at FROM announcements
          WHERE status = 'published' AND active = true
            AND (starts_at IS NULL OR starts_at <= now())
            AND (ends_at IS NULL OR ends_at >= now())
          ORDER BY pinned DESC, sort_order ASC, created_at DESC LIMIT 12
        ) t) AS announcements_all,
        (SELECT coalesce(json_agg(t), '[]'::json) FROM (
          SELECT n.id, n.title, s.name AS sub, u.name AS owner
          FROM notebooks n
          LEFT JOIN subjects s ON s.id = n.subject_id
          INNER JOIN users u ON u.id = n.user_id
          WHERE n.status = 'published'
          ORDER BY n.published_at DESC NULLS LAST, n.updated_at DESC
          LIMIT 4
        ) t) AS notebooks,
        (SELECT coalesce(json_agg(t), '[]'::json) FROM (
          SELECT id, title, color, starts_at FROM events
          WHERE starts_at >= now()
          ORDER BY starts_at ASC LIMIT 4
        ) t) AS events,
        (SELECT coalesce(json_agg(t), '[]'::json) FROM (
          SELECT id, title, description FROM contests
          WHERE status = 'published' AND (ends_at IS NULL OR ends_at >= now())
          ORDER BY created_at DESC LIMIT 3
        ) t) AS contests,
        (SELECT coalesce(json_agg(t), '[]'::json) FROM (
          SELECT id, title, description, image_url, link_url FROM ads
          WHERE active = true AND placement = 'home'
            AND (starts_at IS NULL OR starts_at <= now())
            AND (ends_at IS NULL OR ends_at >= now())
          ORDER BY created_at DESC LIMIT 6
        ) t) AS ads
    `)
    .then((res) => {
      const r = res.rows[0];
      const snap: PublicHomeSnapshot = {
        programs: r?.programs ?? [],
        ayat: r?.ayat ?? null,
        announcements_public: r?.announcements_public ?? [],
        announcements_all: r?.announcements_all ?? [],
        notebooks: r?.notebooks ?? [],
        events: r?.events ?? [],
        contests: r?.contests ?? [],
        ads: r?.ads ?? [],
        epoch,
        expires: Date.now() + HOME_CACHE_TTL_MS,
      };
      publicHomeCache = snap;
      return snap;
    })
    .finally(() => {
      publicHomePromise = null;
    });

  return publicHomePromise;
}

async function getUserHomeSnapshot(): Promise<UserHomeSnapshot> {
  const res = await db.execute<UserHomeSnapshot>(sql`
    SELECT
      (SELECT coalesce(json_agg(t), '[]'::json) FROM (
        SELECT a.id, a.title, a.due_date, s.name AS sub
        FROM assignments a
        LEFT JOIN subjects s ON s.id = a.subject_id
        WHERE a.status = 'active' AND (a.due_date IS NULL OR a.due_date >= now())
        ORDER BY a.due_date ASC NULLS LAST LIMIT 4
      ) t) AS assignments,
      (SELECT coalesce(json_agg(t), '[]'::json) FROM (
        SELECT id, title, duration_min, coalesce(jsonb_array_length(questions), 0)::int AS q_count
        FROM exams
        WHERE status = 'published'
          AND (starts_at IS NULL OR starts_at <= now())
          AND (ends_at IS NULL OR ends_at >= now())
        ORDER BY created_at DESC LIMIT 4
      ) t) AS exams,
      (SELECT coalesce(json_agg(t), '[]'::json) FROM (
        SELECT id, title, anonymous
        FROM surveys
        WHERE status = 'published'
          AND (starts_at IS NULL OR starts_at <= now())
          AND (ends_at IS NULL OR ends_at >= now())
        ORDER BY created_at DESC LIMIT 3
      ) t) AS surveys,
      (SELECT coalesce(json_agg(t), '[]'::json) FROM (
        SELECT r.id, r.title, s.name AS sub
        FROM resources r
        LEFT JOIN subjects s ON s.id = r.subject_id
        WHERE r.status = 'published'
        ORDER BY r.created_at DESC LIMIT 4
      ) t) AS resources
  `);
  const r = res.rows[0];
  return {
    assignments: r?.assignments ?? [],
    exams: r?.exams ?? [],
    surveys: r?.surveys ?? [],
    resources: r?.resources ?? [],
  };
}

function pickAds(list: PublicAd[]): PublicAd[] {
  if (list.length <= 2) return list;
  const idx = new Date().getSeconds() % list.length;
  return [list[idx], list[(idx + 1) % list.length]];
}

export async function HomeSections({ user, off }: { user: SessionUser | null; off: Set<string> }) {
  await ensureUpgradedSchema();
  const [sectionsAll, baleUrl, pub] = await Promise.all([
    getHomeSections(),
    getSetting("bale_url", "https://ble.ir/moaalem2"),
    getPublicHomeSnapshot(),
  ]);
  const sections = sectionsAll.filter((s) => s.visible);
  const needUserData =
    !!user &&
    sections.some(
      (s) =>
        (s.key === "assignments" && !off.has("assignments")) ||
        (s.key === "exams" && !off.has("exams")) ||
        (s.key === "surveys" && !off.has("surveys")) ||
        (s.key === "resources" && !off.has("library")),
    );
  const usr = needUserData ? await getUserHomeSnapshot() : null;
  const isStaff = (user?.permissions.length ?? 0) > 0;
  const pickedAds = pickAds(pub.ads);

  const nodes: ReactNode[] = sections.map((s): ReactNode => {
    switch (s.key) {
      case "programs": {
        if (off.has("contests") || !pub.programs.length) return null;
        return (
          <div key={s.key}>
            <Card title={s.title}>
              <div className="grid gap-4 md:grid-cols-3">
                {pub.programs.map((p) => (
                  <article key={p.id} className="glass card-hover overflow-hidden">
                    {p.image_url && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={p.image_url} alt="" loading="lazy" className="h-36 w-full object-cover" />
                    )}
                    <div className="p-5">
                      <h3 className="m-0 font-extrabold">{p.title}</h3>
                      {p.body && <p className="mb-0 mt-1 line-clamp-3 text-sm text-muted">{p.body}</p>}
                    </div>
                  </article>
                ))}
              </div>
            </Card>
          </div>
        );
      }
      case "announcements": {
        if (off.has("announcements")) return null;
        const rows = isStaff ? pub.announcements_all : pub.announcements_public;
        if (!rows.length) return null;
        const sliderItems = rows.map((a) => ({
          id: a.id,
          title: a.title,
          body: a.body,
          coverImageUrl: a.cover_image_url,
          imageUrl: a.image_url,
          pinned: a.pinned,
          dateLabel: formatJalali(a.created_at),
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
        const canBuild = !!user && user.permissions.includes("notebooks");
        if (!canBuild && !pub.notebooks.length) return null;
        return (
          <div key={s.key}>
            <Card title={s.title || "نکته‌نامه‌ها"} more={user ? (canBuild ? "/notebook" : "/notebook?tab=published") : "/login"}>
              <div className="grid gap-4">
                {canBuild && (
                  <div className="glass flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
                    <div className="flex items-center gap-3">
                      <span className="grid h-12 w-12 flex-none place-items-center rounded-2xl bg-[var(--brand-soft)] text-brand">
                        <NotebookPen size={23} />
                      </span>
                      <div>
                        <h3 className="m-0 font-extrabold">نکته‌نامه‌ساز هوشمند</h3>
                        <p className="m-0 text-sm text-muted">با عکس از جزوه، ضبط صدا یا تایپ، نکته‌نامه منظم بساز و خروجی Word و PDF بگیر.</p>
                      </div>
                    </div>
                    <Link prefetch={false} href="/notebook" className="btn btn-primary w-full sm:w-auto">
                      <Sparkles size={16} />
                      ساخت نکته‌نامه جدید
                    </Link>
                  </div>
                )}
                {pub.notebooks.length > 0 && (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {pub.notebooks.map((n) => (
                      <Link prefetch={false} key={n.id} href={user ? `/notebook/${n.id}` : "/login"} className="glass card-hover block p-4">
                        <div className="mb-1 flex items-center gap-2">
                          <NotebookPen size={16} className="text-brand" />
                          <h3 className="m-0 truncate text-sm font-extrabold">{n.title}</h3>
                        </div>
                        <div className="text-xs text-muted">
                          {n.sub ?? "عمومی"} · {n.owner.split(" ")[0]}
                        </div>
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
        if (!usr || off.has("assignments") || !usr.assignments.length) return null;
        return (
          <div key={s.key}>
            <Card title={s.title} more="/assignments">
              <div className="grid gap-3 md:grid-cols-2">
                {usr.assignments.map((a) => (
                  <Link prefetch={false} key={a.id} href="/assignments" className="glass card-hover block p-5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="m-0 font-extrabold">{a.title}</h3>
                      {a.sub && <span className="badge badge-info">{a.sub}</span>}
                    </div>
                    <div className="mt-2 text-xs text-muted">مهلت: {formatJalali(a.due_date, true)}</div>
                  </Link>
                ))}
              </div>
            </Card>
          </div>
        );
      }
      case "exams": {
        if (!usr || off.has("exams") || !usr.exams.length) return null;
        return (
          <div key={s.key}>
            <Card title={s.title} more="/exams">
              <div className="grid gap-3 md:grid-cols-2">
                {usr.exams.map((e) => (
                  <Link prefetch={false} key={e.id} href={`/exams/${e.id}`} className="glass card-hover block p-5">
                    <h3 className="m-0 font-extrabold">{e.title}</h3>
                    <div className="mt-2 text-xs text-muted">
                      {fa(e.duration_min)} دقیقه — {fa(e.q_count)} سؤال
                    </div>
                  </Link>
                ))}
              </div>
            </Card>
          </div>
        );
      }
      case "surveys": {
        if (!usr || off.has("surveys") || !usr.surveys.length) return null;
        return (
          <div key={s.key}>
            <Card title={s.title} more="/surveys">
              <div className="grid gap-3 md:grid-cols-3">
                {usr.surveys.map((e) => (
                  <Link prefetch={false} key={e.id} href={`/surveys/${e.id}`} className="glass card-hover block p-5">
                    <h3 className="m-0 font-extrabold">{e.title}</h3>
                    {e.anonymous && <span className="badge mt-2">ناشناس</span>}
                  </Link>
                ))}
              </div>
            </Card>
          </div>
        );
      }
      case "resources": {
        if (!usr || off.has("library") || !usr.resources.length) return null;
        return (
          <div key={s.key}>
            <Card title={s.title} more="/library">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {usr.resources.map((r) => (
                  <Link prefetch={false} key={r.id} href="/library" className="glass card-hover block p-5">
                    <BookOpen size={20} className="text-brand" />
                    <h3 className="m-0 mt-2 text-sm font-extrabold">{r.title}</h3>
                    <div className="mt-1 text-xs text-muted">{r.sub ?? "عمومی"}</div>
                  </Link>
                ))}
              </div>
            </Card>
          </div>
        );
      }
      case "events": {
        if (off.has("calendar") || !pub.events.length) return null;
        return (
          <div key={s.key}>
            <Card title={s.title} more="/calendar">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {pub.events.map((e) => (
                  <div key={e.id} className="glass card-hover flex items-start gap-3 p-4" style={{ borderInlineStart: `3px solid ${e.color ?? "var(--brand)"}` }}>
                    <span className="grid h-9 w-9 flex-none place-items-center rounded-xl bg-[var(--brand-soft)] text-brand2">
                      <CalendarDays size={17} />
                    </span>
                    <div className="min-w-0">
                      <h3 className="m-0 line-clamp-2 text-sm font-extrabold leading-6">{e.title.replace(/^[-–—]\s*/, "")}</h3>
                      <div className="mt-1 text-xs text-muted">{formatJalali(e.starts_at, true)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        );
      }
      case "contests": {
        if (off.has("contests") || !pub.contests.length) return null;
        return (
          <div key={s.key}>
            <Card title={s.title} more="/contests">
              <div className="grid gap-3 md:grid-cols-3">
                {pub.contests.map((c) => (
                  <Link prefetch={false} key={c.id} href="/contests" className="glass card-hover block p-5">
                    <h3 className="m-0 font-extrabold">{c.title}</h3>
                    <p className="mb-0 mt-1 line-clamp-2 text-sm text-muted">{c.description}</p>
                  </Link>
                ))}
              </div>
            </Card>
          </div>
        );
      }
      case "ads": {
        if (off.has("ads") || !pickedAds.length) return null;
        return (
          <div key={s.key}>
            <Card title={s.title}>
              <div className="grid gap-3 md:grid-cols-2">
                {pickedAds.map((a) => (
                  <a
                    key={a.id}
                    href={a.link_url ? `/api/ads/${a.id}/click` : undefined}
                    target="_blank"
                    rel="noopener sponsored"
                    className="glass card-hover flex items-center gap-4 overflow-hidden p-4"
                  >
                    {a.image_url && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={a.image_url} alt="" loading="lazy" className="h-20 w-20 flex-none rounded-2xl object-cover" />
                    )}
                    <div className="min-w-0">
                      <span className="badge badge-warn mb-1">تبلیغ</span>
                      <h3 className="m-0 truncate font-extrabold">{a.title}</h3>
                      {a.description && <p className="m-0 line-clamp-2 text-sm text-muted">{a.description}</p>}
                    </div>
                    {a.link_url && <ExternalLink size={16} className="ms-auto flex-none text-faint" />}
                  </a>
                ))}
              </div>
            </Card>
          </div>
        );
      }
      case "ayat": {
        if (off.has("contests") || !pub.ayat) return null;
        const p = pub.ayat;
        return (
          <div key={s.key}>
            <Card title={s.title}>
              <div className="glass relative overflow-hidden p-6 text-center sm:p-8">
                <div className="pointer-events-none absolute -top-10 start-1/2 h-40 w-72 -translate-x-1/2 rounded-full bg-[var(--teal)] opacity-20 blur-3xl" />
                <h3 className="relative m-0 text-xl font-extrabold">{p.title}</h3>
                {p.body && <p className="relative mx-auto mb-0 mt-3 max-w-2xl whitespace-pre-line text-base leading-loose sm:text-lg">{p.body}</p>}
              </div>
            </Card>
          </div>
        );
      }
      case "bale": {
        return (
          <div key={s.key}>
            <Card title={s.title}>
              <a href={baleUrl} target="_blank" rel="noopener noreferrer" className="glass card-hover flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="flex items-center gap-3.5">
                  <span className="grid h-11 w-11 flex-none place-items-center rounded-2xl bg-[var(--teal-soft)] text-teal">
                    <Send size={20} />
                  </span>
                  <div>
                    <h3 className="m-0 text-base font-extrabold">کانال رسمی نمره‌ساز در بله</h3>
                    <p className="m-0 mt-0.5 text-sm text-muted">
                      اطلاعیه‌ها، جزوه‌ها و نکته‌نامه‌ها را در کانال <span dir="ltr" className="inline-block font-mono text-brand2">@moaalem2</span> دنبال کنید.
                    </p>
                  </div>
                </div>
                <span className="btn btn-primary w-full sm:w-auto">
                  <Send size={16} />
                  عضویت در کانال
                </span>
              </a>
            </Card>
          </div>
        );
      }
      default:
        return null;
    }
  });

  return <div className="grid gap-8 sm:gap-10">{nodes.filter(Boolean)}</div>;
}
