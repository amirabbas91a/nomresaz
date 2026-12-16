"use client";
import { useRef, useState } from "react";
import { BookOpen, Check, CheckCircle2, ClipboardCheck, Target, XCircle } from "lucide-react";
import { fa } from "@/lib/jalali";

type Tab = "quiz" | "planner" | "lesson";

const QUIZ_OPTIONS = [
  "شتاب جسم در همه حالت‌ها صفر است",
  "جهت نیرو و شتاب همیشه هم‌جهت‌اند",
  "سرعت جسم همواره افزایش می‌یابد",
  "جرم جسم با سرعت آن تغییر می‌کند",
];
const CORRECT_IDX = 1;

const SAMPLE_TASKS = [
  { id: 1, title: "مرور فصل معادله‌ها (ریاضی)", min: 25, initial: true },
  { id: 2, title: "خلاصه‌برداری حرکت و نیرو (علوم)", min: 30, initial: false },
  { id: 3, title: "حل ۵ تست مرور عربی", min: 15, initial: false },
];

export function HeroShowcase() {
  const cardRef = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<Tab>("quiz");
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [doneIds, setDoneIds] = useState<number[]>([1]);

  function onMove(e: React.PointerEvent<HTMLDivElement>) {
    const el = cardRef.current;
    if (!el || e.pointerType !== "mouse") return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    el.style.transform = `rotateY(${(px * 7).toFixed(2)}deg) rotateX(${(-py * 6).toFixed(2)}deg)`;
  }

  function onLeave() {
    if (cardRef.current) cardRef.current.style.transform = "rotateY(0deg) rotateX(0deg)";
  }

  const toggleTask = (id: number) => {
    setDoneIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const completedMin = SAMPLE_TASKS.filter((t) => doneIds.includes(t.id)).reduce((s, t) => s + t.min, 0);
  const totalMin = SAMPLE_TASKS.reduce((s, t) => s + t.min, 0);

  return (
    <div className="hero-stage relative mx-auto w-full max-w-[460px]" onPointerMove={onMove} onPointerLeave={onLeave}>
      <div className="hero-glow" aria-hidden />
      <div ref={cardRef} className="glass-float tilt-card relative overflow-hidden p-4 sm:p-5">
        {/* Window chrome */}
        <div className="mb-4 flex items-center justify-between gap-2 border-b border-[var(--glass-border)] pb-3">
          <div className="flex items-center gap-1.5" role="tablist" aria-label="پیش‌نمایش بخش‌های پلتفرم">
            {[
              { id: "quiz" as Tab, label: "آزمون", icon: ClipboardCheck },
              { id: "planner" as Tab, label: "برنامه‌ریز", icon: Target },
              { id: "lesson" as Tab, label: "درس‌خانه", icon: BookOpen },
            ].map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                    active ? "bg-[var(--brand)] text-white" : "text-muted hover:bg-[var(--glass-bg-2)] hover:text-ink"
                  }`}
                >
                  <Icon size={14} />
                  {t.label}
                </button>
              );
            })}
          </div>
          <span className="text-[11px] font-semibold text-faint">پیش‌نمایش تعاملی</span>
        </div>

        {tab === "quiz" && (
          <div className="grid gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="badge badge-info">علوم پایه نهم</span>
              <span className="text-xs text-faint">پرسش نمونه</span>
            </div>
            <p className="m-0 text-sm font-bold leading-7 sm:text-[15px]">
              بر اساس قانون دوم نیوتن، رابطه بین نیروی خالص وارد بر جسم و شتاب آن کدام است؟
            </p>
            <div className="grid gap-2">
              {QUIZ_OPTIONS.map((opt, idx) => {
                const isSel = selected === idx;
                const isRight = checked && idx === CORRECT_IDX;
                const isWrong = checked && isSel && idx !== CORRECT_IDX;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => {
                      setSelected(idx);
                      setChecked(false);
                    }}
                    className="choice !py-2.5 !text-xs sm:!text-[13px]"
                    role="radio"
                    aria-checked={isSel}
                    style={
                      isRight
                        ? { borderColor: "var(--ok)", background: "var(--ok-bg)" }
                        : isWrong
                          ? { borderColor: "var(--danger)", background: "var(--danger-bg)" }
                          : undefined
                    }
                  >
                    <span
                      className="mark !h-5 !w-5"
                      style={
                        isRight
                          ? { background: "var(--ok)", borderColor: "var(--ok)", color: "#fff" }
                          : isWrong
                            ? { background: "var(--danger)", borderColor: "var(--danger)", color: "#fff" }
                            : undefined
                      }
                    >
                      {isWrong ? <XCircle size={12} /> : <Check size={12} />}
                    </span>
                    <span className="min-w-0 flex-1 font-semibold leading-6">{opt}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={selected === null}
                onClick={() => setChecked(true)}
                className="btn btn-primary btn-sm"
              >
                بررسی پاسخ
              </button>
              {checked && (
                <span className={`inline-flex items-center gap-1 text-xs font-bold ${selected === CORRECT_IDX ? "text-ok" : "text-danger"}`}>
                  {selected === CORRECT_IDX ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                  {selected === CORRECT_IDX ? "درست است: F = m × a" : "دوباره دقت کن: جهت شتاب با نیرو یکی است."}
                </span>
              )}
            </div>
          </div>
        )}

        {tab === "planner" && (
          <div className="grid gap-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold">هدف مطالعاتی نمونه</span>
              <span className="font-bold text-teal">{fa(completedMin)} از {fa(totalMin)} دقیقه</span>
            </div>
            <div className="xp-track">
              <div className="xp-fill" style={{ width: `${Math.round((completedMin / totalMin) * 100)}%` }} />
            </div>
            <div className="grid gap-2">
              {SAMPLE_TASKS.map((t) => {
                const done = doneIds.includes(t.id);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleTask(t.id)}
                    className="glass-2 flex items-center gap-3 px-3.5 py-2.5 text-start transition hover:border-[var(--brand-2)]"
                  >
                    <span
                      className={`grid h-5 w-5 flex-none place-items-center rounded-md border ${
                        done ? "border-[var(--ok)] bg-[var(--ok)] text-slate-950" : "border-[var(--glass-border)]"
                      }`}
                    >
                      {done && <Check size={13} strokeWidth={3} />}
                    </span>
                    <span className={`min-w-0 flex-1 text-xs font-semibold sm:text-sm ${done ? "text-faint line-through" : ""}`}>{t.title}</span>
                    <span className="badge !text-[11px]">{fa(t.min)} د</span>
                  </button>
                );
              })}
            </div>
            <p className="m-0 text-[11px] text-faint">روی هر مورد کلیک کن تا پیشرفت محاسبه شود.</p>
          </div>
        )}

        {tab === "lesson" && (
          <div className="grid gap-3">
            <div className="flex items-center justify-between">
              <span className="badge badge-violet">ریاضی پایه نهم</span>
              <span className="text-xs text-faint">حالت مطالعه متمرکز</span>
            </div>
            <h3 className="m-0 text-base font-extrabold">اتحادهای جبری — مربع دوجمله‌ای</h3>
            <p className="m-0 text-xs leading-7 text-muted sm:text-sm">
              برای محاسبه سریع توان دوم مجموع دو عبارت، بدون ضرب طولانی می‌توان از رابطه زیر استفاده کرد:
            </p>
            <div className="math-block !my-1 !py-2.5 ltr text-center text-sm">(a + b)² = a² + 2ab + b²</div>
            <div className="glass-2 p-3 text-xs leading-6 text-muted">
              <strong className="text-ink">مثال:</strong> مقدار <span className="math-inline ltr">(x + 3)²</span> برابر است با{" "}
              <span className="math-inline ltr">x² + 6x + 9</span>.
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
