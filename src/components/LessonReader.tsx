"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, CheckCircle2, Maximize2, Minimize2, Type } from "lucide-react";
import { fa } from "@/lib/jalali";
import { parseMarkdown } from "@/lib/markdown";
import { MarkdownView } from "./MarkdownView";
import { useToast } from "./Toast";

type Props = {
  lessonId: number;
  body: string;
  initialBookmarked: boolean;
  initialPct: number;
};

export function LessonReader({ lessonId, body, initialBookmarked, initialPct }: Props) {
  const toast = useToast();
  const contentRef = useRef<HTMLDivElement>(null);
  const [fontSize, setFontSize] = useState<"sm" | "md" | "lg">("md");
  const [focus, setFocus] = useState(false);
  const [bookmarked, setBookmarked] = useState(initialBookmarked);
  const [pct, setPct] = useState(initialPct);
  const [showResume, setShowResume] = useState(initialPct >= 10 && initialPct < 95);
  const lastSavedPct = useRef(initialPct);

  const headings = useMemo(() => {
    return parseMarkdown(body)
      .filter((b): b is Extract<ReturnType<typeof parseMarkdown>[number], { type: "h" }> => b.type === "h")
      .map((h) => ({ id: h.id, level: h.level, text: h.runs.map((r) => r.text).join("").trim() }))
      .slice(0, 24);
  }, [body]);

  const saveProgress = useCallback(
    async (nextPct: number, nextBm?: boolean) => {
      const clamped = Math.max(0, Math.min(100, Math.round(nextPct)));
      setPct(clamped);
      if (nextBm !== undefined) setBookmarked(nextBm);
      lastSavedPct.current = clamped;
      await fetch(`/api/lessons/${lessonId}/progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scrollPct: clamped, ...(nextBm !== undefined ? { bookmarked: nextBm } : {}) }),
      }).catch(() => {});
    },
    [lessonId],
  );

  // Escape exits focus mode
  useEffect(() => {
    if (!focus) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFocus(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [focus]);

  // Auto-track reading scroll progress (debounced server save when increased by >= 8% or reaching 100%)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const onScroll = () => {
      const el = contentRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const total = Math.max(1, el.scrollHeight - window.innerHeight * 0.6);
      const passed = Math.max(0, -rect.top + 120);
      const curPct = Math.min(100, Math.round((passed / total) * 100));
      setPct((prev) => (curPct > prev ? curPct : prev));
      if (curPct > lastSavedPct.current && (curPct - lastSavedPct.current >= 10 || curPct >= 96)) {
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          void saveProgress(curPct >= 96 ? 100 : curPct);
        }, 1200);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (timer) clearTimeout(timer);
    };
  }, [saveProgress]);

  function resumeReading() {
    const el = contentRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const target = top + Math.max(0, el.scrollHeight - window.innerHeight * 0.6) * (initialPct / 100);
    window.scrollTo({ top: target, behavior: "smooth" });
    setShowResume(false);
  }

  const sizeCls = fontSize === "sm" ? "text-sm" : fontSize === "lg" ? "text-lg" : "text-base";

  return (
    <>
      <div className="read-bar" aria-hidden>
        <i style={{ width: `${pct}%` }} />
      </div>

      <div className={focus ? "fixed inset-0 z-50 overflow-y-auto bg-[var(--bg-a)] p-3.5 sm:p-6 md:p-10" : "grid gap-5 lg:grid-cols-[248px_1fr] lg:gap-6"}>
        {!focus && headings.length > 0 && (
          <aside className="glass-solid hidden h-fit p-4 lg:sticky lg:top-20 lg:block">
            <div className="mb-2.5 flex items-center justify-between text-xs font-extrabold text-muted">
              <span>فهرست مطالب</span>
              <span className="text-teal">{fa(pct)}٪</span>
            </div>
            <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-[var(--glass-bg-2)]">
              <div className="h-full rounded-full bg-[var(--teal)] transition-all" style={{ width: `${pct}%` }} />
            </div>
            <ul className="m-0 grid list-none gap-1 p-0 text-xs">
              {headings.map((h) => (
                <li key={h.id}>
                  <a
                    href={`#${h.id}`}
                    className={`block truncate rounded-lg py-1 text-muted transition hover:bg-[var(--glass-bg-2)] hover:text-ink ${
                      h.level === 2 ? "ps-3" : h.level === 3 ? "ps-5" : "ps-1.5 font-semibold text-ink"
                    }`}
                  >
                    {h.text}
                  </a>
                </li>
              ))}
            </ul>
          </aside>
        )}

        <div className={`grid content-start gap-4 ${focus ? "mx-auto w-full max-w-3xl" : ""}`}>
          {!focus && headings.length > 0 && (
            <details className="glass-solid p-3.5 lg:hidden">
              <summary className="cursor-pointer text-xs font-extrabold text-muted">فهرست مطالب ({fa(headings.length)})</summary>
              <ul className="m-0 mt-2 grid list-none gap-1 p-0 text-xs">
                {headings.map((h) => (
                  <li key={h.id}>
                    <a href={`#${h.id}`} className={`block py-1 text-muted hover:text-ink ${h.level >= 2 ? "ps-3" : "font-semibold"}`}>
                      {h.text}
                    </a>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {showResume && !focus && (
            <div className="glass flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
              <span>قبلاً تا <strong>{fa(initialPct)}٪</strong> این درس‌نامه را مطالعه کرده‌ای.</span>
              <div className="flex gap-1.5">
                <button type="button" onClick={resumeReading} className="btn btn-primary btn-sm !min-h-[30px] !text-xs">ادامه از آخرین موقعیت</button>
                <button type="button" onClick={() => setShowResume(false)} className="btn btn-ghost btn-sm !min-h-[30px] !text-xs">بستن</button>
              </div>
            </div>
          )}

          <div className="glass flex flex-wrap items-center gap-1.5 p-2 sm:gap-2 sm:p-2.5">
            <Type size={15} className="ms-1 text-muted" />
            {(["sm", "md", "lg"] as const).map((s) => (
              <button key={s} type="button" className="chip !min-h-[30px] !px-2.5 !text-xs" aria-pressed={fontSize === s} onClick={() => setFontSize(s)}>
                {s === "sm" ? "کوچک" : s === "md" ? "متوسط" : "بزرگ"}
              </button>
            ))}
            <span className="flex-1" />
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                const next = !bookmarked;
                void saveProgress(pct, next);
                toast("ok", next ? "به نشان‌شده‌ها اضافه شد." : "از نشان‌شده‌ها حذف شد.");
              }}
            >
              <Bookmark size={14} className={bookmarked ? "fill-current text-brand2" : ""} />
              <span className="hidden sm:inline">{bookmarked ? "نشان‌شده" : "نشان‌کردن"}</span>
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setFocus((v) => !v)}>
              {focus ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              <span className="hidden sm:inline">{focus ? "خروج از تمرکز" : "حالت مطالعه"}</span>
            </button>
            <button
              type="button"
              className={`btn btn-sm ${pct >= 95 ? "" : "btn-primary"}`}
              onClick={() => {
                void saveProgress(100);
                toast("ok", "مطالعه درس‌نامه تکمیل و ذخیره شد.");
              }}
            >
              <CheckCircle2 size={14} className={pct >= 95 ? "text-ok" : ""} />
              {pct >= 95 ? "تکمیل شد (۱۰۰٪)" : `تکمیل (${fa(pct)}٪)`}
            </button>
          </div>

          <article ref={contentRef} className={`glass-solid p-5 sm:p-7 md:p-9 ${sizeCls}`}>
            <MarkdownView text={body || "محتوایی ثبت نشده است."} />
          </article>
        </div>
      </div>
    </>
  );
}
