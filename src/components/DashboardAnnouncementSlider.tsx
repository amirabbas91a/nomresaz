"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Megaphone, Pin } from "lucide-react";

export type DashboardSliderItem = {
  id: number;
  title: string | null;
  body: string | null;
  coverImageUrl: string | null;
  imageUrl: string | null;
  pinned: boolean;
  dateLabel: string;
};

/**
 * Large announcement slider pinned to the top of the student dashboard.
 * The announcement image is shown in full (object-contain, never cropped);
 * a blurred copy of the same image fills the frame behind it so the banner
 * keeps a consistent, theme-matching look on mobile and desktop.
 * Slides advance automatically; clicking a slide opens the announcement.
 */
export function DashboardAnnouncementSlider({ items }: { items: DashboardSliderItem[] }) {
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

  return (
    <section
      aria-label="اطلاعیه‌های مهم"
      className="glass-float fade-up relative overflow-hidden"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="relative aspect-[4/3] w-full sm:aspect-[16/8] lg:aspect-[16/7] lg:max-h-[540px]">
        {items.map((it, i) => {
          const img = it.coverImageUrl || it.imageUrl;
          const active = i === activeIdx;
          return (
            <Link
              prefetch={false}
              key={it.id}
              href={`/announcements/${it.id}`}
              aria-hidden={!active}
              tabIndex={active ? 0 : -1}
              className={`absolute inset-0 block transition-opacity duration-700 ${active ? "z-10 opacity-100" : "pointer-events-none z-0 opacity-0"}`}
            >
              {img ? (
                <>
                  {/* Blurred backdrop so the full, uncropped image sits in a filled frame */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-black/10" />
                  {/* The announcement image itself: complete, large, no crop, aspect preserved */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img}
                    alt={it.title || "اطلاعیه"}
                    className="absolute inset-0 h-full w-full object-contain"
                    loading={i === 0 ? "eager" : "lazy"}
                  />
                </>
              ) : (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-gradient-to-b from-[#13224a] via-[#0e1a3a] to-[#0a132b] p-6 text-center text-white">
                  <Megaphone size={40} className="opacity-80" />
                  <div className="max-w-2xl text-xl font-extrabold leading-9 sm:text-3xl sm:leading-[3rem]">{it.title || "اطلاعیه جدید"}</div>
                  {it.body && <p className="m-0 line-clamp-3 max-w-2xl text-sm leading-7 text-white/80 sm:text-base">{it.body}</p>}
                </div>
              )}

              {/* Title bar */}
              <div className="absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-3 bg-gradient-to-t from-black/70 via-black/35 to-transparent p-4 pt-12 text-white sm:p-6 sm:pt-16">
                <div className="min-w-0">
                  <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[11px] font-bold sm:text-xs">
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 backdrop-blur">
                      <Megaphone size={12} /> اطلاعیه نمره‌ساز
                    </span>
                    {it.pinned && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/95 px-2.5 py-0.5 text-slate-950">
                        <Pin size={11} /> ویژه
                      </span>
                    )}
                    <span className="opacity-85">{it.dateLabel}</span>
                  </div>
                  {img && it.title && (
                    <div className="truncate text-base font-extrabold drop-shadow sm:text-2xl">{it.title}</div>
                  )}
                </div>
                <span className="hidden flex-none rounded-full bg-white/20 px-3.5 py-1.5 text-xs font-bold backdrop-blur sm:inline-block">
                  مشاهده اطلاعیه ←
                </span>
              </div>
            </Link>
          );
        })}

        {count > 1 && (
          <>
            <button
              type="button"
              onClick={prev}
              aria-label="اطلاعیه قبلی"
              className="absolute start-3 top-1/2 z-20 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-black/35 text-white backdrop-blur transition hover:bg-black/55"
            >
              <ChevronRight size={20} />
            </button>
            <button
              type="button"
              onClick={next}
              aria-label="اطلاعیه بعدی"
              className="absolute end-3 top-1/2 z-20 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-black/35 text-white backdrop-blur transition hover:bg-black/55"
            >
              <ChevronLeft size={20} />
            </button>
            <div className="absolute bottom-3 end-4 z-20 flex items-center gap-1.5 sm:bottom-5 sm:end-6" aria-hidden>
              {items.map((it, i) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => setIdx(i)}
                  aria-label={`اطلاعیه ${i + 1}`}
                  className={`h-1.5 rounded-full transition-all ${i === activeIdx ? "w-6 bg-white" : "w-1.5 bg-white/45 hover:bg-white/75"}`}
                />
              ))}
            </div>
          </>
        )}
      </div>
      {/* Keep the active slide referenced for screen readers / future hooks */}
      <span className="sr-only">{cur.title || "اطلاعیه"}</span>
    </section>
  );
}
