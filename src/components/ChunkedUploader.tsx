"use client";
import { useRef, useState } from "react";
import { Loader2, Pause, Play, RotateCcw, Upload, X } from "lucide-react";
import { fa } from "@/lib/jalali";
import { useToast } from "./Toast";

type Props = {
  accept: string;
  label: string;
  isPublic?: boolean;
  onUploaded: (res: { fileId: string; url: string; name: string; size: number }) => void;
};

function fmtBytes(b: number) {
  if (b < 1024) return `${fa(b)} B`;
  if (b < 1024 * 1024) return `${fa(Math.round(b / 1024))} KB`;
  return `${(b / (1024 * 1024)).toFixed(1)} MB`;
}

export function ChunkedUploader({ accept, label, isPublic = false, onUploaded }: Props) {
  const toast = useToast();
  const [state, setState] = useState<"idle" | "uploading" | "paused" | "completing" | "done" | "error">("idle");
  const [file, setFile] = useState<File | null>(null);
  const [uploadId, setUploadId] = useState<string | null>(null);
  const [pct, setPct] = useState(0);
  const [sentBytes, setSentBytes] = useState(0);
  const [speedBps, setSpeedBps] = useState(0);
  const [errMsg, setErrMsg] = useState("");
  const pausedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  async function runUpload(targetFile: File, existingUploadId?: string) {
    setErrMsg("");
    pausedRef.current = false;
    setState("uploading");

    try {
      let uid = existingUploadId;
      let chunkSize = 1024 * 1024;
      let totalChunks = Math.ceil(targetFile.size / chunkSize);
      let doneSet = new Set<number>();

      if (!uid) {
        const initRes = await fetch("/api/uploads/init", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: targetFile.name, mime: targetFile.type || "application/octet-stream", totalSize: targetFile.size, isPublic }),
        });
        const initJson = await initRes.json().catch(() => ({}));
        if (!initRes.ok) throw new Error(initJson.error ?? "خطا در شروع بارگذاری");
        uid = initJson.uploadId;
        chunkSize = initJson.chunkSize;
        totalChunks = initJson.totalChunks;
        setUploadId(uid ?? null);
      } else {
        const stRes = await fetch(`/api/uploads/${uid}/status`);
        const stJson = await stRes.json().catch(() => ({}));
        if (stRes.ok && Array.isArray(stJson.uploadedChunks)) {
          doneSet = new Set(stJson.uploadedChunks);
          totalChunks = stJson.totalChunks;
        }
      }

      const startAt = Date.now();
      let sessionBytes = 0;

      for (let i = 0; i < totalChunks; i++) {
        if (pausedRef.current) {
          setState("paused");
          return;
        }
        if (doneSet.has(i)) continue;

        const slice = targetFile.slice(i * chunkSize, Math.min((i + 1) * chunkSize, targetFile.size));
        const ac = new AbortController();
        abortRef.current = ac;

        const r = await fetch(`/api/uploads/${uid}/chunk?index=${i}`, {
          method: "PUT",
          body: slice,
          signal: ac.signal,
        });
        if (!r.ok) {
          const j = await r.json().catch(() => ({}));
          throw new Error(j.error ?? `خطا در ارسال قطعه ${i + 1}`);
        }

        doneSet.add(i);
        sessionBytes += slice.size;
        const elapsed = Math.max(0.2, (Date.now() - startAt) / 1000);
        setSpeedBps(sessionBytes / elapsed);
        const totalDoneBytes = Math.min(targetFile.size, doneSet.size * chunkSize);
        setSentBytes(totalDoneBytes);
        setPct(Math.round((doneSet.size / totalChunks) * 100));
      }

      setState("completing");
      const compRes = await fetch(`/api/uploads/${uid}/complete`, { method: "POST" });
      const compJson = await compRes.json().catch(() => ({}));
      if (!compRes.ok) throw new Error(compJson.error ?? "خطا در تکمیل بارگذاری");

      setState("done");
      setPct(100);
      toast("ok", "فایل با موفقیت بارگذاری شد.");
      onUploaded({ fileId: compJson.fileId, url: compJson.url, name: targetFile.name, size: targetFile.size });
    } catch (e) {
      if (pausedRef.current || (e instanceof DOMException && e.name === "AbortError")) {
        setState("paused");
        return;
      }
      setState("error");
      const msg = e instanceof Error ? e.message : "خطای شبکه هنگام بارگذاری";
      setErrMsg(msg);
      toast("error", msg);
    }
  }

  function pause() {
    pausedRef.current = true;
    abortRef.current?.abort();
    setState("paused");
  }

  async function cancel() {
    pausedRef.current = true;
    abortRef.current?.abort();
    if (uploadId) {
      await fetch(`/api/uploads/${uploadId}/status`, { method: "DELETE" }).catch(() => {});
    }
    setFile(null);
    setUploadId(null);
    setPct(0);
    setSentBytes(0);
    setState("idle");
  }

  const remainingBytes = file ? Math.max(0, file.size - sentBytes) : 0;
  const etaSec = speedBps > 0 ? Math.ceil(remainingBytes / speedBps) : 0;

  return (
    <div className="glass-2 grid gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <label className="btn btn-sm cursor-pointer">
          <Upload size={15} />
          {label}
          <input
            type="file"
            accept={accept}
            className="sr-only"
            disabled={state === "uploading" || state === "completing"}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              setFile(f);
              setPct(0);
              setSentBytes(0);
              runUpload(f);
            }}
          />
        </label>
        {file && <span className="truncate text-xs font-bold">{file.name} ({fmtBytes(file.size)})</span>}
      </div>

      {file && state !== "idle" && (
        <div className="grid gap-2">
          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--glass-bg)]">
            <div className="h-full bg-[var(--brand)] transition-all duration-300" style={{ width: `${pct}%` }} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
            <span>{fa(pct)}٪ · {fmtBytes(sentBytes)} از {fmtBytes(file.size)}</span>
            {state === "uploading" && speedBps > 0 && (
              <span>سرعت: {fmtBytes(speedBps)}/ثانیه · زمان باقی‌مانده: ~{fa(etaSec)} ثانیه</span>
            )}
            {state === "completing" && <span className="flex items-center gap-1 text-brand"><Loader2 size={13} className="spin" />در حال ثبت نهایی…</span>}
            {state === "done" && <span className="font-bold text-ok">تکمیل شد ✓</span>}
          </div>
          {errMsg && <div className="text-xs text-danger">{errMsg}</div>}
          <div className="flex flex-wrap gap-2">
            {state === "uploading" && (
              <button type="button" className="btn btn-sm" onClick={pause}><Pause size={14} />توقف موقت</button>
            )}
            {(state === "paused" || state === "error") && (
              <button type="button" className="btn btn-sm btn-primary" onClick={() => runUpload(file, uploadId ?? undefined)}>
                {state === "error" ? <RotateCcw size={14} /> : <Play size={14} />}
                ادامه بارگذاری
              </button>
            )}
            {state !== "done" && (
              <button type="button" className="btn btn-sm btn-danger" onClick={cancel}><X size={14} />لغو</button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
