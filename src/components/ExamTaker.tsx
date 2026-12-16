"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Clock, Flag, Loader2, Send } from "lucide-react";
import { Modal } from "./Modal";
import { QuestionView } from "./QuestionView";
import { useToast } from "./Toast";
import { fa } from "@/lib/jalali";

type Q = { id: string; type: string; text: string; options?: string[]; marks: number };

function isAnswered(v: unknown) {
  return v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && v.length === 0) && !(typeof v === "string" && !v.trim());
}

export function ExamTaker({
  attemptId,
  examId,
  title,
  questions,
  initialAnswers,
  remainingMs,
}: {
  attemptId: number;
  examId: number;
  title: string;
  questions: Q[];
  initialAnswers: Record<string, unknown>;
  remainingMs: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const [answers, setAnswers] = useState(initialAnswers);
  const [flagged, setFlagged] = useState<string[]>([]);
  const [gridFilter, setGridFilter] = useState<"all" | "unanswered" | "flagged">("all");
  const [cur, setCur] = useState(0);
  const [left, setLeft] = useState(remainingMs);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const deadline = useRef<number | null>(null);
  const submitting = useRef(false);
  const dirty = useRef(false);
  const answersRef = useRef(answers);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const submit = useCallback(async () => {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      const r = await fetch(`/api/attempts/${attemptId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers: answersRef.current, submit: true }),
      });
      if (r.ok || r.status === 409) {
        router.replace(`/exams/${examId}/result/${attemptId}`);
        router.refresh();
        return;
      }
      const j = await r.json().catch(() => ({}));
      toast("error", j.error ?? "ارسال ناموفق بود؛ دوباره تلاش کنید.");
    } catch {
      toast("error", "خطا در برقراری ارتباط؛ دوباره تلاش کنید.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }, [attemptId, examId, router, toast]);

  useEffect(() => {
    if (questions.length === 0) return;
    if (deadline.current === null) {
      deadline.current = Date.now() + remainingMs;
    }
    const target = deadline.current;
    const t = setInterval(() => {
      const l = target - Date.now();
      setLeft(Math.max(0, l));
      if (l <= 0) {
        clearInterval(t);
        void submit();
      }
    }, 500);
    return () => clearInterval(t);
  }, [remainingMs, submit, questions.length]);

  useEffect(() => {
    if (!dirty.current) return;
    const t = setTimeout(async () => {
      setSaved("saving");
      try {
        const r = await fetch(`/api/attempts/${attemptId}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ answers }),
        });
        setSaved(r.ok ? "saved" : "error");
      } catch {
        setSaved("error");
      }
    }, 700);
    return () => clearTimeout(t);
  }, [answers, attemptId]);

  // RTL keyboard navigation outside form fields
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (confirm) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowLeft") {
        setCur((c) => Math.min(questions.length - 1, c + 1));
      } else if (e.key === "ArrowRight") {
        setCur((c) => Math.max(0, c - 1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirm, questions.length]);

  if (questions.length === 0) {
    return (
      <div className="glass-solid mx-auto max-w-xl p-6 text-center">
        <p className="m-0 font-bold text-muted">این آزمون هنوز سؤالی ندارد.</p>
      </div>
    );
  }

  const setAns = (id: string, v: unknown) => {
    dirty.current = true;
    setAnswers((a) => ({ ...a, [id]: v }));
  };
  const toggleFlag = (id: string) => {
    setFlagged((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const done = questions.filter((q) => isAnswered(answers[q.id])).length;
  const unanswered = questions.length - done;
  const mm = String(Math.floor(left / 60000)).padStart(2, "0");
  const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");
  const low = left < 60_000;
  const q = questions[cur] ?? questions[0];
  const isFlagged = flagged.includes(q.id);

  const visibleIndices = questions
    .map((x, i) => ({ x, i }))
    .filter(({ x }) => {
      if (gridFilter === "unanswered") return !isAnswered(answers[x.id]);
      if (gridFilter === "flagged") return flagged.includes(x.id);
      return true;
    });

  return (
    <div className="mx-auto max-w-3xl">
      <div className="glass-float !sticky top-[68px] z-10 mb-4 p-3.5 sm:mb-5 sm:p-4 md:top-[76px]">
        <div className="flex items-center justify-between gap-3">
          <h1 className="m-0 min-w-0 truncate text-sm font-extrabold sm:text-base">{title}</h1>
          <div
            className={`badge flex flex-none items-center gap-1.5 rounded-2xl px-3 py-1 font-extrabold sm:gap-2 sm:py-1.5 !text-sm sm:!text-base ${
              low ? "badge-danger" : "badge-info"
            }`}
            role="timer"
            aria-label="زمان باقی‌مانده"
          >
            <Clock size={16} />
            <span className="num">{fa(mm)}:{fa(ss)}</span>
          </div>
        </div>
        <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[var(--glass-bg-2)] sm:mt-3">
          <div className="h-full rounded-full bg-gradient-to-l from-[var(--teal)] to-[var(--brand)] transition-all" style={{ width: `${(done / questions.length) * 100}%` }} />
        </div>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>
            سؤال {fa(cur + 1)} از {fa(questions.length)} — {fa(done)} پاسخ‌داده‌شده
            {flagged.length > 0 ? ` — ${fa(flagged.length)} نشان‌دار` : ""}
          </span>
          <span className={saved === "error" ? "text-danger" : saved === "saved" ? "text-ok" : ""}>
            {saved === "saving" ? "در حال ذخیره…" : saved === "saved" ? "ذخیره خودکار شد ✓" : saved === "error" ? "خطا در ذخیره" : ""}
          </span>
        </div>
      </div>

      <div className="glass-solid p-4 sm:p-6">
        <QuestionView key={q.id} q={q} index={cur} value={answers[q.id]} onChange={(v) => setAns(q.id, v)} />
        <div className="mt-4 flex items-center justify-between border-t border-[var(--glass-border)] pt-3">
          <button
            type="button"
            onClick={() => toggleFlag(q.id)}
            aria-pressed={isFlagged}
            className={`btn btn-sm ${isFlagged ? "btn-danger !border-[var(--warn)]/40 !bg-[var(--warn-bg)] !text-warn" : "btn-ghost text-muted"}`}
          >
            <Flag size={14} className={isFlagged ? "fill-current" : ""} />
            {isFlagged ? "نشان‌گذاری‌شده برای مرور" : "نشان برای مرور بعدی"}
          </button>
          <span className="hidden text-[11px] text-faint sm:inline">جابه‌جایی سریع با کلیدهای ← و →</span>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2">
        <button type="button" className="btn" disabled={cur === 0} onClick={() => setCur(cur - 1)}>قبلی</button>
        {cur < questions.length - 1 ? (
          <button type="button" className="btn btn-primary" onClick={() => setCur(cur + 1)}>بعدی</button>
        ) : (
          <button type="button" className="btn btn-primary" onClick={() => setConfirm(true)}>
            <Send size={16} />
            پایان و ارسال
          </button>
        )}
      </div>

      <nav aria-label="شماره سؤال‌ها" className="glass mt-5 grid gap-3 p-3.5 sm:mt-6 sm:p-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "all" as const, label: `همه (${fa(questions.length)})` },
            { id: "unanswered" as const, label: `بی‌پاسخ (${fa(unanswered)})` },
            { id: "flagged" as const, label: `نشان‌دار (${fa(flagged.length)})` },
          ].map((f) => (
            <button key={f.id} type="button" onClick={() => setGridFilter(f.id)} className="chip !min-h-[28px] !px-2.5 !text-xs" aria-pressed={gridFilter === f.id}>
              {f.label}
            </button>
          ))}
          <button type="button" className="btn btn-sm ms-auto" onClick={() => setConfirm(true)}>
            <CheckCircle2 size={15} />
            ارسال نهایی
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {visibleIndices.map(({ x, i }) => {
            const fl = flagged.includes(x.id);
            const ans = isAnswered(answers[x.id]);
            return (
              <button
                type="button"
                key={x.id}
                onClick={() => setCur(i)}
                aria-current={i === cur ? "true" : undefined}
                aria-label={`سؤال ${fa(i + 1)}${ans ? " پاسخ داده شده" : ""}${fl ? " نشان‌دار" : ""}`}
                className={`relative grid h-10 w-10 place-items-center rounded-xl border text-sm font-bold transition ${
                  i === cur
                    ? "border-[var(--brand-2)] bg-[var(--brand)] text-white"
                    : ans
                      ? "border-[var(--ok)]/30 bg-[var(--ok-bg)] text-ok"
                      : "border-[var(--glass-border)] bg-[var(--glass-bg-2)]"
                }`}
              >
                {fa(i + 1)}
                {fl && <span className="absolute -top-1 -end-1 h-2.5 w-2.5 rounded-full bg-[var(--warn)] ring-2 ring-[var(--bg-b)]" />}
              </button>
            );
          })}
          {visibleIndices.length === 0 && <span className="text-xs text-faint">سؤالی در این فیلتر نیست.</span>}
        </div>
      </nav>

      <Modal open={confirm} onClose={() => setConfirm(false)} title="تأیید و ارسال نهایی آزمون">
        <div className="mb-4 grid grid-cols-3 gap-2 text-center">
          <div className="glass-2 p-3"><div className="text-lg font-extrabold text-ok">{fa(done)}</div><div className="text-[11px] text-muted">پاسخ‌داده‌شده</div></div>
          <div className="glass-2 p-3"><div className="text-lg font-extrabold text-danger">{fa(unanswered)}</div><div className="text-[11px] text-muted">بی‌پاسخ</div></div>
          <div className="glass-2 p-3"><div className="text-lg font-extrabold text-warn">{fa(flagged.length)}</div><div className="text-[11px] text-muted">نشان‌دار</div></div>
        </div>
        <p className="mt-0 text-sm text-muted">
          {unanswered > 0 && "به سؤال‌های بی‌پاسخ نمره‌ای تعلق نمی‌گیرد. "}
          {flagged.length > 0 && "سؤال‌های نشان‌دار را پیش از ارسال می‌توانی دوباره بررسی کنی. "}
          پس از ارسال، امکان تغییر پاسخ‌ها وجود ندارد.
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={() => setConfirm(false)}>بازگشت</button>
          <button type="button" className="btn btn-primary" onClick={submit} disabled={busy}>
            {busy && <Loader2 size={16} className="spin" />}
            ارسال نهایی
          </button>
        </div>
      </Modal>
    </div>
  );
}
