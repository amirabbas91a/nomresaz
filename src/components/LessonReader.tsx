"use client";
import { useEffect, useState } from "react";
import { Bookmark, Maximize2, Minimize2, Type } from "lucide-react";
import { fa } from "@/lib/jalali";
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
  const [fontSize, setFontSize] = useState<"sm" | "md" | "lg">("md");
  const [focus, setFocus] = useState(false);
  const [bookmarked, setBookmarked] = useState(initialBookmarked);
  const [pct, setPct] = useState(initialPct);

  useEffect(() => {
    if (!focus) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFocus(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [focus]);

  const headings = body
    .split("\n")
    .filter((l) => /^#{1,3}\s+/.test(l))
    .map((l) => l.replace(/^#{1,3}\s+/, "").trim())
    .slice(0, 15);

  async function saveProgress(nextPct: number, nextBm?: boolean) {
    setPct(nextPct);
    if (nextBm !== undefined) setBookmarked(nextBm);
    await fetch(`/api/lessons/${lessonId}/progress`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scrollPct: nextPct, ...(nextBm !== undefined ? { bookmarked: nextBm } : {}) }),
    }).catch(() => {});
  }

  const sizeCls = fontSize === "sm" ? "text-sm" : fontSize === "lg" ? "text-lg" : "text-base";

  return (
    <div className={focus ? "fixed inset-0 z-50 overflow-y-auto bg-[var(--bg-a)] p-3.5 sm:p-6 md:p-8" : "grid gap-5 lg:grid-cols-[240px_1fr] lg:gap-6"}>
      {!focus && headings.length > 0 && (
        <aside className="glass-solid hidden h-fit p-4 lg:sticky lg:top-20 lg:block">
          <div className="mb-2 text-xs font-extrabold text-muted">فهرست مطالب</div>
          <ul className="m-0 grid list-none gap-1.5 p-0 text-xs">
            {headings.map((h, i) => (
              <li key={i} className="truncate text-muted">• {h}</li>
            ))}
          </ul>
        </aside>
      )}

      <div className="grid gap-4">
        {!focus && headings.length > 0 && (
          <details className="glass-solid p-3 lg:hidden">
            <summary className="cursor-pointer text-xs font-extrabold text-muted">فهرست مطالب ({fa(headings.length)})</summary>
            <ul className="m-0 mt-2 grid list-none gap-1.5 p-0 text-xs">
              {headings.map((h, i) => (
                <li key={i} className="text-muted">• {h}</li>
              ))}
            </ul>
          </details>
        )}

        <div className="glass flex flex-wrap items-center gap-1.5 p-2 sm:gap-2 sm:p-2.5">
          <Type size={15} className="text-muted" />
          {(["sm", "md", "lg"] as const).map((s) => (
            <button key={s} type="button" className="chip !min-h-[30px] !px-2.5 text-xs" aria-pressed={fontSize === s} onClick={() => setFontSize(s)}>
              {s === "sm" ? "کوچک" : s === "md" ? "متوسط" : "بزرگ"}
            </button>
          ))}
          <span className="flex-1" />
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              const next = !bookmarked;
              saveProgress(pct, next);
              toast("ok", next ? "نشانه‌گذاری شد." : "نشان برداشته شد.");
            }}
          >
            <Bookmark size={14} className={bookmarked ? "fill-current text-brand" : ""} />
            <span className="hidden sm:inline">{bookmarked ? "نشان‌شده" : "نشان‌کردن"}</span>
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setFocus((v) => !v)}>
            {focus ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            <span className="hidden sm:inline">{focus ? "خروج از حالت مطالعه" : "حالت مطالعه"}</span>
          </button>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => { saveProgress(100); toast("ok", "مطالعه تکمیل و ذخیره شد."); }}>
            تکمیل ({fa(pct)}٪)
          </button>
        </div>

        <div className={`glass-solid p-4 sm:p-6 md:p-8 ${sizeCls}`}>
          <MarkdownView text={body || "محتوایی ثبت نشده است."} />
        </div>
      </div>
    </div>
  );
}
