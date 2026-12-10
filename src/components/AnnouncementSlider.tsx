"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, Pin, Sparkles } from "lucide-react";
import { fa } from "@/lib/jalali";

export type SliderAnnouncement = {
  id: number;
  title: string | null;
  body: string | null;
  coverImageUrl: string | null;
  imageUrl: string | null;
  pinned: boolean;
  dateLabel: string;
  hasVideo?: boolean;
};

export function AnnouncementSlider({ items }: { items: SliderAnnouncement[] }) {
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchX = useRef<number | null>(null);
  const count = items.length;

  useEffect(() => {
    if (paused || count <= 1) return;
    const t = setInterval(() => setIdx((i) => (i + 1) % count), 5500);
    return () => clearInterval(t);
  }, [paused, count]);

  if (!count) return null;
  const activeIdx = idx % count;
  const cur = items[activeIdx];
  const prev = () => setIdx((i) => (i - 1 + count) % count);
  const next = () => setIdx((i) => (i + 1) % count);

  const onTouchStart = (e: React.TouchEvent) => {
    touchX.current = e.touches[0]?.clientX ?? null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchX.current === null) return;
    const dx = (e.changedTouches[0]?.clientX ?? touchX.current) - touchX.current;
    touchX.current = null;
    if (Math.abs(dx) < 40) return;
    if (dx > 0) prev();
    else next();
  };

  const cover = cur.coverImageUrl || cur.imageUrl;

  return (
    <div
      className="relative"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Controls bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="badge badge-info">
            <Sparkles size={13} />
            مجله دیجیتال نمره‌ساز
          </span>
          <span className="text-xs font-bold text-muted">
            برگه {fa(activeIdx + 1)} از {fa(count)}
          </span>
        </div>
        {count > 1 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="btn btn-ghost btn-sm"
              aria-label={paused ? "ادامه حرکت خودکار" : "توقف حرکت خودکار"}
            >
              {paused ? <Play size={15} /> : <Pause size={15} />}
              <span className="hidden sm:inline">{paused ? "ادامه" : "توقف"}</span>
            </button>
            <button type="button" onClick={prev} className="btn btn-icon btn-sm" aria-label="اطلاعیه قبلی">
              <ChevronRight size={17} />
            </button>
            <button type="button" onClick={next} className="btn btn-icon btn-sm" aria-label="اطلاعیه بعدی">
              <ChevronLeft size={17} />
            </button>
          </div>
        )}
      </div>

      {/* Main 3D A4 Magazine Stage */}
      <div className="grid items-center gap-5 lg:grid-cols-[minmax(0,360px)_1fr] lg:gap-6">
        {/* Vertical A4 Sheet */}
        <Link
          prefetch={false}
          href={`/announcements/${cur.id}`}
          key={cur.id}
          className="group relative mx-auto block w-full max-w-[250px] transition-transform duration-300 hover:-translate-y-1.5 sm:max-w-[330px]"
          style={{ perspective: "1200px" }}
        >
          {count > 1 && (
            <div
              aria-hidden
              className="absolute inset-0 hidden translate-x-2 translate-y-2 rotate-1 rounded-2xl border border-blue-200/70 bg-white/60 shadow-md sm:block dark:border-blue-800/40 dark:bg-slate-900/50"
            />
          )}
          <article className="relative flex aspect-[210/297] w-full flex-col overflow-hidden rounded-2xl border border-blue-200/80 bg-gradient-to-b from-white via-blue-50/30 to-white shadow-[0_20px_50px_-15px_rgba(35,88,232,0.28)] transition-all duration-300 group-hover:shadow-[0_26px_60px_-12px_rgba(35,88,232,0.38)] dark:border-blue-500/30 dark:from-[#0f1b3d] dark:via-[#102048] dark:to-[#0a1430]">
            {/* Top Blue Header Ribbon */}
            <div className="flex items-center justify-between bg-gradient-to-l from-[#1d4ed8] to-[#2563eb] px-3.5 py-2 text-white sm:px-4 sm:py-2.5">
              <span className="text-[11px] font-extrabold tracking-wide sm:text-xs">اطلاعیه رسمی نمره‌ساز</span>
              <span className="text-[10px] opacity-90 sm:text-[11px]">{cur.dateLabel}</span>
            </div>

            {cover ? (
              <div className="relative flex-1 overflow-hidden bg-blue-50/40 dark:bg-slate-950/30">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={cover} alt={cur.title || "اطلاعیه"} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
                {(cur.title || cur.pinned) && (
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/45 to-transparent p-3.5 pt-8 text-white sm:p-4 sm:pt-10">
                    {cur.pinned && (
                      <span className="mb-1 inline-flex items-center gap-1 rounded-full bg-amber-400/90 px-2 py-0.5 text-[10px] font-extrabold text-slate-950">
                        <Pin size={11} /> ویژه
                      </span>
                    )}
                    {cur.title && <h3 className="m-0 line-clamp-2 text-sm font-extrabold leading-6 sm:text-base">{cur.title}</h3>}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                <div>
                  {cur.pinned && (
                    <span className="badge badge-warn mb-2.5 sm:mb-3">
                      <Pin size={12} /> اطلاعیه ویژه
                    </span>
                  )}
                  <h3 className="m-0 text-base font-extrabold leading-7 text-[#0f172a] sm:text-xl sm:leading-8 dark:text-white">
                    {cur.title || "اطلاعیه جدید"}
                  </h3>
                  {cur.body && <p className="mt-2.5 line-clamp-6 whitespace-pre-line text-xs leading-6 text-slate-600 sm:mt-3 sm:text-sm sm:leading-7 dark:text-slate-300">{cur.body}</p>}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-blue-100 pt-3 text-xs font-bold text-[#2563eb] dark:border-blue-800/40 dark:text-blue-300">
                  <span>مشاهده برگه کامل</span>
                  <span>←</span>
                </div>
              </div>
            )}
          </article>
        </Link>

        {/* Mobile swipe indicator dots */}
        {count > 1 && (
          <div className="flex items-center justify-center gap-1.5 sm:hidden" aria-hidden>
            {items.map((it, i) => (
              <button
                key={it.id}
                type="button"
                onClick={() => setIdx(i)}
                className={`h-1.5 rounded-full transition-all ${i === activeIdx ? "w-5 bg-[var(--brand)]" : "w-1.5 bg-[var(--glass-border)]"}`}
              />
            ))}
          </div>
        )}

        {/* Preview list & Thumbnails */}
        <div className="grid min-w-0 gap-3">
          <div className="glass p-4 md:p-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-brand">{cur.dateLabel}</span>
              {cur.pinned && <span className="badge badge-warn">برجسته</span>}
            </div>
            <h3 className="m-0 text-base font-extrabold sm:text-lg md:text-xl">{cur.title || "اطلاعیه مدرسه"}</h3>
            {cur.body && <p className="mt-2 line-clamp-3 whitespace-pre-line text-sm leading-7 text-muted">{cur.body}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <Link prefetch={false} href={`/announcements/${cur.id}`} className="btn btn-primary btn-sm">
                باز کردن صفحه اطلاعیه
              </Link>
              <Link prefetch={false} href="/announcements" className="btn btn-sm">
                آرشیو اطلاعیه‌ها
              </Link>
            </div>
          </div>

          {count > 1 && (
            <div className="flex snap-x gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-4 sm:gap-2.5 sm:overflow-visible sm:pb-0 md:grid-cols-5">
              {items.map((it, i) => {
                const thumb = it.coverImageUrl || it.imageUrl;
                const active = i === activeIdx;
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => setIdx(i)}
                    className={`group relative w-[72px] flex-none snap-start overflow-hidden rounded-xl border p-1.5 text-start transition sm:w-auto ${
                      active
                        ? "border-[var(--brand)] bg-[var(--brand-soft)] ring-2 ring-[var(--brand)]/30"
                        : "border-[var(--glass-border)] bg-[var(--glass-bg)] opacity-75 hover:opacity-100"
                    }`}
                  >
                    <div className="aspect-[210/297] w-full overflow-hidden rounded-lg bg-white dark:bg-slate-900">
                      {thumb ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={thumb} alt={it.title || ""} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full flex-col justify-between p-1.5 text-[10px]">
                          <span className="h-1.5 w-full rounded bg-blue-500/70" />
                          <span className="line-clamp-3 font-bold leading-tight">{it.title || "اطلاعیه"}</span>
                          <span className="text-[9px] text-faint">{fa(i + 1)}</span>
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
