"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, Download, Loader2, Paperclip, RotateCcw } from "lucide-react";
import { formatJalali } from "@/lib/jalali";
import { Empty, StatusBadge } from "./ui";
import { useToast } from "./Toast";

type Row = {
  id: number;
  assignmentId: number;
  assignmentTitle: string;
  studentName: string;
  studentGrade: string;
  subjectName: string | null;
  status: string;
  body: string;
  fileId: string | null;
  fileName: string | null;
  feedback: string | null;
  submittedAt: string | null;
};

export function AdminSubmissionsClient({ initial }: { initial: Row[] }) {
  const router = useRouter();
  const toast = useToast();
  const [rows, setRows] = useState(initial);
  const [filter, setFilter] = useState<"all" | "submitted" | "needs_revision" | "reviewed">("submitted");
  const [drafts, setDrafts] = useState<Record<number, string>>(
    Object.fromEntries(initial.map((r) => [r.id, r.feedback ?? ""])),
  );
  const [busyId, setBusyId] = useState<number | null>(null);

  const visible = filter === "all" ? rows : rows.filter((r) => r.status === filter);

  async function review(row: Row, status: "reviewed" | "needs_revision") {
    setBusyId(row.id);
    try {
      const r = await fetch(`/api/assignments/${row.assignmentId}/submit`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ submissionId: row.id, status, feedback: drafts[row.id] ?? "" }),
      });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(j.error ?? "ثبت بررسی ناموفق بود.");
      setRows((prev) => prev.map((x) => (x.id === row.id ? { ...x, status, feedback: drafts[row.id] ?? "" } : x)));
      toast("ok", status === "reviewed" ? "تکلیف بررسی و تأیید شد." : "به عنوان نیازمند اصلاح بازگردانده شد.");
      router.refresh();
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "خطا");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="grid gap-4">
      <div className="chip-row">
        {[
          { id: "submitted" as const, label: "در انتظار بررسی" },
          { id: "needs_revision" as const, label: "نیازمند اصلاح" },
          { id: "reviewed" as const, label: "بررسی‌شده" },
          { id: "all" as const, label: "همه" },
        ].map((f) => (
          <button key={f.id} type="button" onClick={() => setFilter(f.id)} className="chip" aria-pressed={filter === f.id}>
            {f.label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <Empty title="موردی در این وضعیت نیست" text="پاسخ‌های ارسالی دانش‌آموزان اینجا برای بررسی و ثبت بازخورد نمایش داده می‌شوند." />
      ) : (
        <div className="grid gap-4">
          {visible.map((r) => (
            <article key={r.id} className="glass-solid grid gap-3 p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="m-0 text-base font-extrabold">{r.assignmentTitle}</h3>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span className="font-bold text-ink">{r.studentName}</span>
                    <span>پایه {r.studentGrade}</span>
                    {r.subjectName && <span className="badge badge-info">{r.subjectName}</span>}
                    {r.submittedAt && <span>ارسال: {formatJalali(r.submittedAt, true)}</span>}
                  </div>
                </div>
                <StatusBadge status={r.status} />
              </div>

              {r.body && (
                <div className="glass-2 whitespace-pre-line p-3.5 text-sm leading-7">{r.body}</div>
              )}

              {r.fileId && (
                <div>
                  <a href={`/api/files/${r.fileId}?dl=1`} className="btn btn-sm">
                    <Paperclip size={14} />
                    {r.fileName || "فایل ارسالی دانش‌آموز"}
                    <Download size={14} />
                  </a>
                </div>
              )}

              <div className="grid gap-2 border-t border-[var(--glass-border)] pt-3">
                <label className="label !mb-0" htmlFor={`fb-${r.id}`}>بازخورد معلم</label>
                <textarea
                  id={`fb-${r.id}`}
                  rows={2}
                  className="input text-sm"
                  value={drafts[r.id] ?? ""}
                  onChange={(e) => setDrafts((d) => ({ ...d, [r.id]: e.target.value }))}
                  placeholder="نظر، نمره یا نکته اصلاحی برای دانش‌آموز…"
                />
                <div className="flex flex-wrap justify-end gap-2">
                  <button type="button" disabled={busyId === r.id} onClick={() => review(r, "needs_revision")} className="btn btn-sm btn-danger">
                    <RotateCcw size={14} />
                    نیازمند اصلاح
                  </button>
                  <button type="button" disabled={busyId === r.id} onClick={() => review(r, "reviewed")} className="btn btn-sm btn-primary">
                    {busyId === r.id ? <Loader2 size={14} className="spin" /> : <CheckCircle2 size={14} />}
                    تأیید و ثبت بازخورد
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
