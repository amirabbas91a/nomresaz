"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, ExternalLink, Eye, Maximize2, Minimize2, ZoomIn, ZoomOut } from "lucide-react";
import { fa } from "@/lib/jalali";

type Props = {
  resourceId: number;
  fileUrl: string;
  title: string;
  initialPage: number;
  totalPages: number | null;
  allowDownload: boolean;
};

export function PdfReader({ resourceId, fileUrl, title, initialPage, totalPages, allowDownload }: Props) {
  const [page, setPage] = useState(initialPage || 1);
  const [zoom, setZoom] = useState(100);
  const [full, setFull] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isMobile, setIsMobile] = useState<boolean | null>(null);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFull(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [full]);

  function go(next: number) {
    const p = Math.max(1, totalPages ? Math.min(totalPages, next) : next);
    setPage(p);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      fetch(`/api/library/${resourceId}/progress`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lastPage: p }),
      }).catch(() => {});
    }, 500);
  }

  const src = `${fileUrl}#page=${page}&zoom=${zoom}`;

  return (
    <div className={full ? "fixed inset-0 z-50 flex flex-col bg-[var(--bg-a)] p-2.5 sm:p-3" : "grid gap-3"}>
      <div className="glass flex flex-wrap items-center gap-1.5 p-2 sm:gap-2 sm:p-2.5">
        <button type="button" className="btn btn-sm" onClick={() => go(page - 1)} disabled={page <= 1} aria-label="صفحه قبلی">
          <ChevronRight size={16} />قبلی
        </button>
        <div className="flex items-center gap-1.5 text-xs font-bold">
          <span>صفحه</span>
          <input
            type="number"
            min={1}
            max={totalPages ?? 5000}
            value={page}
            onChange={(e) => go(Number(e.target.value) || 1)}
            className="input !min-h-[32px] !w-14 text-center sm:!w-16"
            aria-label="شماره صفحه"
          />
          {totalPages && <span>از {fa(totalPages)}</span>}
        </div>
        <button type="button" className="btn btn-sm" onClick={() => go(page + 1)} disabled={!!totalPages && page >= totalPages} aria-label="صفحه بعدی">
          بعدی<ChevronLeft size={16} />
        </button>

        <span className="mx-1 hidden h-5 w-px bg-[var(--glass-border)] sm:inline-block" />

        <button type="button" className="btn btn-icon btn-sm" onClick={() => setZoom((z) => Math.max(50, z - 25))} aria-label="کوچک‌نمایی"><ZoomOut size={15} /></button>
        <span className="num text-xs font-bold">{fa(zoom)}٪</span>
        <button type="button" className="btn btn-icon btn-sm" onClick={() => setZoom((z) => Math.min(200, z + 25))} aria-label="بزرگ‌نمایی"><ZoomIn size={15} /></button>

        <span className="flex-1" />

        <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm">
          <ExternalLink size={14} />
          <span className="hidden sm:inline">باز کردن در تب جدید</span>
          <span className="sm:hidden">تب جدید</span>
        </a>
        {allowDownload && (
          <a href={`${fileUrl}?dl=1`} className="btn btn-sm btn-primary" download>
            <Download size={14} />دانلود
          </a>
        )}
        <button type="button" className="btn btn-sm" onClick={() => setFull((v) => !v)}>
          {full ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          <span className="hidden sm:inline">{full ? "بستن تمام‌صفحه" : "تمام‌صفحه"}</span>
        </button>
      </div>

      {isMobile && !full ? (
        <div className="glass-solid grid gap-3 p-5 text-center">
          <p className="m-0 text-sm text-muted">روی گوشی این فایل با برنامهٔ خود گوشی باز می‌شود تا راحت ببینی و دانلودش کنی.</p>
          <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary w-full"><Eye size={16} />مشاهده فایل</a>
          {allowDownload && (
            <a href={`${fileUrl}?dl=1`} download className="btn w-full"><Download size={16} />دانلود فایل</a>
          )}
        </div>
      ) : isMobile === null && !full ? (
        <div className="glass-solid grid h-[40dvh] place-items-center p-5 text-sm text-muted">در حال آماده‌سازی فایل…</div>
      ) : (
        <div className={`glass-solid overflow-hidden ${full ? "flex-1" : "h-[65dvh] min-h-[380px] sm:h-[75vh]"}`}>
          <iframe
            key={src}
            src={src}
            title={title}
            className="h-full w-full border-0"
          />
        </div>
      )}
    </div>
  );
}
