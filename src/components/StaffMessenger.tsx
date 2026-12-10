"use client";
import { useCallback, useEffect, useState } from "react";
import { Pin, Plus, Search, Send, Trash2, Users } from "lucide-react";
import { formatJalali } from "@/lib/jalali";
import { useToast } from "./Toast";

type Thread = { id: string; type: string; title: string; updatedAt: string };
type StaffUser = { id: string; name: string; roleKey: string };
type Msg = { id: number; senderId: string | null; senderName: string; body: string; pinned: boolean; createdAt: string };

export function StaffMessenger({ initialThreads, staffUsers, currentUserId, isOwner }: { initialThreads: Thread[]; staffUsers: StaffUser[]; currentUserId: string; isOwner: boolean }) {
  const toast = useToast();
  const [threads, setThreads] = useState(initialThreads);
  const [activeId, setActiveId] = useState<string | null>(initialThreads[0]?.id ?? null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newType, setNewType] = useState<"direct" | "group" | "broadcast">("group");
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [showNew, setShowNew] = useState(false);

  const loadMessages = useCallback(async (tid: string, q = "") => {
    const r = await fetch(`/api/admin/messages?threadId=${tid}${q ? `&q=${encodeURIComponent(q)}` : ""}`);
    if (r.ok) {
      const j = await r.json();
      setMessages(j.messages ?? []);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (activeId) loadMessages(activeId, searchQ);
  }, [activeId, searchQ, loadMessages]);

  async function createThread() {
    if (!newTitle.trim()) return toast("error", "عنوان گفت‌وگو را وارد کنید.");
    const r = await fetch("/api/admin/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create_thread", type: newType, title: newTitle, memberIds: selectedMembers }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return toast("error", j.error ?? "خطا");
    setThreads((t) => [j.thread, ...t]);
    setActiveId(j.thread.id);
    setNewTitle("");
    setShowNew(false);
    toast("ok", "گفت‌وگو ایجاد شد.");
  }

  async function send() {
    if (!activeId || !text.trim()) return;
    const r = await fetch("/api/admin/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "send", threadId: activeId, body: text }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return toast("error", j.error ?? "ارسال ناموفق بود");
    setMessages((m) => [...m, j.message]);
    setText("");
  }

  async function msgAction(action: "pin" | "delete", messageId: number) {
    const r = await fetch("/api/admin/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, messageId }),
    });
    if (r.ok && activeId) loadMessages(activeId, searchQ);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      {/* Thread List */}
      <aside className="glass-solid grid content-start gap-3 p-4">
        <div className="flex items-center justify-between">
          <span className="font-extrabold">گفت‌وگوها</span>
          <button type="button" className="btn btn-sm btn-primary" onClick={() => setShowNew((s) => !s)}><Plus size={15} />جدید</button>
        </div>

        {showNew && (
          <div className="glass-2 grid gap-2 p-3">
            <input className="input" placeholder="عنوان گفت‌وگو یا کانال" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} />
            <select className="input" value={newType} onChange={(e) => setNewType(e.target.value as "direct" | "group" | "broadcast")}>
              <option value="direct">خصوصی</option>
              <option value="group">گروه کاری</option>
              {isOwner && <option value="broadcast">کانال اطلاعیه یک‌طرفه</option>}
            </select>
            <div className="max-h-32 overflow-y-auto text-xs">
              {staffUsers.filter((u) => u.id !== currentUserId).map((u) => (
                <label key={u.id} className="flex items-center gap-2 py-1">
                  <input
                    type="checkbox"
                    checked={selectedMembers.includes(u.id)}
                    onChange={(e) => setSelectedMembers((prev) => e.target.checked ? [...prev, u.id] : prev.filter((x) => x !== u.id))}
                  />
                  <span>{u.name}</span>
                </label>
              ))}
            </div>
            <button type="button" className="btn btn-sm btn-primary" onClick={createThread}>ایجاد</button>
          </div>
        )}

        <div className="grid gap-1.5">
          {threads.length === 0 && <div className="text-xs text-muted">گفت‌وگویی وجود ندارد.</div>}
          {threads.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveId(t.id)}
              className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-start text-sm font-bold transition ${
                activeId === t.id ? "bg-[var(--brand)] text-white" : "hover:bg-[var(--glass-bg-2)]"
              }`}
            >
              <span className="truncate">{t.title}</span>
              <span className="text-[10px] opacity-80">{t.type === "broadcast" ? "کانال" : t.type === "group" ? "گروه" : "خصوصی"}</span>
            </button>
          ))}
        </div>
      </aside>

      {/* Active Chat Panel */}
      <section className="glass-solid flex min-h-[480px] flex-col p-4">
        {!activeId ? (
          <div className="m-auto text-sm text-muted">یک گفت‌وگو را انتخاب کنید یا گفت‌وگوی جدید بسازید.</div>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-[var(--glass-border)] pb-3">
              <Users size={17} className="text-brand" />
              <span className="font-extrabold">{threads.find((t) => t.id === activeId)?.title}</span>
              <span className="flex-1" />
              <div className="relative">
                <Search size={14} className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-faint" />
                <input className="input !min-h-[34px] !w-44 !ps-8 text-xs" placeholder="جست‌وجو در پیام‌ها…" value={searchQ} onChange={(e) => setSearchQ(e.target.value)} />
              </div>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto py-2">
              {messages.map((m) => {
                const mine = m.senderId === currentUserId;
                return (
                  <div key={m.id} className={`flex flex-col ${mine ? "items-start" : "items-end"}`}>
                    <div className={`max-w-[85%] rounded-2xl p-3 text-sm ${mine ? "bg-[var(--brand-soft)]" : "glass-2"}`}>
                      <div className="mb-1 flex items-center gap-2 text-xs font-bold text-muted">
                        <span>{m.senderName}</span>
                        {m.pinned && <Pin size={12} className="text-warn" />}
                        <span className="text-[10px] text-faint">{formatJalali(m.createdAt, true)}</span>
                      </div>
                      <div className="whitespace-pre-line">{m.body}</div>
                      {(mine || isOwner) && (
                        <div className="mt-1 flex gap-2 text-[11px] opacity-70">
                          <button type="button" onClick={() => msgAction("pin", m.id)}>سنجاق</button>
                          <button type="button" className="text-danger" onClick={() => msgAction("delete", m.id)}><Trash2 size={11} /></button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-3 flex gap-2 border-t border-[var(--glass-border)] pt-3">
              <input
                className="input flex-1"
                placeholder="پیام خود را بنویسید…"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              />
              <button type="button" className="btn btn-primary" onClick={send}><Send size={16} />ارسال</button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
