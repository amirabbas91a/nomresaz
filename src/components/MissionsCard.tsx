"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, Flame, Gift, Loader2 } from "lucide-react";
import type { MissionItem } from "@/lib/points";
import { fa } from "@/lib/jalali";
import { useToast } from "./Toast";

export function MissionsCard({ initial, compact = false }: { initial: MissionItem[]; compact?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [items, setItems] = useState(initial);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  async function claim(key: string) {
    setBusyKey(key);
    try {
      const r = await fetch("/api/missions/claim", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key }),
      });
      const j = (await r.json().catch(() => ({}))) as { error?: string; xp?: number };
      if (!r.ok) {
        toast("error", j.error ?? "دریافت امتیاز ناموفق بود.");
        return;
      }
      setItems((prev) => prev.map((m) => (m.key === key ? { ...m, claimed: true } : m)));
      toast("ok", `${fa(j.xp ?? 0)} امتیاز به حساب تو اضافه شد!`);
      router.refresh();
    } catch {
      toast("error", "خطا در ارتباط با سرور.");
    } finally {
      setBusyKey(null);
    }
  }

  const shown = compact ? items.slice(0, 4) : items;

  return (
    <div className="glass grid gap-2.5 p-4">
      {shown.map((m) => {
        const done = m.progress >= m.target;
        const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
        return (
          <div key={m.key} className="glass-2 grid gap-2 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className={`badge !py-0 !text-[10.5px] ${m.scope === "daily" ? "badge-info" : "badge-violet"}`}>
                    {m.scope === "daily" ? "روزانه" : "هفتگی"}
                  </span>
                  <span className="text-[11px] font-bold text-warn">+{fa(m.xp)} امتیاز</span>
                </div>
                <Link href={m.href} className="mt-1 block text-xs font-bold leading-6 hover:text-brand2 sm:text-sm">
                  {m.title}
                </Link>
              </div>
              {m.claimed ? (
                <span className="badge badge-ok flex-none !text-[11px]">
                  <CheckCircle2 size={13} />
                  دریافت شد
                </span>
              ) : done ? (
                <button
                  type="button"
                  disabled={busyKey === m.key}
                  onClick={() => claim(m.key)}
                  className="btn btn-primary btn-sm flex-none !min-h-[30px] !px-2.5 !text-xs"
                >
                  {busyKey === m.key ? <Loader2 size={13} className="spin" /> : <Gift size={13} />}
                  دریافت
                </button>
              ) : (
                <span className="flex-none text-[11px] font-bold text-muted">
                  {fa(m.progress)} / {fa(m.target)}
                </span>
              )}
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-[var(--glass-bg)]">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.max(done ? 100 : 2, pct)}%`,
                  background: m.claimed || done ? "var(--ok)" : "linear-gradient(90deg, var(--brand), var(--teal))",
                }}
              />
            </div>
          </div>
        );
      })}
      {compact && (
        <Link href="/leaderboard" className="inline-flex items-center justify-center gap-1.5 pt-1 text-xs font-bold text-brand2">
          <Flame size={13} />
          مشاهده همه مأموریت‌ها و نشان‌ها
        </Link>
      )}
    </div>
  );
}
