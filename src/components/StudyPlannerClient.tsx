"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Check, Clock, Pause, Play, Plus, RotateCcw, Save, Target, Trash2 } from "lucide-react";
import { fa } from "@/lib/jalali";
import { BarChart, Empty, ProgressRing } from "./ui";
import { useToast } from "./Toast";

type SubjectOpt = { id: number; name: string };
type TaskRow = {
  id: number;
  title: string;
  planDate: string;
  plannedMinutes: number;
  priority: string;
  done: boolean;
  subjectId: number | null;
  subjectName: string | null;
};
type WeekDay = { date: string; weekday: string; dayNum: number; isToday: boolean; minutes: number };
type UpcomingItem = { id: number; title: string; due: string; kind: "assignment" | "exam"; href: string };

const PRIORITY_LABEL: Record<string, { label: string; cls: string }> = {
  high: { label: "مهم", cls: "badge badge-danger" },
  normal: { label: "عادی", cls: "badge" },
  low: { label: "کم", cls: "badge badge-info" },
};

export function StudyPlannerClient({
  todayStr,
  weekDays,
  initialTasks,
  subjects,
  initialTodayMin,
  initialGoalMin,
  upcoming,
}: {
  todayStr: string;
  weekDays: WeekDay[];
  initialTasks: TaskRow[];
  subjects: SubjectOpt[];
  initialTodayMin: number;
  initialGoalMin: number;
  upcoming: UpcomingItem[];
}) {
  const router = useRouter();
  const toast = useToast();

  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [tasks, setTasks] = useState<TaskRow[]>(initialTasks);
  const [todayMin, setTodayMin] = useState(initialTodayMin);
  const [goalMin, setGoalMin] = useState(initialGoalMin);
  const [goalDraft, setGoalDraft] = useState(String(initialGoalMin));

  // New task form
  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [plannedMinutes, setPlannedMinutes] = useState("30");
  const [priority, setPriority] = useState<"low" | "normal" | "high">("normal");
  const [busy, setBusy] = useState(false);

  // Focus timer (Pomodoro / countdown or manual log)
  const [timerPreset, setTimerPreset] = useState(25);
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerSubject, setTimerSubject] = useState("");
  const [manualMin, setManualMin] = useState("20");

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          setRunning(false);
          return 0;
        }
        return s - 1;
      });
      setElapsedSec((e) => e + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [running]);

  const dayTasks = tasks.filter((t) => t.planDate === selectedDate);
  const doneCount = dayTasks.filter((t) => t.done).length;
  const totalPlanned = dayTasks.reduce((s, t) => s + t.plannedMinutes, 0);
  const donePlanned = dayTasks.filter((t) => t.done).reduce((s, t) => s + t.plannedMinutes, 0);
  const goalPct = Math.min(100, Math.round((todayMin / Math.max(1, goalMin)) * 100));

  async function addTask(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true);
    try {
      const r = await fetch("/api/planner/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          planDate: selectedDate,
          subjectId: subjectId ? Number(subjectId) : null,
          plannedMinutes: Math.max(5, Math.min(360, Number(plannedMinutes) || 30)),
          priority,
        }),
      });
      const j = (await r.json().catch(() => ({}))) as { error?: string; row?: TaskRow };
      if (!r.ok || !j.row) throw new Error(j.error ?? "ثبت ناموفق بود.");
      const subName = subjects.find((s) => s.id === j.row?.subjectId)?.name ?? null;
      setTasks((prev) => [{ ...j.row!, subjectName: subName }, ...prev]);
      setTitle("");
      toast("ok", "به برنامه اضافه شد.");
      router.refresh();
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "خطا");
    } finally {
      setBusy(false);
    }
  }

  async function toggleTask(t: TaskRow) {
    const next = !t.done;
    setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, done: next } : x)));
    try {
      const r = await fetch(`/api/planner/tasks/${t.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ done: next }),
      });
      if (!r.ok) throw new Error();
      router.refresh();
    } catch {
      setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, done: !next } : x)));
      toast("error", "خطا در تغییر وضعیت.");
    }
  }

  async function deleteTask(id: number) {
    const prev = tasks;
    setTasks((xs) => xs.filter((x) => x.id !== id));
    const r = await fetch(`/api/planner/tasks/${id}`, { method: "DELETE" }).catch(() => null);
    if (!r || !r.ok) {
      setTasks(prev);
      toast("error", "حذف ناموفق بود.");
    } else {
      router.refresh();
    }
  }

  async function logMinutes(mins: number, note?: string) {
    const clean = Math.max(1, Math.min(360, Math.round(mins)));
    setBusy(true);
    try {
      const r = await fetch("/api/planner/logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          minutes: clean,
          subjectId: timerSubject ? Number(timerSubject) : null,
          logDate: todayStr,
          note,
        }),
      });
      if (!r.ok) throw new Error("ثبت زمان مطالعه ناموفق بود.");
      setTodayMin((m) => m + clean);
      setElapsedSec(0);
      toast("ok", `${fa(clean)} دقیقه مطالعه برای امروز ثبت شد.`);
      router.refresh();
    } catch (err) {
      toast("error", err instanceof Error ? err.message : "خطا");
    } finally {
      setBusy(false);
    }
  }

  async function saveGoal() {
    const val = Math.max(10, Math.min(720, Number(goalDraft) || 60));
    const r = await fetch("/api/planner/logs", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dailyGoalMin: val }),
    }).catch(() => null);
    if (r?.ok) {
      setGoalMin(val);
      setGoalDraft(String(val));
      toast("ok", `هدف روزانه روی ${fa(val)} دقیقه ذخیره شد.`);
    } else {
      toast("error", "ذخیره هدف ناموفق بود.");
    }
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");
  const loggedFromTimer = Math.floor(elapsedSec / 60);

  return (
    <div className="grid gap-6 lg:grid-cols-[1.45fr_1fr]">
      {/* Left: Week Strip & Task Board */}
      <div className="grid content-start gap-5">
        <div className="glass p-3 sm:p-4">
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {weekDays.map((wd) => {
              const active = wd.date === selectedDate;
              const cnt = tasks.filter((t) => t.planDate === wd.date && !t.done).length;
              return (
                <button
                  key={wd.date}
                  type="button"
                  onClick={() => setSelectedDate(wd.date)}
                  className={`flex flex-col items-center gap-0.5 rounded-2xl border py-2.5 text-center transition ${
                    active
                      ? "border-[var(--brand-2)] bg-[var(--brand)] text-white"
                      : wd.isToday
                        ? "border-[var(--teal)]/50 bg-[var(--teal-soft)] text-ink"
                        : "border-[var(--glass-border)] bg-[var(--glass-bg-2)] text-muted hover:text-ink"
                  }`}
                >
                  <span className="text-[10.5px] font-semibold">{wd.weekday.slice(0, 4)}</span>
                  <span className="text-base font-extrabold">{fa(wd.dayNum)}</span>
                  <span className={`h-1.5 w-1.5 rounded-full ${cnt > 0 ? (active ? "bg-white" : "bg-[var(--teal)]") : "bg-transparent"}`} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Add Task Form */}
        <form onSubmit={addTask} className="glass grid gap-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="m-0 text-base font-extrabold">افزودن هدف مطالعاتی</h2>
            <span className="text-xs text-muted">
              {fa(doneCount)} از {fa(dayTasks.length)} انجام‌شده ({fa(donePlanned)} / {fa(totalPlanned)} دقیقه)
            </span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-12">
            <input
              className="input sm:col-span-6"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثلاً مرور فصل ۲ ریاضی و حل ۱۰ تمرین"
              maxLength={160}
              required
            />
            <select className="input sm:col-span-3" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
              <option value="">درس (اختیاری)</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <input
              type="number"
              min={5}
              max={360}
              className="input sm:col-span-2"
              value={plannedMinutes}
              onChange={(e) => setPlannedMinutes(e.target.value)}
              aria-label="مدت به دقیقه"
              title="مدت (دقیقه)"
            />
            <select className="input sm:col-span-3" value={priority} onChange={(e) => setPriority(e.target.value as "low" | "normal" | "high")}>
              <option value="normal">اولویت عادی</option>
              <option value="high">اولویت مهم</option>
              <option value="low">اولویت کم</option>
            </select>
            <button type="submit" disabled={busy} className="btn btn-primary sm:col-span-4">
              <Plus size={17} />
              افزودن به برنامه
            </button>
          </div>
        </form>

        {/* Task List */}
        {dayTasks.length === 0 ? (
          <Empty title="برنامه‌ای برای این روز ثبت نشده" text="با فرم بالا اولین کار مطالعاتی امروز را اضافه کن." />
        ) : (
          <div className="grid gap-2.5">
            {dayTasks.map((t) => {
              const pr = PRIORITY_LABEL[t.priority] ?? PRIORITY_LABEL.normal;
              return (
                <div key={t.id} className="glass-solid flex items-center gap-3 p-3.5 sm:p-4">
                  <button
                    type="button"
                    onClick={() => toggleTask(t)}
                    aria-label={t.done ? "علامت‌گذاری به عنوان انجام‌نشده" : "علامت‌گذاری به عنوان انجام‌شده"}
                    aria-pressed={t.done}
                    className={`grid h-6 w-6 flex-none place-items-center rounded-lg border transition ${
                      t.done ? "border-[var(--ok)] bg-[var(--ok)] text-slate-950" : "border-[var(--glass-border)] hover:border-[var(--brand-2)]"
                    }`}
                  >
                    {t.done && <Check size={15} strokeWidth={3} />}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className={`text-sm font-bold ${t.done ? "text-faint line-through" : ""}`}>{t.title}</div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                      {t.subjectName && <span className="badge badge-info !py-0 !text-[11px]">{t.subjectName}</span>}
                      <span className={`${pr.cls} !py-0 !text-[11px]`}>{pr.label}</span>
                      <span className="inline-flex items-center gap-1 text-muted"><Clock size={12} />{fa(t.plannedMinutes)} دقیقه</span>
                    </div>
                  </div>
                  <button type="button" onClick={() => deleteTask(t.id)} className="btn btn-ghost btn-icon btn-sm text-danger" aria-label="حذف">
                    <Trash2 size={16} />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Weekly Study Minutes Chart */}
        <section className="glass p-4 sm:p-5">
          <h2 className="m-0 mb-3 text-base font-extrabold">گزارش مطالعه این هفته (دقیقه)</h2>
          <BarChart
            data={weekDays.map((w) => ({ label: w.weekday.slice(0, 4), value: w.isToday ? todayMin : w.minutes }))}
            unit="دقیقه"
            height={140}
            color="linear-gradient(180deg, var(--violet-2) 0%, var(--brand) 100%)"
          />
        </section>
      </div>

      {/* Right: Focus Timer, Daily Goal, Upcoming Deadlines */}
      <aside className="grid content-start gap-5">
        <section className="glass-float grid gap-4 p-5 text-center">
          <div className="flex items-center justify-between">
            <h2 className="m-0 text-base font-extrabold">تایمر تمرکز</h2>
            <div className="flex gap-1">
              {[15, 25, 45].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    setRunning(false);
                    setTimerPreset(p);
                    setSecondsLeft(p * 60);
                  }}
                  className="chip !min-h-[28px] !px-2.5 !text-xs"
                  aria-pressed={timerPreset === p}
                >
                  {fa(p)} د
                </button>
              ))}
            </div>
          </div>

          <div className="py-2 text-5xl font-extrabold tracking-wider text-ink">
            <span className="num">{fa(mm)}:{fa(ss)}</span>
          </div>

          <select className="input !min-h-[38px] text-sm" value={timerSubject} onChange={(e) => setTimerSubject(e.target.value)}>
            <option value="">درس این جلسه (اختیاری)</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>

          <div className="flex items-center justify-center gap-2">
            <button type="button" onClick={() => setRunning((r) => !r)} className="btn btn-primary flex-1">
              {running ? <Pause size={17} /> : <Play size={17} />}
              {running ? "توقف" : "شروع تمرکز"}
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setSecondsLeft(timerPreset * 60);
              }}
              className="btn btn-icon"
              aria-label="بازنشانی"
            >
              <RotateCcw size={17} />
            </button>
          </div>

          {loggedFromTimer >= 1 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => logMinutes(loggedFromTimer, "جلسه تایمر تمرکز")}
              className="btn btn-sm btn-violet"
            >
              <Save size={15} />
              ثبت {fa(loggedFromTimer)} دقیقه مطالعه
            </button>
          )}

          <div className="flex items-center gap-2 border-t border-[var(--glass-border)] pt-3">
            <input
              type="number"
              min={1}
              max={360}
              value={manualMin}
              onChange={(e) => setManualMin(e.target.value)}
              className="input !min-h-[38px] !w-24 text-center"
              aria-label="دقیقه مطالعه دستی"
            />
            <button type="button" disabled={busy} onClick={() => logMinutes(Number(manualMin) || 15, "ثبت دستی")} className="btn btn-sm flex-1">
              ثبت دستی دقیقه مطالعه
            </button>
          </div>
        </section>

        {/* Daily Goal Ring */}
        <section className="glass flex flex-col items-center gap-3 p-5 text-center">
          <div className="flex w-full items-center justify-between">
            <h2 className="m-0 text-base font-extrabold">هدف روزانه</h2>
            <Target size={18} className="text-teal" />
          </div>
          <ProgressRing value={goalPct} label={`${fa(goalPct)}٪`} sublabel={`${fa(todayMin)} / ${fa(goalMin)} د`} />
          <div className="flex w-full items-center gap-2 pt-1">
            <input
              type="number"
              min={10}
              max={720}
              value={goalDraft}
              onChange={(e) => setGoalDraft(e.target.value)}
              className="input !min-h-[38px] text-center"
              aria-label="هدف روزانه به دقیقه"
            />
            <button type="button" onClick={saveGoal} className="btn btn-sm">ذخیره هدف</button>
          </div>
        </section>

        {/* Upcoming Exams & Assignments */}
        <section className="glass grid gap-2.5 p-4 sm:p-5">
          <h2 className="m-0 text-base font-extrabold">مهلت‌های پیش‌رو</h2>
          {upcoming.length === 0 ? (
            <p className="m-0 text-xs text-muted">تکلیف یا آزمون نزدیکی ثبت نشده است.</p>
          ) : (
            upcoming.map((u) => (
              <Link key={`${u.kind}-${u.id}`} href={u.href} className="glass-2 flex items-center justify-between gap-2 p-3 text-xs transition hover:border-[var(--brand-2)]">
                <div className="min-w-0">
                  <div className="truncate font-bold">{u.title}</div>
                  <div className="text-faint">{u.due}</div>
                </div>
                <span className={`badge flex-none !text-[10.5px] ${u.kind === "exam" ? "badge-info" : "badge-warn"}`}>
                  {u.kind === "exam" ? "آزمون" : "تکلیف"}
                </span>
              </Link>
            ))
          )}
        </section>
      </aside>
    </div>
  );
}
