"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowDown, ArrowUp, Bold, Camera, Check, Copy, Eraser, Eye, FileDown, FileText, Heading1, Heading2, Heading3,
  Image as ImageIcon, Italic, List, ListOrdered, Loader2, Mic, Pause, Play, Printer, Quote, Redo2, Send, Sparkles, Square, Table2, Trash2, Type, Undo2, Upload,
} from "lucide-react";
import { MarkdownView } from "./MarkdownView";
import { useToast } from "./Toast";
import { fa } from "@/lib/jalali";
import { normalizeFa, uid } from "@/lib/utils";
import type { NotebookSource } from "@/db/schema";

type SubjectItem = { id: number; name: string; teacher: string | null; imageUrl: string | null };

type Props = {
  nb: {
    id: number;
    title: string;
    description: string;
    coverImageUrl: string;
    subjectId: number | null;
    style: string;
    sources: NotebookSource[];
    content: string;
    status: string;
    statusNote: string | null;
    hasDocx: boolean;
  };
  subjects: SubjectItem[];
  canPublishDirect?: boolean;
  baleReady?: boolean;
  baleChannelUrl?: string;
};

const STEPS = ["ورود محتوا", "بازبینی متن", "درس و سبک", "ویرایش", "خروجی و انتشار"];
const STYLES = [["full", "کامل"], ["summary", "خلاصه"], ["exam", "مرور امتحانی"], ["custom", "دلخواه"]];
const STATUS_FA: Record<string, string> = { draft: "پیش‌نویس", pending: "در انتظار تأیید", published: "منتشرشده", failed: "ناموفق / ردشده" };
const AI_STAGES = [
  "در حال خواندن مطالب شما...",
  "در حال استخراج متن...",
  "در حال اصلاح اشتباهات...",
  "در حال مرتب‌سازی مطالب...",
  "در حال شناسایی نکات مهم...",
  "در حال دسته‌بندی موضوعات...",
  "در حال آماده‌سازی نکته‌نامه...",
];

function ToolBtn({ onClick, label, disabled, children }: { onClick: () => void; label: string; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={onClick} aria-label={label} title={label} disabled={disabled}>
      {children}
    </button>
  );
}

export function NotebookWorkspace({ nb, subjects, canPublishDirect = false, baleReady = false, baleChannelUrl = "https://ble.ir/moaalem2" }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState(nb.content ? 3 : 0);
  const [inTab, setInTab] = useState<"text" | "image" | "audio">("text");
  const [title, setTitle] = useState(nb.title);
  const [description, setDescription] = useState(nb.description);
  const [coverImageUrl, setCoverImageUrl] = useState(nb.coverImageUrl);
  const [subjectId, setSubjectId] = useState<number | null>(nb.subjectId);
  const [style, setStyle] = useState(nb.style);
  const [sources, setSources] = useState<NotebookSource[]>(nb.sources);
  const [content, setContent] = useState(nb.content);
  const [status, setStatus] = useState(nb.status);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [busy, setBusy] = useState<string | null>(null);
  const [aiStage, setAiStage] = useState(0);
  const [aiNote, setAiNote] = useState("");
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [draftText, setDraftText] = useState("");
  const [docxUrl, setDocxUrl] = useState<string | null>(null);
  const [showPrev, setShowPrev] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [baleAttachDocx, setBaleAttachDocx] = useState(true);
  const [baleChatId, setBaleChatId] = useState("");
  const [baleText, setBaleText] = useState("");
  const [baleStatus, setBaleStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const taRef = useRef<HTMLTextAreaElement>(null);
  const hist = useRef<{ stack: string[]; idx: number }>({ stack: [nb.content], idx: 0 });
  const dirty = useRef(false);
  const readOnly = status === "pending" || status === "published";
  const subject = subjects.find((s) => s.id === subjectId);

  useEffect(() => {
    if (busy !== "ai-build") return;
    const t = setInterval(() => setAiStage((i) => (i + 1) % AI_STAGES.length), 1800);
    return () => clearInterval(t);
  }, [busy]);

  const mark = () => { dirty.current = true; };
  const pushHist = (v: string) => { const h = hist.current; h.stack = [...h.stack.slice(0, h.idx + 1), v].slice(-100); h.idx = h.stack.length - 1; };
  const edit = (v: string, record = true) => { setContent(v); mark(); if (record) pushHist(v); };
  const undo = () => { const h = hist.current; if (h.idx > 0) { h.idx--; setContent(h.stack[h.idx]); mark(); } };
  const redo = () => { const h = hist.current; if (h.idx < h.stack.length - 1) { h.idx++; setContent(h.stack[h.idx]); mark(); } };

  const save = useCallback(async () => {
    setSaveState("saving");
    const r = await fetch(`/api/notebooks/${nb.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: title || "بدون عنوان", description: description || null, coverImageUrl: coverImageUrl || null, subjectId, style, content, sources }),
    }).catch(() => null);
    setSaveState(r?.ok ? "saved" : "error");
    if (r?.ok) dirty.current = false;
    return !!r?.ok;
  }, [nb.id, title, description, coverImageUrl, subjectId, style, content, sources]);

  useEffect(() => {
    if (readOnly || !dirty.current) return;
    const t = setTimeout(save, 2000);
    return () => clearTimeout(t);
  }, [title, description, coverImageUrl, subjectId, style, content, sources, save, readOnly]);

  const setSrc = (list: NotebookSource[]) => { setSources(list); mark(); };

  async function postFile(url: string, file: File) {
    const fd = new FormData();
    fd.append("file", file);
    const r = await fetch(url, { method: "POST", body: fd });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error ?? "خطا در پردازش");
    return j as { text: string; uncertain?: boolean };
  }

  async function uploadCover(file: File) {
    setBusy("cover");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const r = await fetch("/api/files", { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "خطا در آپلود تصویر");
      setCoverImageUrl(j.url);
      mark();
      toast("ok", "تصویر جلد بارگذاری شد.");
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "خطا در آپلود");
    }
    setBusy(null);
  }

  async function addImages(files: FileList | null) {
    if (!files) return;
    for (const f of Array.from(files)) {
      const id = uid();
      setPreviews((p) => ({ ...p, [id]: URL.createObjectURL(f) }));
      setBusy(`ocr-${id}`);
      let text = "";
      let uncertain = false;
      try {
        const r = await postFile("/api/notebooks/ocr", f);
        text = r.text;
        uncertain = !!r.uncertain;
        toast("ok", `متن «${f.name}» استخراج شد؛ لطفاً بازبینی کنید.`);
      } catch (e) {
        toast("error", e instanceof Error ? e.message : "OCR ناموفق بود");
      }
      setSources((s) => [...s, { id, type: "image", name: f.name, text, uncertain }]);
      mark();
    }
    setBusy(null);
  }

  // Audio recording (multiple segments)
  const recRef = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const [rec, setRec] = useState<"idle" | "rec" | "paused">("idle");
  const [segments, setSegments] = useState<{ id: string; url: string; blob: Blob; name: string }[]>([]);
  async function startRec() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      chunks.current = [];
      mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks.current, { type: mr.mimeType || "audio/webm" });
        setSegments((s) => [...s, { id: uid(), url: URL.createObjectURL(blob), blob, name: `ضبط ${fa(s.length + 1)}` }]);
        setRec("idle");
      };
      mr.start();
      recRef.current = mr;
      setRec("rec");
    } catch {
      toast("error", "دسترسی به میکروفن داده نشد یا پشتیبانی نمی‌شود.");
    }
  }
  async function transcribe(id: string, blob: Blob, name: string) {
    setBusy(`stt-${id}`);
    try {
      const ext = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : blob.type.includes("wav") ? "wav" : blob.type.includes("mpeg") ? "mp3" : "webm";
      const r = await postFile("/api/notebooks/transcribe", new File([blob], `${name}.${ext}`, { type: blob.type.split(";")[0] || "audio/webm" }));
      setSrc([...sources, { id: uid(), type: "audio", name, text: r.text }]);
      toast("ok", "متن گفتار آماده شد؛ لطفاً بازبینی کنید.");
    } catch (e) {
      toast("error", e instanceof Error ? e.message : "تبدیل ناموفق بود");
    }
    setBusy(null);
  }

  async function ai(mode: string, whole = false) {
    if (busy) return;
    const ta = taRef.current;
    const hasSel = !whole && ta && ta.selectionEnd > ta.selectionStart && step === 3;
    const input = mode === "build"
      ? sources.map((s, i) => `--- منبع ${i + 1} (${s.name}) ---\n${s.text}`).join("\n\n")
      : hasSel
        ? content.slice(ta!.selectionStart, ta!.selectionEnd)
        : content;
    if (!input.trim()) return toast("error", "متنی برای پردازش وجود ندارد.");
    if (mode === "build" && content.trim() && !confirm("متن فعلی ویرایشگر با خروجی جدید جایگزین می‌شود. ادامه می‌دهید؟")) return;
    setAiStage(0);
    setBusy(`ai-${mode}`);
    setAiNote(mode === "build" ? AI_STAGES[0] : "در حال پردازش با هوش مصنوعی…");
    try {
      const r = await fetch("/api/notebooks/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode, text: input, style, subject: subject?.name }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "خطای سرویس");
      if (mode === "title" || mode === "ambiguity") {
        setAiNote(j.text);
        setBusy(null);
        return;
      }
      if (hasSel) edit(content.slice(0, ta!.selectionStart) + j.text + content.slice(ta!.selectionEnd));
      else edit(j.text);
      setAiNote("");
      toast("ok", "اعمال شد؛ با Undo می‌توانید برگردید.");
      if (mode === "build") setStep(3);
    } catch (e) {
      setAiNote("");
      toast("error", e instanceof Error ? e.message : "خطا");
    }
    setBusy(null);
  }

  function wrap(before: string, after = before) {
    const ta = taRef.current;
    if (!ta) return;
    const { selectionStart: s, selectionEnd: e } = ta;
    const sel = content.slice(s, e) || "متن";
    edit(content.slice(0, s) + before + sel + after + content.slice(e));
    setTimeout(() => { ta.focus(); ta.setSelectionRange(s + before.length, s + before.length + sel.length); });
  }
  function linePrefix(p: string) {
    const ta = taRef.current;
    if (!ta) return;
    const s = content.lastIndexOf("\n", ta.selectionStart - 1) + 1;
    edit(content.slice(0, s) + p + content.slice(s));
    setTimeout(() => ta.focus());
  }
  const insertAt = (txt: string) => {
    const ta = taRef.current;
    const p = ta?.selectionStart ?? content.length;
    edit(content.slice(0, p) + txt + content.slice(p));
  };

  async function makeDocx() {
    setBusy("docx");
    await save();
    const r = await fetch(`/api/notebooks/${nb.id}/docx`, { method: "POST" });
    const j = await r.json().catch(() => ({}));
    setBusy(null);
    if (!r.ok) return toast("error", j.error ?? "ساخت DOCX ناموفق بود");
    setDocxUrl(j.url);
    toast("ok", "فایل Word (DOCX) آماده شد.");
  }

  async function action(a: "request" | "withdraw" | "publish_direct") {
    setBusy(a);
    if (a !== "withdraw") await save();
    const r = await fetch(`/api/notebooks/${nb.id}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: a }),
    });
    const j = await r.json().catch(() => ({}));
    setBusy(null);
    if (!r.ok) return toast("error", j.error ?? "خطا");
    setStatus(a === "request" ? "pending" : a === "publish_direct" ? "published" : "draft");
    toast("ok", a === "request" ? "درخواست انتشار ثبت شد." : a === "publish_direct" ? "نکته‌نامه منتشر شد." : "درخواست بازپس گرفته شد.");
    router.refresh();
  }

  async function sendBale() {
    setBusy("bale");
    setBaleStatus(null);
    await save();
    const r = await fetch(`/api/notebooks/${nb.id}/status`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "send_bale",
        baleAttachDocx,
        baleChatId: baleChatId.trim() || undefined,
        baleText: baleText.trim() || undefined,
      }),
    });
    const j = await r.json().catch(() => ({}));
    setBusy(null);
    if (!r.ok) {
      setBaleStatus({ ok: false, msg: j.error ?? "ارسال به بله ناموفق بود." });
      toast("error", j.error ?? "ارسال به بله ناموفق بود");
      return;
    }
    setBaleStatus({ ok: true, msg: j.message ?? "با موفقیت به کانال بله ارسال شد." });
    toast("ok", "به کانال بله ارسال شد.");
  }

  async function remove() {
    if (!confirm("این نکته‌نامه حذف شود؟")) return;
    const r = await fetch(`/api/notebooks/${nb.id}`, { method: "DELETE" });
    if (r.ok) router.push("/notebook");
  }

  const readyBalePreview =
    baleText.trim() ||
    `📘 نکته‌نامه جدید: ${title}${subject ? `\n📚 درس: ${subject.name}${subject.teacher ? ` (${subject.teacher})` : ""}` : ""}${description ? `\n\n${description}` : ""}\n\n${content.slice(0, 600)}${content.length > 600 ? "…" : ""}`;

  return (
    <div className="grid gap-4 sm:gap-5">
      <nav aria-label="مراحل" className="glass flex snap-x items-center gap-1 overflow-x-auto p-1.5 sm:p-2">
        {STEPS.map((s, i) => (
          <button
            key={s}
            type="button"
            onClick={() => setStep(i)}
            aria-current={step === i ? "step" : undefined}
            className={`flex flex-none snap-start items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-bold sm:gap-2 sm:px-3 sm:text-sm ${step === i ? "bg-[var(--brand)] text-white" : "text-muted hover:bg-[var(--glass-bg-2)]"}`}
          >
            <span className={`grid h-5 w-5 place-items-center rounded-full text-[11px] sm:h-6 sm:w-6 sm:text-xs ${step === i ? "bg-white/25" : "bg-[var(--glass-bg-2)]"}`}>{fa(i + 1)}</span>
            {s}
          </button>
        ))}
        <span className="flex-1" />
        <span className="flex flex-none items-center gap-2 px-2 text-xs text-muted">
          {readOnly ? (
            <span className="badge badge-warn">{STATUS_FA[status]} (قفل ویرایش)</span>
          ) : saveState === "saving" ? (
            "در حال ذخیره…"
          ) : saveState === "saved" ? (
            "ذخیره شد ✓"
          ) : saveState === "error" ? (
            <span className="text-danger">خطا در ذخیره</span>
          ) : (
            ""
          )}
        </span>
      </nav>

      {step === 0 && (
        <section className="glass-solid p-3.5 sm:p-5">
          <h2 className="mt-0 text-lg font-extrabold">منابع نکته‌نامه را وارد کنید</h2>
          <p className="mt-0 text-sm text-muted">می‌توانید چند عکس، چند ضبط صدا و متن تایپ‌شده را در یک پروژه ترکیب کنید.</p>
          <div className="mb-4 grid gap-2 sm:grid-cols-3">
            {([
              ["text", "نوشتن مستقیم", "تایپ یا چسباندن متن جزوه", Type],
              ["image", "عکس و دوربین", "بارگذاری عکس یا عکاسی با موبایل", ImageIcon],
              ["audio", "ضبط یا فایل صدا", "تبدیل گفتار فارسی به متن", Mic],
            ] as const).map(([k, l, sub, Ic]) => (
              <button
                key={k}
                type="button"
                onClick={() => setInTab(k)}
                aria-pressed={inTab === k}
                className={`glass card-hover flex items-center gap-3 p-3.5 text-start ${inTab === k ? "ring-2 ring-[var(--brand)] bg-[var(--brand-soft)]" : ""}`}
              >
                <span className="grid h-10 w-10 flex-none place-items-center rounded-xl bg-[var(--brand-soft)] text-brand"><Ic size={20} /></span>
                <div className="min-w-0">
                  <div className="font-extrabold">{l}</div>
                  <div className="truncate text-xs text-muted">{sub}</div>
                </div>
              </button>
            ))}
          </div>

          {inTab === "text" && (
            <div className="grid gap-3">
              <textarea className="input" rows={8} placeholder="متن درس یا یادداشت‌های خود را بنویسید یا بچسبانید…" value={draftText} onChange={(e) => setDraftText(e.target.value)} aria-label="متن" />
              <button
                className="btn btn-primary w-fit"
                disabled={!draftText.trim() || readOnly}
                onClick={() => {
                  setSrc([...sources, { id: uid(), type: "text", name: `متن ${fa(sources.filter((s) => s.type === "text").length + 1)}`, text: draftText }]);
                  setDraftText("");
                  toast("ok", "به منابع افزوده شد.");
                }}
              >
                افزودن به منابع
              </button>
            </div>
          )}

          {inTab === "image" && (
            <div className="grid gap-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="glass-2 grid cursor-pointer place-items-center gap-2 border-2 border-dashed p-6 text-center">
                  <ImageIcon size={28} className="text-brand" />
                  <span className="font-bold">انتخاب چند عکس از گالری (PNG/JPEG/WebP تا ۴ مگابایت)</span>
                  <input type="file" multiple accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => addImages(e.target.files)} disabled={readOnly} />
                </label>
                <label className="glass-2 grid cursor-pointer place-items-center gap-2 border-2 border-dashed p-6 text-center">
                  <Camera size={28} className="text-brand" />
                  <span className="font-bold">گرفتن عکس با دوربین موبایل</span>
                  <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => addImages(e.target.files)} disabled={readOnly} />
                </label>
              </div>
              {busy?.startsWith("ocr") && (
                <div className="flex items-center gap-2 text-sm text-brand">
                  <Loader2 size={16} className="spin" />
                  در حال استخراج متن فارسی از تصویر (OCR)…
                </div>
              )}
            </div>
          )}

          {inTab === "audio" && (
            <div className="grid gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {rec === "idle" && <button className="btn btn-primary" onClick={startRec} disabled={readOnly}><Mic size={17} />شروع ضبط</button>}
                {rec === "rec" && (
                  <>
                    <button className="btn" onClick={() => { recRef.current?.pause(); setRec("paused"); }}><Pause size={17} />توقف موقت</button>
                    <button className="btn btn-danger" onClick={() => recRef.current?.stop()}><Square size={17} />پایان ضبط</button>
                    <span className="badge badge-danger">● در حال ضبط</span>
                  </>
                )}
                {rec === "paused" && (
                  <>
                    <button className="btn" onClick={() => { recRef.current?.resume(); setRec("rec"); }}><Play size={17} />ادامه</button>
                    <button className="btn btn-danger" onClick={() => recRef.current?.stop()}><Square size={17} />پایان ضبط</button>
                  </>
                )}
                <label className="btn cursor-pointer">
                  بارگذاری فایل صوتی
                  <input
                    type="file"
                    accept="audio/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) setSegments((s) => [...s, { id: uid(), url: URL.createObjectURL(f), blob: f, name: f.name.replace(/\.[^.]+$/, "") }]);
                    }}
                  />
                </label>
              </div>
              {segments.map((s) => (
                <div key={s.id} className="glass-2 flex flex-wrap items-center gap-3 p-3">
                  <span className="font-bold">{s.name}</span>
                  <audio controls src={s.url} className="h-9 max-w-full" />
                  <span className="flex-1" />
                  <button className="btn btn-sm btn-primary" onClick={() => transcribe(s.id, s.blob, s.name)} disabled={busy === `stt-${s.id}`}>
                    {busy === `stt-${s.id}` && <Loader2 size={15} className="spin" />}
                    تبدیل به متن
                  </button>
                  <button className="btn btn-sm btn-ghost text-danger" onClick={() => setSegments(segments.filter((x) => x.id !== s.id))} aria-label="حذف ضبط">
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
              <p className="hint m-0">هر بخش ضبط حداکثر ۴ مگابایت. می‌توانید چند بخش صوتی ضبط و تبدیل کنید.</p>
            </div>
          )}

          {sources.length > 0 && (
            <div className="mt-5 grid gap-2">
              <div className="text-xs font-bold text-muted">منابع افزوده‌شده ({fa(sources.length)}):</div>
              <div className="flex flex-wrap gap-2">
                {sources.map((s, i) => (
                  <div key={s.id} className="badge badge-info flex items-center gap-1.5 !py-1.5">
                    <span>{s.name}</span>
                    {!readOnly && (
                      <button type="button" onClick={() => setSrc(sources.filter((x) => x.id !== s.id))} className="text-danger" aria-label={`حذف ${s.name}`}>×</button>
                    )}
                    {i > 0 && !readOnly && (
                      <button type="button" onClick={() => { const a = [...sources]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; setSrc(a); }} aria-label="جابه جایی">⇄</button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="mt-5 flex justify-between">
            <span className="badge">{fa(sources.length)} منبع افزوده شده</span>
            <button className="btn btn-primary" onClick={() => setStep(1)} disabled={!sources.length}>مرحله بعد</button>
          </div>
        </section>
      )}

      {step === 1 && (
        <section className="grid gap-3">
          <div className="badge badge-info w-fit">متن هر منبع را بازبینی و ویرایش کنید. بخش‌های <b>[؟ …]</b> نامطمئن‌اند و حدس زده نمی‌شوند.</div>
          {sources.length === 0 && <div className="glass-2 p-6 text-center text-sm text-muted">منبعی وجود ندارد؛ به مرحله اول بروید.</div>}
          {sources.map((s, i) => (
            <div key={s.id} className="glass-solid p-4">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                {s.type === "image" ? <ImageIcon size={17} /> : s.type === "audio" ? <Mic size={17} /> : <FileText size={17} />}
                <span className="font-bold">{s.name}</span>
                {(s.uncertain || s.text.includes("[؟")) && <span className="badge badge-warn">دارای بخش نامطمئن — نیازمند تأیید</span>}
                {s.type === "image" && !s.text && <span className="badge badge-danger">متن استخراج نشد؛ دستی وارد کنید</span>}
                <span className="flex-1" />
                <button className="btn btn-ghost btn-icon btn-sm" disabled={i === 0} onClick={() => { const a = [...sources]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; setSrc(a); }} aria-label="بالا"><ArrowUp size={15} /></button>
                <button className="btn btn-ghost btn-icon btn-sm" disabled={i === sources.length - 1} onClick={() => { const a = [...sources]; [a[i + 1], a[i]] = [a[i], a[i + 1]]; setSrc(a); }} aria-label="پایین"><ArrowDown size={15} /></button>
                <button className="btn btn-ghost btn-icon btn-sm text-danger" onClick={() => setSrc(sources.filter((x) => x.id !== s.id))} aria-label="حذف منبع"><Trash2 size={15} /></button>
              </div>
              <div className={s.type === "image" && previews[s.id] ? "grid gap-3 md:grid-cols-[180px_1fr]" : ""}>
                {s.type === "image" && previews[s.id] && (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={previews[s.id]} alt={s.name} className="max-h-48 w-full rounded-xl object-contain" />
                )}
                <textarea className="input" rows={6} value={s.text} readOnly={readOnly} onChange={(e) => setSrc(sources.map((x) => (x.id === s.id ? { ...x, text: e.target.value, uncertain: e.target.value.includes("[؟") } : x)))} aria-label={`متن ${s.name}`} />
              </div>
              <div className="mt-2">
                <button className="btn btn-sm" onClick={() => setSrc(sources.map((x) => (x.id === s.id ? { ...x, text: normalizeFa(x.text) } : x)))} disabled={readOnly}>
                  <Eraser size={15} />اصلاح نیم‌فاصله و نویسه‌ها
                </button>
              </div>
            </div>
          ))}
          <div className="flex justify-between">
            <button className="btn" onClick={() => setStep(0)}>قبلی</button>
            <button className="btn btn-primary" onClick={() => setStep(2)}>مرحله بعد</button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="glass-solid grid gap-5 p-5">
          <div>
            <label className="label" htmlFor="nbt">عنوان نکته‌نامه</label>
            <input id="nbt" className="input" value={title} onChange={(e) => { setTitle(e.target.value); mark(); }} readOnly={readOnly} />
          </div>

          <div>
            <span className="label">انتخاب درس و استاد</span>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {subjects.map((s) => {
                const selected = subjectId === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={readOnly}
                    onClick={() => { setSubjectId(s.id); mark(); }}
                    className={`glass card-hover flex flex-col overflow-hidden p-3 text-start transition ${selected ? "ring-2 ring-[var(--brand)] bg-[var(--brand-soft)]" : ""}`}
                  >
                    {s.imageUrl && (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={s.imageUrl} alt={s.name} className="mb-2 h-20 w-full rounded-xl object-cover" />
                    )}
                    <div className="font-extrabold">{s.name}</div>
                    <div className="text-xs text-muted">{s.teacher || "استاد ثبت نشده"}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="label">سبک نکته‌نامه</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {STYLES.map(([k, l]) => (
                <button key={k} type="button" className="choice" aria-pressed={style === k} disabled={readOnly} onClick={() => { setStyle(k); mark(); }}>
                  <span className="mark"><Check size={14} /></span>
                  {l}
                </button>
              ))}
            </div>
          </div>

          {busy === "ai-build" && (
            <div className="glass-2 flex flex-col items-center gap-3 rounded-2xl border border-[var(--brand)]/30 p-8 text-center">
              <div className="grid h-14 w-14 place-items-center rounded-2xl bg-[var(--brand-soft)] text-brand">
                <Sparkles size={28} className="animate-pulse" />
              </div>
              <div className="text-base font-extrabold text-brand">{AI_STAGES[aiStage]}</div>
              <div className="h-2 w-64 overflow-hidden rounded-full bg-[var(--glass-bg-2)]">
                <div className="h-full bg-[var(--brand)] transition-all duration-500" style={{ width: `${((aiStage + 1) / AI_STAGES.length) * 100}%` }} />
              </div>
              <p className="m-0 text-xs text-muted">هوش مصنوعی بدون حذف نکات مهم یا افزودن مطالب بی‌منبع در حال مرتب‌سازی است.</p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button className="btn" onClick={() => setStep(1)}>قبلی</button>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primary" onClick={() => ai("build", true)} disabled={!!busy || !sources.length || readOnly}>
                {busy === "ai-build" ? <Loader2 size={17} className="spin" /> : <Sparkles size={17} />}
                ساخت نکته‌نامه با هوش مصنوعی
              </button>
              <button
                className="btn"
                disabled={readOnly || !sources.length}
                onClick={() => {
                  if (!content.trim() || confirm("متن فعلی جایگزین شود؟")) {
                    edit(sources.map((s) => s.text).join("\n\n"));
                    setStep(3);
                  }
                }}
              >
                انتقال مستقیم متن‌ها به ویرایشگر
              </button>
            </div>
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="grid gap-3">
          {subject && (
            <div className="glass flex flex-wrap items-center gap-3 p-3">
              {subject.imageUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={subject.imageUrl} alt={subject.name} className="h-10 w-10 rounded-xl object-cover" />
              )}
              <div className="text-sm">
                <span className="font-extrabold">{subject.name}</span>
                {subject.teacher && <span className="text-muted"> · {subject.teacher}</span>}
              </div>
              <span className="flex-1" />
              <button type="button" className="btn btn-sm" onClick={() => setShowOriginal((v) => !v)}>
                <Eye size={15} />
                {showOriginal ? "بستن متن اولیه" : "مشاهده متن اولیه منابع"}
              </button>
            </div>
          )}

          {showOriginal && (
            <div className="glass-2 max-h-60 overflow-y-auto p-3.5 text-xs leading-7 sm:p-4">
              <div className="mb-2 font-extrabold">متن اولیه منابع:</div>
              <pre className="m-0 whitespace-pre-wrap font-[inherit]">{sources.map((s) => `【${s.name}】\n${s.text}`).join("\n\n") || "منبعی ثبت نشده"}</pre>
            </div>
          )}

          <div className="glass flex flex-wrap items-center gap-1 p-2">
            <ToolBtn disabled={readOnly} onClick={() => linePrefix("# ")} label="تیتر ۱"><Heading1 size={17} /></ToolBtn>
            <ToolBtn disabled={readOnly} onClick={() => linePrefix("## ")} label="تیتر ۲"><Heading2 size={17} /></ToolBtn>
            <ToolBtn disabled={readOnly} onClick={() => linePrefix("### ")} label="تیتر ۳"><Heading3 size={17} /></ToolBtn>
            <ToolBtn disabled={readOnly} onClick={() => wrap("**")} label="پررنگ"><Bold size={17} /></ToolBtn>
            <ToolBtn disabled={readOnly} onClick={() => wrap("*")} label="مورب"><Italic size={17} /></ToolBtn>
            <ToolBtn disabled={readOnly} onClick={() => linePrefix("- ")} label="فهرست"><List size={17} /></ToolBtn>
            <ToolBtn disabled={readOnly} onClick={() => linePrefix("1. ")} label="فهرست شماره‌دار"><ListOrdered size={17} /></ToolBtn>
            <ToolBtn disabled={readOnly} onClick={() => linePrefix("> ")} label="نقل‌قول"><Quote size={17} /></ToolBtn>
            <ToolBtn disabled={readOnly} onClick={() => insertAt("\n\n| ستون ۱ | ستون ۲ |\n| --- | --- |\n| داده | داده |\n\n")} label="جدول"><Table2 size={17} /></ToolBtn>
            <span className="mx-1 h-6 w-px bg-[var(--glass-border)]" />
            <ToolBtn disabled={readOnly} onClick={undo} label="بازگرداندن (Undo)"><Undo2 size={17} /></ToolBtn>
            <ToolBtn disabled={readOnly} onClick={redo} label="ازنو (Redo)"><Redo2 size={17} /></ToolBtn>
            <ToolBtn disabled={readOnly} onClick={() => edit(normalizeFa(content))} label="اصلاح نیم‌فاصله و نویسه‌ها"><Eraser size={17} /></ToolBtn>
            <span className="flex-1" />
            <button type="button" className="btn btn-sm md:hidden" onClick={() => setShowPrev(!showPrev)}>{showPrev ? "ویرایش" : "پیش‌نمایش"}</button>
          </div>

          <div className="glass-2 grid gap-2 p-2.5 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles size={16} className="text-brand" />
              <span className="font-bold">دستیار هوشمند ویرایش</span>
              <span className="hint hidden sm:inline">(بخشی از متن را انتخاب کنید تا فقط همان بخش تغییر کند)</span>
            </div>
            <div className="chip-row">
              {[
                ["simplify", "ساده‌تر کن"],
                ["fix", "اصلاح غلط‌ها"],
                ["organize", "مرتب کن"],
                ["bullets", "تبدیل به نکات"],
                ["title", "ساخت تیتر"],
                ["summarize", "خلاصه کن"],
                ["improve", "بهتر کردن جمله"],
                ["ambiguity", "بررسی ابهام"],
              ].map(([m, l]) => (
                <button type="button" key={m} className="chip btn-sm" disabled={!!busy || readOnly} onClick={() => ai(m)}>
                  {busy === `ai-${m}` && <Loader2 size={14} className="me-1 spin" />}
                  {l}
                </button>
              ))}
            </div>
          </div>

          {aiNote && <div className="glass-solid whitespace-pre-line p-3 text-sm">{aiNote}</div>}

          <div className="grid gap-3 md:grid-cols-2">
            <textarea
              ref={taRef}
              dir="rtl"
              className={`input min-h-[340px] font-[inherit] sm:min-h-[420px] ${showPrev ? "hidden md:block" : ""}`}
              value={content}
              readOnly={readOnly}
              onChange={(e) => edit(e.target.value, false)}
              onBlur={() => pushHist(content)}
              placeholder="متن نکته‌نامه (Markdown ساده)…"
              aria-label="ویرایشگر متن"
            />
            <div className={`glass-solid min-h-[340px] overflow-y-auto p-3.5 sm:min-h-[420px] sm:p-5 ${showPrev ? "" : "hidden md:block"}`}>
              <MarkdownView text={content} />
            </div>
          </div>

          <div className="flex justify-between">
            <button type="button" className="btn" onClick={() => setStep(2)}>قبلی</button>
            <button type="button" className="btn btn-primary" onClick={() => setStep(4)}>مرحله بعد</button>
          </div>
        </section>
      )}

      {step === 4 && (
        <section className="grid gap-4 sm:gap-5">
          {/* Word & PDF Export */}
          <div className="glass-solid grid gap-4 p-3.5 sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold">وضعیت:</span>
              <span className={status === "published" ? "badge badge-ok" : status === "pending" ? "badge badge-warn" : status === "failed" ? "badge badge-danger" : "badge"}>{STATUS_FA[status]}</span>
              {nb.statusNote && <span className="text-sm text-muted">{nb.statusNote}</span>}
            </div>

            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primary" onClick={makeDocx} disabled={busy === "docx" || !content.trim()}>
                {busy === "docx" ? <Loader2 size={17} className="spin" /> : <FileDown size={17} />}
                ساخت فایل Word (DOCX)
              </button>
              {(docxUrl || nb.hasDocx) && (
                <a className="btn" href={docxUrl ?? `/api/notebooks/${nb.id}/download`} download>
                  <FileDown size={17} />
                  دانلود Word
                </a>
              )}
              <Link prefetch={false} className="btn" href={`/notebook/${nb.id}/print`}>
                <Printer size={17} />
                خروجی PDF (چاپی)
              </Link>
              <button className="btn" onClick={save} disabled={readOnly}>ذخیره در حساب من</button>
            </div>
          </div>

          {/* Publish in Site */}
          <div className="glass-solid grid gap-4 p-5">
            <h3 className="m-0 text-base font-extrabold">انتشار در سایت نمره‌ساز</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="label" htmlFor="pub-title">عنوان انتشار</label>
                <input id="pub-title" className="input" value={title} onChange={(e) => { setTitle(e.target.value); mark(); }} readOnly={readOnly} />
              </div>
              <div>
                <label className="label" htmlFor="pub-sub">درس</label>
                <select id="pub-sub" className="input" value={subjectId ?? ""} disabled={readOnly} onChange={(e) => { setSubjectId(e.target.value ? Number(e.target.value) : null); mark(); }}>
                  <option value="">— انتخاب درس —</option>
                  {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="label" htmlFor="pub-desc">توضیحات (اختیاری)</label>
                <textarea id="pub-desc" className="input" rows={2} value={description} onChange={(e) => { setDescription(e.target.value); mark(); }} readOnly={readOnly} placeholder="توضیح کوتاه برای دانش‌آموزان..." />
              </div>
              <div className="flex flex-wrap items-end gap-2 sm:col-span-2">
                <div className="flex-1">
                  <label className="label" htmlFor="pub-cover">تصویر جلد (اختیاری)</label>
                  <input id="pub-cover" className="input ltr" value={coverImageUrl} onChange={(e) => { setCoverImageUrl(e.target.value); mark(); }} readOnly={readOnly} placeholder="https://..." />
                </div>
                {!readOnly && (
                  <label className="btn cursor-pointer">
                    {busy === "cover" ? <Loader2 size={15} className="spin" /> : <Upload size={15} />}
                    آپلود جلد
                    <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadCover(f); }} />
                  </label>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {(status === "draft" || status === "failed") && (
                <>
                  <button className="btn btn-primary" onClick={() => action("request")} disabled={!!busy || !content.trim()}>
                    {busy === "request" ? <Loader2 size={17} className="spin" /> : <Send size={17} />}
                    ارسال برای تأیید مدیر
                  </button>
                  {canPublishDirect && (
                    <button className="btn" onClick={() => action("publish_direct")} disabled={!!busy || !content.trim()}>
                      <Sparkles size={16} />
                      انتشار مستقیم در سایت
                    </button>
                  )}
                </>
              )}
              {status === "pending" && (
                <button className="btn" onClick={() => action("withdraw")} disabled={!!busy}>بازپس‌گیری درخواست</button>
              )}
            </div>
          </div>

          {/* Publish to Bale Channel */}
          <div className="glass-solid grid gap-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="m-0 text-base font-extrabold">انتشار در کانال بله</h3>
              <span className={baleReady ? "badge badge-ok" : "badge badge-warn"}>
                {baleReady ? "ربات بله متصل است" : "اتصال مستقیم تنظیم نشده"}
              </span>
            </div>

            <div className="glass-2 whitespace-pre-line p-3 text-xs leading-6">
              <div className="mb-1 font-bold text-muted">پیش‌نمایش متن ارسال:</div>
              {readyBalePreview}
            </div>

            {baleReady && canPublishDirect ? (
              <div className="grid gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label" htmlFor="bale-chat">شناسه کانال مقصد (اختیاری — پیش‌فرض کانال اصلی)</label>
                    <input id="bale-chat" className="input ltr" value={baleChatId} onChange={(e) => setBaleChatId(e.target.value)} placeholder="@channel یا chat_id" />
                  </div>
                  <label className="flex items-center gap-2 self-end pb-2 text-sm font-bold">
                    <input type="checkbox" checked={baleAttachDocx} onChange={(e) => setBaleAttachDocx(e.target.checked)} />
                    ارسال فایل Word همراه متن
                  </label>
                </div>
                <div>
                  <label className="label" htmlFor="bale-txt">متن سفارشی همراه ارسال (اختیاری)</label>
                  <textarea id="bale-txt" className="input" rows={3} value={baleText} onChange={(e) => setBaleText(e.target.value)} placeholder="در صورت خالی ماندن، عنوان و خلاصه خودکار ارسال می‌شود..." />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" className="btn btn-primary" onClick={sendBale} disabled={!!busy || !content.trim()}>
                    {busy === "bale" ? <Loader2 size={16} className="spin" /> : <Send size={16} />}
                    ارسال به کانال بله
                  </button>
                  {baleStatus && (
                    <span className={baleStatus.ok ? "badge badge-ok" : "badge badge-danger"}>{baleStatus.msg}</span>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid gap-2 text-sm text-muted">
                <p className="m-0">
                  {baleReady
                    ? "برای ارسال مستقیم به کانال بله باید مجوز انتشار داشته باشید؛ پس از تأیید مدیر، به کانال ارسال می‌شود. همچنین می‌توانید متن آماده و فایل Word را دریافت کنید:"
                    : "اتصال مستقیم ربات بله در پنل مالک تنظیم نشده است. می‌توانید متن آماده و فایل Word را دریافت و در کانال منتشر کنید:"}
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(readyBalePreview);
                      toast("ok", "متن آماده انتشار کپی شد.");
                    }}
                  >
                    <Copy size={15} />
                    کپی متن آماده انتشار
                  </button>
                  <a href={baleChannelUrl} target="_blank" rel="noopener noreferrer" className="btn btn-sm">
                    باز کردن کانال بله
                  </a>
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button className="btn" onClick={() => setStep(3)}>بازگشت به ویرایش</button>
            <button className="btn btn-danger" onClick={remove}><Trash2 size={16} />حذف نکته‌نامه</button>
          </div>
        </section>
      )}
    </div>
  );
}
