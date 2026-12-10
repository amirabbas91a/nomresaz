import type { AnnouncementBlock } from "@/db/schema";
import { ExternalLink, Info, AlertTriangle, CheckCircle2, Sparkles } from "lucide-react";

const FONT_SIZE: Record<string, string> = {
  sm: "text-sm leading-7",
  md: "text-base leading-8",
  lg: "text-lg leading-9",
  xl: "text-xl leading-10",
};

const FONT_WEIGHT: Record<string, string> = {
  normal: "font-normal",
  bold: "font-bold",
  extrabold: "font-extrabold",
};

const ALIGN: Record<string, string> = {
  start: "text-start",
  center: "text-center",
  end: "text-end",
};

const IMG_SIZE: Record<string, string> = {
  sm: "max-w-xs",
  md: "max-w-md",
  lg: "max-w-2xl",
  full: "w-full",
};

const TONE_CLS: Record<string, string> = {
  brand: "border-[var(--brand)] bg-[var(--brand-soft)]",
  info: "border-[#0284c7] bg-[#e0f2fe] dark:bg-[#0c4a6e]/40",
  ok: "border-[#16a34a] bg-[#dcfce7] dark:bg-[#14532d]/40",
  warn: "border-[#d97706] bg-[#fef3c7] dark:bg-[#78350f]/40",
  danger: "border-[#dc2626] bg-[#fee2e2] dark:bg-[#7f1d1d]/40",
};

export function AnnouncementBlocks({ blocks }: { blocks: AnnouncementBlock[] }) {
  if (!blocks.length) return null;
  return (
    <div className="grid gap-5">
      {blocks.map((b) => {
        const wrapStyle = b.bgColor ? { background: b.bgColor, padding: "1.25rem", borderRadius: "1rem" } : undefined;
        const alignCls = ALIGN[b.align ?? "start"];

        switch (b.type) {
          case "heading": {
            const Tag = b.level === 1 ? "h1" : b.level === 3 ? "h3" : "h2";
            const sz = b.level === 1 ? "text-2xl md:text-3xl" : b.level === 3 ? "text-lg" : "text-xl md:text-2xl";
            return (
              <div key={b.id} style={wrapStyle} className={alignCls}>
                <Tag className={`m-0 font-extrabold ${sz}`} style={b.color ? { color: b.color } : undefined}>
                  {b.text}
                </Tag>
              </div>
            );
          }

          case "text":
            return (
              <div key={b.id} style={wrapStyle} className={alignCls}>
                <p
                  className={`m-0 whitespace-pre-line ${FONT_SIZE[b.fontSize ?? "md"]} ${FONT_WEIGHT[b.fontWeight ?? "normal"]}`}
                  style={b.color ? { color: b.color } : undefined}
                >
                  {b.text}
                </p>
              </div>
            );

          case "image": {
            if (!b.url) return null;
            const justify = b.align === "center" ? "mx-auto" : b.align === "end" ? "ms-auto" : "";
            return (
              <figure key={b.id} style={wrapStyle} className="m-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={b.url}
                  alt={b.label || ""}
                  loading="lazy"
                  className={`block rounded-2xl object-contain shadow-md ${IMG_SIZE[b.size ?? "full"]} ${justify}`}
                />
                {b.label && <figcaption className={`mt-2 text-xs text-muted ${alignCls}`}>{b.label}</figcaption>}
              </figure>
            );
          }

          case "video":
            if (!b.url) return null;
            return (
              <div key={b.id} style={wrapStyle}>
                <video
                  src={b.url}
                  controls
                  playsInline
                  preload="metadata"
                  className="max-h-[520px] w-full rounded-2xl bg-black shadow-md"
                />
                {b.label && <div className={`mt-2 text-xs text-muted ${alignCls}`}>{b.label}</div>}
              </div>
            );

          case "link":
            if (!b.url) return null;
            return (
              <div key={b.id} style={wrapStyle} className={alignCls}>
                <a
                  href={b.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-bold text-brand underline underline-offset-4 hover:opacity-80"
                  style={b.color ? { color: b.color } : undefined}
                >
                  <span>{b.label || b.url}</span>
                  <ExternalLink size={15} />
                </a>
              </div>
            );

          case "button":
            if (!b.url) return null;
            return (
              <div key={b.id} style={wrapStyle} className={alignCls}>
                <a
                  href={b.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary inline-flex items-center gap-2"
                  style={b.color ? { background: b.color, borderColor: b.color } : undefined}
                >
                  <span>{b.label || "مشاهده"}</span>
                  <ExternalLink size={16} />
                </a>
              </div>
            );

          case "callout": {
            const tone = b.tone ?? "info";
            const Icon = tone === "warn" || tone === "danger" ? AlertTriangle : tone === "ok" ? CheckCircle2 : tone === "brand" ? Sparkles : Info;
            return (
              <div key={b.id} className={`rounded-2xl border-s-4 p-4 md:p-5 ${TONE_CLS[tone]}`}>
                <div className="flex items-start gap-3">
                  <Icon size={20} className="mt-0.5 flex-none text-brand" />
                  <div className="min-w-0 flex-1">
                    {b.label && <div className="mb-1 font-extrabold">{b.label}</div>}
                    {b.text && <p className="m-0 whitespace-pre-line text-sm leading-7">{b.text}</p>}
                  </div>
                </div>
              </div>
            );
          }

          case "divider": {
            const h = b.space === "lg" ? "my-4" : b.space === "sm" ? "my-1" : "my-2";
            return <hr key={b.id} className={`${h} border-0 border-t border-[var(--glass-border)]`} />;
          }

          default:
            return null;
        }
      })}
    </div>
  );
}
