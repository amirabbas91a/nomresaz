"use client";
import { useMemo, useState } from "react";
import { BookOpenCheck, Check, ChevronDown, Loader2 } from "lucide-react";
import { fa } from "@/lib/jalali";
import { progressPct, tipIcon } from "@/lib/tips-ui";

export type TipCardData = {
  id: number;
  title: string;
  body: string;
  topic: string | null;
  icon: string | null;
  lessonLabel: string; // e.g. «درس ۲» — shown on every card
  contextLabel?: string; // subject / chapter name, used in search results
};

/**
 * 3D tip cards: tap a card to open the full text, mark «مطالعه شد» per student.
 * Studied state is persisted server-side (tip_progress) via the API.
 */
export function TipList({
  tips,
  initialStudied,
  showProgress = true,
}: {
  tips: TipCardData[];
  initialStudied: number[];
  showProgress?: boolean;
}) {
  const [studied, setStudied] = useState<Set<number>>(() => new Set(initialStudied));
  const [openId, setOpenId] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState("");

  const doneCount = useMemo(() => tips.filter((t) => studied.has(t.id)).length, [tips, studied]);
  const pct = progressPct(doneCount, tips.length);

  async function toggleStudied(tip: TipCardData) {
    const next = !studied.has(tip.id);
    setBusyId(tip.id);
    setError("");
    // Optimistic: flip immediately, roll back if the server rejects it.
    setStudied((prev) => {
      const s = new Set(prev);
      if (next) s.add(tip.id);
      else s.delete(tip.id);
      return s;
    });
    try {
      const r = await fetch(`/api/tips/${tip.id}/studied`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studied: next }),
      });
      if (!r.ok) throw new Error();
    } catch {
      setStudied((prev) => {
        const s = new Set(prev);
        if (next) s.delete(tip.id);
        else s.add(tip.id);
        return s;
      });
      setError("ثبت وضعیت مطالعه ناموفق بود؛ اتصال را بررسی و دوباره تلاش کنید.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      {showProgress && tips.length > 0 && (
        <div className="tips-progress-line" aria-label={`پیشرفت این بخش: ${fa(pct)} درصد`}>
          <span className="tips-progress-track">
            <i style={{ width: `${pct}%` }} />
          </span>
          <span className="text-xs font-bold">
            {fa(doneCount)} از {fa(tips.length)} نکته مطالعه شده · {fa(pct)}٪
          </span>
        </div>
      )}
      {error && (
        <p role="alert" className="tips-error">
          {error}
        </p>
      )}
      <div className="tips-grid">
        {tips.map((tip, i) => {
          const isStudied = studied.has(tip.id);
          const isOpen = openId === tip.id;
          return (
            <article
              key={tip.id}
              className={`tips-card tips-tip-card${isStudied ? " is-studied" : ""}${isOpen ? " is-open" : ""}`}
              style={{ animationDelay: `${Math.min(i, 10) * 45}ms` }}
            >
              <button
                type="button"
                className="tips-tip-head"
                aria-expanded={isOpen}
                onClick={() => setOpenId(isOpen ? null : tip.id)}
              >
                <span className="tips-tip-icon" aria-hidden>
                  {tipIcon(tip.icon)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="tips-tip-title">{tip.title}</span>
                  <span className="tips-tip-meta">
                    <span className="tips-lesson-badge">{tip.lessonLabel}</span>
                    {tip.contextLabel && <span>{tip.contextLabel}</span>}
                    {tip.topic && <span>{tip.topic}</span>}
                    {isStudied && (
                      <span className="tips-studied-badge">
                        <Check size={13} /> مطالعه شد
                      </span>
                    )}
                  </span>
                </span>
                <ChevronDown size={20} className="tips-chevron" aria-hidden />
              </button>
              <div className="tips-tip-body-wrap">
                <div className="tips-tip-body-inner">
                  <div className="tips-tip-body">
                    <p className="m-0 whitespace-pre-line">{tip.body}</p>
                    <button
                      type="button"
                      className={`tips-studied-btn${isStudied ? " is-on" : ""}`}
                      disabled={busyId === tip.id}
                      aria-pressed={isStudied}
                      onClick={() => toggleStudied(tip)}
                    >
                      {busyId === tip.id ? (
                        <Loader2 size={17} className="spin" />
                      ) : isStudied ? (
                        <Check size={17} />
                      ) : (
                        <BookOpenCheck size={17} />
                      )}
                      {isStudied ? "مطالعه شد" : "مطالعه شد؟ علامت بزن"}
                    </button>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
