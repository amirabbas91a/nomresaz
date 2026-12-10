"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCloseRef.current();
    };
    document.addEventListener("keydown", onKey);

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const active = document.activeElement;
    if (!ref.current?.contains(active)) {
      ref.current?.focus({ preventScroll: true });
    }

    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  if (!open) return null;
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onCloseRef.current()}>
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`glass-float mobile-sheet sm:pop-in flex max-h-[92dvh] w-full flex-col rounded-b-none rounded-t-[24px] outline-none sm:my-auto sm:max-h-[90vh] sm:rounded-[20px] ${wide ? "sm:max-w-3xl" : "sm:max-w-lg"}`}
      >
        <div className="mx-auto mt-2.5 h-1.5 w-10 rounded-full bg-[var(--glass-border)] sm:hidden" aria-hidden />
        <div className="flex items-center justify-between gap-3 border-b border-[var(--glass-border)] px-4 py-3.5 sm:px-5 sm:py-4">
          <h2 className="m-0 text-base font-extrabold sm:text-lg">{title}</h2>
          <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => onCloseRef.current()} aria-label="بستن">
            <X size={18} />
          </button>
        </div>
        <div className="safe-b overflow-y-auto p-4 sm:p-5">{children}</div>
      </div>
    </div>
  );
}
