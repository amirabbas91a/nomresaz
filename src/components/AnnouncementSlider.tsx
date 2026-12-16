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
              className="btn btn-sm"
              aria-label={paused ? "ادامه حرکت خودکار" : "توقف حرکت خودکار"}
            >
              {paused ? <Play size={14} /> : <Pause size={14} />}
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
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,340px)_1fr] lg:gap-7">
        {/* Vertical A4 Sheet */}
        <Link
          prefetch={false}
          href={`/announcements/${cur.id}`}
          key={cur.id}
          className="group relative mx-auto block w-full max-w-[260px] transition-transform duration-300 hover:-translate-y-1.5 sm:max-w-[320px]"
          style={{ perspective: "1200px" }}
        >
          {count > 1 && (
            <div
              aria-hidden
              className="absolute inset-0 hidden translate-x-2 translate-y-2 rotate-1 rounded-2xl border border-white/10 bg-white/[0.04] shadow-md sm:block"
            />
          )}
          <article className="relative flex aspect-[210/297] w-full flex-col overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-b from-[#13224a] via-[#0e1a3a] to-[#0a132b] p-1.5 shadow-[0_22px_50px_-14px_rgba(0,0,0,0.65)] transition-all duration-300">
            <div className="flex flex-1 flex-col overflow-hidden rounded-xl border border-white/10 bg-white/[0.03]">
              <div className="flex items-center justify-between bg-gradient-to-l from-[#1d4ed8] to-[#2563eb] px-3.5 py-2 text-white">
                <span className="text-[11px] font-extrabold">اطلاعیه رسمی نمره‌ساز</span>
                <span className="text-[10px] opacity-90">{cur.dateLabel}</span>
              </div>

              {cover ? (
                <div className="relative flex-1 overflow-hidden bg-slate-950/60">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={cover} alt={cur.title || "اطلاعیه"} className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
                  {cur.pinned && (
                    <span className="absolute end-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-amber-400/95 px-2.5 py-0.5 text-[10px] font-extrabold text-slate-950 shadow">
                      <Pin size={11} /> ویژه
                    </span>
                  )}
                </div>
              ) : (
                <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                  <div>
                    {cur.pinned && (
                      <span className="badge badge-warn mb-2.5">
                        <Pin size={12} /> اطلاعیه ویژه
                      </span>
                    )}
                    <h3 className="m-0 text-base font-extrabold leading-7 text-ink sm:text-xl sm:leading-8">
                      {cur.title || "اطلاعیه جدید"}
                    </h3>
                    {cur.body && <p className="mt-2.5 line-clamp-6 whitespace-pre-line text-xs leading-6 text-muted sm:text-sm sm:leading-7">{cur.body}</p>}
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-xs font-bold text-brand2">
                    <span>مشاهده برگه کامل</span>
                    <span>←</span>
                  </div>
                </div>
              )}
            </div>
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
                className={`h-1.5 rounded-full transition-all ${i === activeIdx ? "w-5 bg-[var(--brand-2)]" : "w-1.5 bg-white/20"}`}
              />
            ))}
          </div>
        )}

        {/* Preview list & Thumbnails */}
        <div className="grid min-w-0 content-start gap-4">
          <div className="glass p-5 md:p-6">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-teal">{cur.dateLabel}</span>
              {cur.pinned && <span className="badge badge-warn">برجسته</span>}
            </div>
            <h3 className="m-0 text-base font-extrabold sm:text-lg md:text-xl">{cur.title || "اطلاعیه مدرسه"}</h3>
            {cur.body && <p className="mt-2.5 line-clamp-4 whitespace-pre-line text-sm leading-7 text-muted">{cur.body}</p>}
            <div className="mt-5 flex flex-wrap gap-2">
              <Link prefetch={false} href={`/announcements/${cur.id}`} className="btn btn-primary btn-sm">
                باز کردن صفحه اطلاعیه
              </Link>
              <Link prefetch={false} href="/announcements" className="btn btn-sm">
                آرشیو اطلاعیه‌ها
              </Link>
            </div>
          </div>

          {count > 1 && (
            <div className="flex snap-x gap-2.5 overflow-x-auto pb-1">
              {items.map((it, i) => {
                const thumb = it.coverImageUrl || it.imageUrl;
                const active = i === activeIdx;
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => setIdx(i)}
                    className={`group relative w-[74px] flex-none snap-start overflow-hidden rounded-xl border p-1 text-start transition sm:w-[84px] ${
                      active
                        ? "border-[var(--brand-2)] bg-[var(--brand-soft)] ring-2 ring-[var(--brand)]/30"
                        : "border-white/10 bg-white/[0.03] opacity-70 hover:opacity-100"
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
