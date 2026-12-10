"use client";
import { useState } from "react";
import { ChevronLeft, ChevronRight, Download, Maximize2, Minimize2, ZoomIn, ZoomOut } from "lucide-react";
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

  function go(next: number) {
    const p = Math.max(1, totalPages ? Math.min(totalPages, next) : next);
    setPage(p);
    fetch(`/api/library/${resourceId}/progress`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lastPage: p }),
    }).catch(() => {});
  }

  const src = `${fileUrl}#page=${page}&zoom=${zoom}`;

  return (
    <div className={full ? "fixed inset-0 z-50 flex flex-col bg-[var(--bg-a)] p-3" : "grid gap-3"}>
      <div className="glass flex flex-wrap items-center gap-2 p-2.5">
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
            className="input !min-h-[32px] !w-16 text-center"
            aria-label="شماره صفحه"
          />
          {totalPages && <span>از {fa(totalPages)}</span>}
        </div>
        <button type="button" className="btn btn-sm" onClick={() => go(page + 1)} disabled={!!totalPages && page >= totalPages} aria-label="صفحه بعدی">
          بعدی<ChevronLeft size={16} />
        </button>

        <span className="mx-1 h-5 w-px bg-[var(--glass-border)]" />

        <button type="button" className="btn btn-icon btn-sm" onClick={() => setZoom((z) => Math.max(50, z - 25))} aria-label="کوچک‌نمایی"><ZoomOut size={15} /></button>
        <span className="num text-xs font-bold">{fa(zoom)}٪</span>
        <button type="button" className="btn btn-icon btn-sm" onClick={() => setZoom((z) => Math.min(200, z + 25))} aria-label="بزرگ‌نمایی"><ZoomIn size={15} /></button>

        <span className="flex-1" />

        {allowDownload && (
          <a href={`${fileUrl}?dl=1`} className="btn btn-sm btn-primary" download>
            <Download size={14} />دانلود
          </a>
        )}
        <button type="button" className="btn btn-sm" onClick={() => setFull((v) => !v)}>
          {full ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          {full ? "بستن تمام‌صفحه" : "تمام‌صفحه"}
        </button>
      </div>

      <div className={`glass-solid overflow-hidden ${full ? "flex-1" : "h-[75vh] min-h-[480px]"}`}>
        <iframe
          key={src}
          src={src}
          title={title}
          className="h-full w-full border-0"
        />
      </div>
    </div>
  );
}
