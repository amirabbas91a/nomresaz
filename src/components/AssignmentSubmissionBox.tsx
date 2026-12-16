"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ChevronDown, ChevronUp, Loader2, MessageSquare, Paperclip, Save, Send, Upload } from "lucide-react";
import { formatJalali } from "@/lib/jalali";
import { StatusBadge } from "./ui";
import { useToast } from "./Toast";

type Sub = {
  status: string;
  body: string;
  fileId: string | null;
  fileName: string | null;
  feedback: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
} | null;

export function AssignmentSubmissionBox({ assignmentId, initial, isDone }: { assignmentId: number; initial: Sub; isDone: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(initial?.status === "needs_revision");
  const [body, setBody] = useState(initial?.body ?? "");
  const [fileId, setFileId] = useState<string | null>(initial?.fileId ?? null);
  const [fileName, setFileName] = useState<string | null>(initial?.fileName ?? null);
  const [status, setStatus] = useState<string>(initial?.status ?? (isDone ? "reviewed" : "not_started"));
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  async function upload(file: File) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("purpose", "assignment");
      const r = await fetch("/api/files", { method: "POST", body: fd });
      const j = (await r.json().catch(() => ({}))) as { error?: string; file?: { id: string; name: string } };
      if (!r.ok || !j.file) throw new Error(j.error ?? "بارگذاری ناموفق بود.");
      setFileId(j.file.id);
      setFileName(j.file.name);
      toast("ok", "فایل پیوست شد.");
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "خطا در آپلود");
    } finally {
      setUploading(false);
    }
  }

  async function save(nextStatus: "in_progress" | "submitted") {
    setBusy(true);
    try {
      const r = await fetch(`/api/assignments/${assignmentId}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body, fileId, status: nextStatus }),
      });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(j.error ?? "ثبت ناموفق بود.");
      setStatus(nextStatus);
      toast("ok", nextStatus === "submitted" ? "پاسخ تکلیف با موفقیت ارسال شد." : "پیش‌نویس در حال انجام ذخیره شد.");
      router.refresh();
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "خطا");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 border-t border-[var(--glass-border)] pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={status} />
          {initial?.submittedAt && (
            <span className="text-xs text-faint">ارسال: {formatJalali(initial.submittedAt, true)}</span>
          )}
        </div>
        <button type="button" onClick={() => setOpen((v) => !v)} className="btn btn-sm btn-ghost text-brand2">
          {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          {status === "not_started" ? "ارسال پاسخ" : status === "reviewed" ? "مشاهده پاسخ و بازخورد" : "ویرایش پاسخ"}
        </button>
      </div>

      {initial?.feedback && (
        <div className="mt-3 rounded-xl border border-[var(--brand)]/25 bg-[var(--brand-soft)] p-3 text-sm">
          <div className="mb-1 inline-flex items-center gap-1.5 text-xs font-extrabold text-brand2">
            <MessageSquare size={14} />
            بازخورد معلم {initial.reviewedAt ? `(${formatJalali(initial.reviewedAt)})` : ""}
          </div>
          <p className="m-0 whitespace-pre-line text-xs leading-6 sm:text-sm">{initial.feedback}</p>
        </div>
      )}

      {open && (
        <div className="glass-2 mt-3 grid gap-3 p-3.5 sm:p-4">
          <textarea
            className="input text-sm"
            rows={4}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="پاسخ یا توضیح تکلیف خودت را اینجا بنویس…"
            disabled={status === "reviewed"}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {status !== "reviewed" && (
                <label className="btn btn-sm cursor-pointer">
                  {uploading ? <Loader2 size={14} className="spin" /> : <Upload size={14} />}
                  پیوست تصویر / صدا / PDF
                  <input
                    type="file"
                    accept="image/*,audio/*,application/pdf"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void upload(f);
                    }}
                  />
                </label>
              )}
              {fileId && (
                <a href={`/api/files/${fileId}?dl=1`} className="inline-flex items-center gap-1 text-xs font-bold text-brand2 underline">
                  <Paperclip size={13} />
                  {fileName || "فایل پیوست‌شده"}
                </a>
              )}
            </div>
            {status !== "reviewed" && (
              <div className="flex gap-2">
                <button type="button" disabled={busy || uploading} onClick={() => save("in_progress")} className="btn btn-sm">
                  <Save size={14} />
                  ذخیره پیش‌نویس
                </button>
                <button type="button" disabled={busy || uploading} onClick={() => save("submitted")} className="btn btn-primary btn-sm">
                  {busy ? <Loader2 size={14} className="spin" /> : <Send size={14} />}
                  ارسال برای معلم
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
