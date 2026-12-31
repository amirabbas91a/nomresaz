"use client";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, ExternalLink, Eye, Maximize2, Minimize2 } from "lucide-react";
import { fa } from "@/lib/jalali";
import { AnnotateToolbar, AnnotationCanvas, useAnnotate, type Stroke } from "@/components/FileViewer";

type Props = {
  resourceId: number;
  fileUrl: string;
  title: string;
  initialPage: number;
  totalPages: number | null;
  allowDownload: boolean;
};

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global { interface Window { pdfjsLib?: any } }

let pdfJsPromise: Promise<any> | null = null;
function loadPdfJs(): Promise<any> {
  if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
  if (!pdfJsPromise) {
    pdfJsPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
      s.onload = () => {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc =
          "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
        resolve(window.pdfjsLib);
      };
      s.onerror = () => { pdfJsPromise = null; reject(new Error("pdf.js load failed")); };
      document.head.appendChild(s);
    });
  }
  return pdfJsPromise;
}

export function PdfReader({ resourceId, fileUrl, title, initialPage, totalPages, allowDownload }: Props) {
  const [page, setPage] = useState(initialPage || 1);
  const [pages, setPages] = useState<number | null>(totalPages);
  const [full, setFull] = useState(false);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [aspect, setAspect] = useState(1.414);
  const [strokesByPage, setStrokesByPage] = useState<Record<number, Stroke[]>>({});
  const a = useAnnotate();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const docRef = useRef<any>(null);
  const renderTask = useRef<any>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const strokes = strokesByPage[page] ?? [];
  const setStrokes = (s: Stroke[]) => setStrokesByPage((m) => ({ ...m, [page]: s }));

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const pdfjs = await loadPdfJs();
        const doc = await pdfjs.getDocument({ url: fileUrl }).promise;
        if (cancelled) return;
        docRef.current = doc;
        setPages(doc.numPages);
      } catch {
        if (!cancelled) { setError(true); setLoading(false); }
      }
    })();
    return () => { cancelled = true; };
  }, [fileUrl]);

  useEffect(() => {
    const doc = docRef.current;
    if (!doc) return;
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const p = await doc.getPage(Math.min(page, doc.numPages));
        const base = p.getViewport({ scale: 1 });
        const targetW = Math.min(1600, 900 * (a.zoom / 100)) * Math.min(2, window.devicePixelRatio || 1);
        const viewport = p.getViewport({ scale: targetW / base.width });
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        setAspect(base.height / base.width);
        renderTask.current?.cancel?.();
        renderTask.current = p.render({ canvasContext: canvas.getContext("2d"), viewport });
        await renderTask.current.promise;
        if (!cancelled) setLoading(false);
      } catch (e: any) {
        if (!cancelled && e?.name !== "RenderingCancelledException") { setError(true); setLoading(false); }
      }
    })();
    return () => { cancelled = true; };
  }, [page, a.zoom, pages]);

  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setFull(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [full]);

  function go(next: number) {
    const p = Math.max(1, pages ? Math.min(pages, next) : next);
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

  return (
    <div className={full ? "fixed inset-0 z-50 flex flex-col gap-2 overflow-auto bg-[var(--bg-a)] p-2.5 sm:p-3" : "grid gap-3"}>
      <div className="glass flex flex-wrap items-center gap-1.5 p-2 sm:gap-2 sm:p-2.5">
        <button type="button" className="btn btn-sm" onClick={() => go(page - 1)} disabled={page <= 1} aria-label="صفحه قبلی">
          <ChevronRight size={16} />قبلی
        </button>
        <div className="flex items-center gap-1.5 text-xs font-bold">
          <span>صفحه</span>
          <input
            type="number" min={1} max={pages ?? 5000} value={page}
            onChange={(e) => go(Number(e.target.value) || 1)}
            className="input !min-h-[32px] !w-14 text-center sm:!w-16" aria-label="شماره صفحه"
          />
          {pages && <span>از {fa(pages)}</span>}
        </div>
        <button type="button" className="btn btn-sm" onClick={() => go(page + 1)} disabled={!!pages && page >= pages} aria-label="صفحه بعدی">
          بعدی<ChevronLeft size={16} />
        </button>
        <span className="flex-1" />
        <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm">
          <ExternalLink size={14} /><span className="hidden sm:inline">باز کردن در تب جدید</span><span className="sm:hidden">تب جدید</span>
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

      <AnnotateToolbar {...a} onUndo={() => setStrokes(strokes.slice(0, -1))} onClear={() => setStrokes([])} canUndo={strokes.length > 0} />

      {error ? (
        <div className="glass-solid grid gap-3 p-5 text-center">
          <p className="m-0 text-sm text-muted">نمایش داخل سایت برای این فایل نشد؛ با دکمه‌های زیر بازش کن.</p>
          <a href={fileUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary w-full"><Eye size={16} />مشاهده فایل</a>
          {allowDownload && <a href={`${fileUrl}?dl=1`} download className="btn w-full"><Download size={16} />دانلود فایل</a>}
        </div>
      ) : (
        <div className={`glass-solid overflow-auto p-2 ${full ? "flex-1" : "max-h-[80dvh]"}`}>
          <div className="relative mx-auto" style={{ width: `${a.zoom}%`, maxWidth: a.zoom <= 100 ? "900px" : undefined }}>
            <canvas ref={canvasRef} title={title} className="block w-full rounded-lg bg-white" />
            <AnnotationCanvas strokes={strokes} setStrokes={setStrokes} tool={a.tool} color={a.color} width={a.width} aspect={aspect} />
            {loading && (
              <div className="absolute inset-0 grid place-items-center rounded-lg bg-black/10 text-sm font-bold">در حال آماده‌سازی صفحه…</div>
            )}
          </div>
        </div>
      )}
      <p className="m-0 text-xs text-muted">با قلم روی صفحه بنویس، با پاک‌کن پاک کن و با زوم بزرگ و کوچکش کن. نوشته هر صفحه جدا می‌ماند و فقط برای خودت روی همین صفحه است.</p>
    </div>
  );
}
