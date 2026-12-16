"use client";
import { useEffect, useRef, useState } from "react";
import { Bot, Check, Copy, Loader2, PanelRight, Plus, Send, ShieldAlert, Trash2, X } from "lucide-react";
import { MarkdownView } from "./MarkdownView";
import { useToast } from "./Toast";

type SubjectOpt = { id: number; name: string };
type Conv = { id: string; title: string; subjectId: number | null; subjectName: string | null };
type Msg = { id: string; role: "user" | "assistant"; content: string };

const STARTERS = [
  "این مبحث را خیلی ساده و مرحله‌به‌مرحله با مثال توضیح بده",
  "۳ سؤال تمرینی چهارگزینه‌ای از این فصل بساز و پاسخش را جدا بنویس",
  "مهم‌ترین نکته‌های این درس را در ۵ خط خلاصه کن",
  "چطور برای امتحان فردای این درس برنامه‌ریزی و مرور کنم؟",
];

export function StudentTutorClient({ configured, subjects }: { configured: boolean; subjects: SubjectOpt[] }) {
  const toast = useToast();
  const [convs, setConvs] = useState<Conv[]>([]);
  const [cur, setCur] = useState<string | null>(null);
  const [subjectId, setSubjectId] = useState<string>("");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [side, setSide] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!configured) return;
    let active = true;
    fetch("/api/tutor/conversations")
      .then((r) => (r.ok ? r.json() : null))
      .then((j: { rows?: Conv[] } | null) => {
        if (active && Array.isArray(j?.rows)) setConvs(j.rows);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [configured]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);

  async function refreshList() {
    const r = await fetch("/api/tutor/conversations").catch(() => null);
    if (r?.ok) {
      const j = (await r.json().catch(() => ({}))) as { rows?: Conv[] };
      if (Array.isArray(j.rows)) setConvs(j.rows);
    }
  }

  async function openConv(id: string) {
    setCur(id);
    setSide(false);
    setErr("");
    try {
      const r = await fetch(`/api/tutor/conversations/${id}`);
      const j = (await r.json().catch(() => ({}))) as { messages?: Msg[]; conversation?: { subjectId: number | null } };
      if (r.ok) {
        setMsgs(Array.isArray(j.messages) ? j.messages : []);
        setSubjectId(j.conversation?.subjectId ? String(j.conversation.subjectId) : "");
      }
    } catch {
      setErr("خطا در بارگذاری گفت‌وگو.");
    }
  }

  async function delConv(id: string) {
    if (!confirm("این گفت‌وگو حذف شود؟")) return;
    await fetch(`/api/tutor/conversations/${id}`, { method: "DELETE" }).catch(() => {});
    if (cur === id) {
      setCur(null);
      setMsgs([]);
    }
    void refreshList();
  }

  async function send(text: string) {
    const clean = text.trim();
    if (!clean || busy) return;
    setBusy(true);
    setErr("");
    const tmpId = `tmp-${Date.now()}`;
    setMsgs((prev) => [...prev, { id: tmpId, role: "user", content: clean }]);
    setInput("");
    try {
      const r = await fetch("/api/tutor/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: cur ?? undefined,
          subjectId: subjectId ? Number(subjectId) : null,
          message: clean,
        }),
      });
      const j = (await r.json().catch(() => ({}))) as { error?: string; conversationId?: string; message?: Msg };
      if (!r.ok || !j.message) throw new Error(j.error ?? "خطا در دریافت پاسخ.");
      if (!cur && j.conversationId) setCur(j.conversationId);
      setMsgs((prev) => [...prev, j.message!]);
      void refreshList();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "خطا در ارتباط با سرور.");
    } finally {
      setBusy(false);
    }
  }

  async function copy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
      toast("ok", "متن کپی شد.");
    } catch {
      toast("error", "امکان کپی وجود ندارد.");
    }
  }

  if (!configured) {
    return (
      <div className="glass mx-auto max-w-xl p-8 text-center">
        <span className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-[var(--warn-bg)] text-warn">
          <ShieldAlert size={28} />
        </span>
        <h2 className="m-0 text-lg font-extrabold">سرویس هوش مصنوعی هنوز متصل نشده است</h2>
        <p className="mb-0 mt-2 text-sm leading-7 text-muted">
          زیرساخت دستیار درسی آماده است، اما مدیر سایت هنوز کلید API هوش مصنوعی را روی سرور تنظیم نکرده است. به‌محض فعال‌سازی توسط مدیریت، می‌توانی سؤالات درسی‌ات را اینجا بپرسی.
        </p>
      </div>
    );
  }

  const sidebarList = (
    <div className="flex h-full flex-col gap-2.5 p-3">
      <button
        type="button"
        className="btn btn-primary btn-sm"
        onClick={() => {
          setCur(null);
          setMsgs([]);
          setErr("");
          setSide(false);
        }}
      >
        <Plus size={16} />
        پرسش جدید
      </button>
      <ul className="m-0 flex-1 list-none overflow-y-auto p-0">
        {convs.map((c) => (
          <li key={c.id} className={`mb-1 flex items-center gap-1 rounded-xl px-2 py-1 ${cur === c.id ? "bg-[var(--brand-soft)]" : "hover:bg-[var(--glass-bg-2)]"}`}>
            <button type="button" onClick={() => openConv(c.id)} className="min-w-0 flex-1 py-1 text-start">
              <div className="truncate text-xs font-bold sm:text-sm">{c.title}</div>
              {c.subjectName && <div className="truncate text-[10.5px] text-faint">{c.subjectName}</div>}
            </button>
            <button type="button" onClick={() => delConv(c.id)} className="btn btn-ghost btn-icon btn-sm text-danger" aria-label="حذف گفت‌وگو">
              <Trash2 size={14} />
            </button>
          </li>
        ))}
        {convs.length === 0 && <li className="p-4 text-center text-xs text-faint">هنوز گفت‌وگویی نداری.</li>}
      </ul>
    </div>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
      <aside className="glass hidden h-[70dvh] overflow-hidden lg:block">{sidebarList}</aside>

      {side && (
        <div className="drawer-backdrop lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setSide(false)}>
          <div className="glass-float drawer drawer-enter flex h-full flex-col">
            <div className="flex items-center justify-between border-b border-[var(--glass-border)] px-3 py-2.5">
              <span className="text-sm font-extrabold">تاریخچه پرسش‌ها</span>
              <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setSide(false)} aria-label="بستن">
                <X size={17} />
              </button>
            </div>
            {sidebarList}
          </div>
        </div>
      )}

      <section className="glass-solid flex h-[70dvh] flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--glass-border)] px-4 py-3">
          <div className="flex items-center gap-2">
            <button type="button" className="btn btn-ghost btn-icon btn-sm lg:hidden" onClick={() => setSide(true)} aria-label="تاریخچه">
              <PanelRight size={17} />
            </button>
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-[var(--violet-soft)] text-violet">
              <Bot size={18} />
            </span>
            <span className="text-sm font-extrabold">معلم هوشمند درسی</span>
          </div>
          <select
            className="input !min-h-[36px] !w-auto !text-xs"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            aria-label="انتخاب درس"
          >
            <option value="">همه درس‌ها (عمومی)</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {msgs.length === 0 ? (
            <div className="mx-auto grid max-w-xl gap-4 py-8 text-center">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-[var(--violet-soft)] text-violet">
                <Bot size={28} />
              </span>
              <div>
                <h2 className="m-0 text-lg font-extrabold">در چه درسی کمکت کنم؟</h2>
                <p className="m-0 mt-1 text-xs text-muted sm:text-sm">
                  درس را از بالا انتخاب کن تا پاسخ‌ها بر اساس درس‌نامه‌ها و نکته‌های تأییدشده همان درس دقیق‌تر باشند.
                </p>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {STARTERS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setInput(s)}
                    className="glass-2 p-3 text-start text-xs leading-6 text-muted transition hover:border-[var(--brand-2)] hover:text-ink"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="grid gap-3.5">
              {msgs.map((m) => (
                <div key={m.id} className={`flex ${m.role === "user" ? "justify-start" : "justify-end"}`}>
                  <div
                    className={`max-w-[92%] rounded-2xl p-3.5 sm:max-w-[82%] sm:p-4 ${
                      m.role === "user"
                        ? "bg-[var(--brand-soft)] border border-[var(--brand)]/25"
                        : "glass-2 border border-[var(--glass-border)]"
                    }`}
                  >
                    <MarkdownView text={m.content} />
                    {m.role === "assistant" && (
                      <div className="mt-2 flex justify-end">
                        <button type="button" onClick={() => copy(m.id, m.content)} className="btn btn-ghost btn-sm !min-h-[26px] !px-2 !text-[11px] text-faint">
                          {copiedId === m.id ? <Check size={13} className="text-ok" /> : <Copy size={13} />}
                          {copiedId === m.id ? "کپی شد" : "کپی"}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {busy && (
                <div className="flex justify-end">
                  <div className="glass-2 inline-flex items-center gap-2 rounded-2xl px-4 py-3 text-xs text-muted">
                    <Loader2 size={15} className="spin text-violet" />
                    در حال نوشتن پاسخ…
                  </div>
                </div>
              )}
            </div>
          )}
          <div ref={endRef} />
        </div>

        {err && <div className="mx-4 mb-2 rounded-xl bg-[var(--danger-bg)] px-3 py-2 text-xs font-semibold text-danger">{err}</div>}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send(input);
          }}
          className="flex items-end gap-2 border-t border-[var(--glass-border)] p-3"
        >
          <textarea
            rows={1}
            className="input !min-h-[44px] max-h-32 flex-1 resize-none text-sm"
            placeholder="سؤال درسی خودت را بنویس…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
          />
          <button type="submit" disabled={busy || !input.trim()} className="btn btn-violet btn-icon flex-none" aria-label="ارسال">
            {busy ? <Loader2 size={18} className="spin" /> : <Send size={18} />}
          </button>
        </form>
      </section>
    </div>
  );
}
