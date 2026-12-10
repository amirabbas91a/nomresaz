"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bot } from "lucide-react";

export function FloatingAssistant() {
  const path = usePathname();
  if (path.startsWith("/admin/assistant")) return null;
  return (
    <Link
      href="/admin/assistant"
      aria-label="باز کردن دستیار ChatGPT - نمره‌ساز"
      title="ChatGPT - نمره‌ساز"
      className="glass-float card-hover !fixed bottom-[86px] end-3.5 z-40 grid h-12 w-12 place-items-center rounded-full text-brand md:bottom-6 md:end-6 md:h-14 md:w-14"
    >
      <Bot size={24} />
    </Link>
  );
}
