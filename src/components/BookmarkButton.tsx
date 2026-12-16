"use client";
import { useState } from "react";
import { Bookmark } from "lucide-react";
import { useToast } from "./Toast";

export function BookmarkButton({ resourceId, initial }: { resourceId: number; initial: boolean }) {
  const toast = useToast();
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (busy) return;
    setBusy(true);
    const next = !on;
    setOn(next);
    try {
      const r = await fetch(`/api/library/${resourceId}/bookmark`, { method: "POST" });
      if (!r.ok) throw new Error();
      const j = (await r.json().catch(() => ({ bookmarked: next }))) as { bookmarked: boolean };
      setOn(j.bookmarked);
      toast("ok", j.bookmarked ? "به علاقه‌مندی‌های کتابخانه اضافه شد." : "از علاقه‌مندی‌ها حذف شد.");
    } catch {
      setOn(!next);
      toast("error", "خطا در ذخیره علاقه‌مندی.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={on}
      aria-label={on ? "حذف از علاقه‌مندی‌ها" : "افزودن به علاقه‌مندی‌ها"}
      className="btn btn-ghost btn-icon btn-sm"
    >
      <Bookmark size={16} className={on ? "fill-current text-brand2" : "text-faint"} />
    </button>
  );
}
