"use client";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";

type T = { id: number; kind: "ok" | "error" | "info"; text: string };
const Ctx = createContext<(kind: T["kind"], text: string) => void>(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<T[]>([]);
  const push = useCallback((kind: T["kind"], text: string) => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s, { id, kind, text }]);
    setTimeout(() => setItems((s) => s.filter((i) => i.id !== id)), 4500);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div
        className="pointer-events-none fixed inset-x-3 bottom-[86px] z-[90] flex flex-col gap-2 sm:inset-x-auto sm:start-4 sm:max-w-[380px] md:bottom-6"
        role="status"
        aria-live="polite"
      >
        {items.map((t) => (
          <div key={t.id} className="glass-float pop-in pointer-events-auto flex items-center gap-3 px-4 py-3 text-sm font-semibold">
            {t.kind === "ok" ? (
              <CheckCircle2 size={18} className="flex-none text-ok" />
            ) : t.kind === "error" ? (
              <AlertCircle size={18} className="flex-none text-danger" />
            ) : (
              <Info size={18} className="flex-none text-brand" />
            )}
            <span className="min-w-0 flex-1">{t.text}</span>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
