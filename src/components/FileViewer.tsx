"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Eraser, Hand, Pen, Trash2, Undo2, ZoomIn, ZoomOut } from "lucide-react";
import { fa } from "@/lib/jalali";

export type Stroke = { color: string; width: number; eraser: boolean; points: [number, number][] };
type Tool = "pen" | "eraser" | "hand";

export const PEN_COLORS = [
  "#111827", "#dc2626", "#ea580c", "#f59e0b", "#eab308", "#16a34a",
  "#059669", "#0891b2", "#2563eb", "#7c3aed", "#db2777", "#ffffff",
];

export function AnnotateToolbar({
  tool, setTool, color, setColor, width, setWidth, zoom, setZoom, onUndo, onClear, canUndo,
}: {
  tool: Tool; setTool: (t: Tool) => void;
  color: string; setColor: (c: string) => void;
  width: number; setWidth: (w: number) => void;
  zoom: number; setZoom: (z: number) => void;
  onUndo: () => void; onClear: () => void; canUndo: boolean;
}) {
  return (
    <div className="glass flex flex-wrap items-center gap-1.5 p-2 sm:gap-2 sm:p-2.5">
      <button type="button" className={`btn btn-sm ${tool === "pen" ? "btn-primary" : ""}`} onClick={() => setTool("pen")} aria-label="قلم"><Pen size={15} />قلم</button>
      <button type="button" className={`btn btn-sm ${tool === "eraser" ? "btn-primary" : ""}`} onClick={() => setTool("eraser")} aria-label="پاک‌کن"><Eraser size={15} />پاک‌کن</button>
      <button type="button" className={`btn btn-sm ${tool === "hand" ? "btn-primary" : ""}`} onClick={() => setTool("hand")} aria-label="جابه‌جایی"><Hand size={15} />جابه‌جایی</button>

      <span className="mx-1 hidden h-5 w-px bg-[var(--glass-border)] sm:inline-block" />
      <div className="flex flex-wrap items-center gap-1" aria-label="رنگ قلم">
        {PEN_COLORS.map((c) => (
          <button
            key={c} type="button" aria-label={`رنگ ${c}`}
            onClick={() => { setColor(c); setTool("pen"); }}
            className="h-7 w-7 rounded-full border-2 transition-transform"
            style={{ background: c, borderColor: color === c && tool === "pen" ? "var(--accent, #2563eb)" : "rgba(0,0,0,.18)", transform: color === c && tool === "pen" ? "scale(1.15)" : undefined }}
          />
        ))}
        <input type="color" value={color} onChange={(e) => { setColor(e.target.value); setTool("pen"); }} className="h-7 w-9 cursor-pointer rounded border border-black/15 bg-transparent p-0" aria-label="رنگ دلخواه" />
      </div>

      <label className="flex items-center gap-1 text-xs font-bold">
        ضخامت
        <input type="range" min={1} max={14} value={width} onChange={(e) => setWidth(Number(e.target.value))} className="w-20" aria-label="ضخامت قلم" />
      </label>

      <span className="mx-1 hidden h-5 w-px bg-[var(--glass-border)] sm:inline-block" />
      <button type="button" className="btn btn-icon btn-sm" onClick={() => setZoom(Math.max(50, zoom - 25))} aria-label="کوچک‌نمایی"><ZoomOut size={15} /></button>
      <span className="num text-xs font-bold">{fa(zoom)}٪</span>
      <button type="button" className="btn btn-icon btn-sm" onClick={() => setZoom(Math.min(300, zoom + 25))} aria-label="بزرگ‌نمایی"><ZoomIn size={15} /></button>

      <span className="flex-1" />
      <button type="button" className="btn btn-sm" onClick={onUndo} disabled={!canUndo} aria-label="برگردان"><Undo2 size={15} />برگردان</button>
      <button type="button" className="btn btn-sm" onClick={onClear} disabled={!canUndo} aria-label="پاک کردن همه نوشته‌ها"><Trash2 size={15} />پاک کردن همه</button>
    </div>
  );
}

export function useAnnotate() {
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState("#dc2626");
  const [width, setWidth] = useState(3);
  const [zoom, setZoom] = useState(100);
  return { tool, setTool, color, setColor, width, setWidth, zoom, setZoom };
}

/** لایه نقاشی روی فایل؛ مختصات نرمال‌اند تا با زوم جابه‌جا نشوند. */
export function AnnotationCanvas({
  strokes, setStrokes, tool, color, width, aspect,
}: {
  strokes: Stroke[];
  setStrokes: (s: Stroke[]) => void;
  tool: Tool; color: string; width: number;
  aspect: number; // height / width
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<Stroke | null>(null);
  const W = 1400;
  const H = Math.max(200, Math.round(W * (aspect || 1.414)));

  const redraw = useCallback((list: Stroke[]) => {
    const canvas = ref.current; if (!canvas) return;
    const ctx = canvas.getContext("2d"); if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const s of list) {
      if (s.points.length === 0) continue;
      ctx.globalCompositeOperation = s.eraser ? "destination-out" : "source-over";
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width * (canvas.width / 700);
      ctx.beginPath();
      s.points.forEach(([x, y], i) => {
        const px = x * canvas.width, py = y * canvas.height;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      if (s.points.length === 1) ctx.lineTo(s.points[0][0] * canvas.width + 0.1, s.points[0][1] * canvas.height + 0.1);
      ctx.stroke();
    }
    ctx.globalCompositeOperation = "source-over";
  }, []);

  useEffect(() => { redraw(strokes); }, [strokes, redraw, H]);

  function pos(e: React.PointerEvent): [number, number] {
    const r = ref.current!.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  }

  return (
    <canvas
      ref={ref} width={W} height={H}
      className="absolute inset-0 h-full w-full"
      style={{ touchAction: tool === "hand" ? "auto" : "none", cursor: tool === "hand" ? "grab" : "crosshair" }}
      onPointerDown={(e) => {
        if (tool === "hand") return;
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        drawing.current = { color, width: tool === "eraser" ? width * 4 : width, eraser: tool === "eraser", points: [pos(e)] };
        redraw([...strokes, drawing.current]);
      }}
      onPointerMove={(e) => {
        if (!drawing.current) return;
        drawing.current.points.push(pos(e));
        redraw([...strokes, drawing.current]);
      }}
      onPointerUp={() => {
        if (!drawing.current) return;
        setStrokes([...strokes, drawing.current]);
        drawing.current = null;
      }}
      onPointerCancel={() => { drawing.current = null; redraw(strokes); }}
    />
  );
}

/** نمایش عکس داخل سایت با زوم و قلم. */
export function ImageViewer({ fileUrl, title }: { fileUrl: string; title: string }) {
  const a = useAnnotate();
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [aspect, setAspect] = useState(1.414);
  return (
    <div className="grid gap-3">
      <AnnotateToolbar {...a} onUndo={() => setStrokes(strokes.slice(0, -1))} onClear={() => setStrokes([])} canUndo={strokes.length > 0} />
      <div className="glass-solid max-h-[80dvh] overflow-auto p-2">
        <div className="relative mx-auto" style={{ width: `${a.zoom}%`, maxWidth: a.zoom <= 100 ? "900px" : undefined }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={fileUrl} alt={title} draggable={false}
            className="block w-full select-none rounded-lg"
            onLoad={(e) => { const i = e.currentTarget; if (i.naturalWidth) setAspect(i.naturalHeight / i.naturalWidth); }}
          />
          <AnnotationCanvas strokes={strokes} setStrokes={setStrokes} tool={a.tool} color={a.color} width={a.width} aspect={aspect} />
        </div>
      </div>
      <p className="m-0 text-xs text-muted">با قلم روی عکس بنویس، با پاک‌کن پاک کن و با دکمه‌های زوم بزرگ و کوچکش کن. نوشته‌ها فقط برای خودت روی همین صفحه‌اند.</p>
    </div>
  );
}
