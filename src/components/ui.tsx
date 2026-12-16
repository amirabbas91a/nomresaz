import type { ReactNode } from "react";
import { Inbox, Lock } from "lucide-react";
import { fa } from "@/lib/jalali";

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="fade-up mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-7">
      <div className="min-w-0">
        <h1 className="m-0 text-xl font-extrabold tracking-tight sm:text-2xl md:text-[1.75rem]">{title}</h1>
        {subtitle && <p className="m-0 mt-1 text-xs text-muted sm:text-sm">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "brand",
}: {
  label: string;
  value: number | string;
  hint?: string;
  icon?: ReactNode;
  tone?: "brand" | "teal" | "warn" | "ok" | "violet";
}) {
  const color = {
    brand: "var(--brand-2)",
    teal: "var(--teal)",
    warn: "var(--warn)",
    ok: "var(--ok)",
    violet: "var(--violet-2)",
  }[tone];
  const numeric = typeof value === "number";
  return (
    <div className="glass card-hover relative overflow-hidden p-4 sm:p-5">
      <span className="stat-glow" style={{ background: `radial-gradient(circle, ${color}, transparent 70%)` }} aria-hidden />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 text-xs font-semibold text-muted sm:text-[13px]">{label}</div>
        {icon && (
          <span
            className="grid h-9 w-9 flex-none place-items-center rounded-xl sm:h-10 sm:w-10"
            style={{ background: `color-mix(in srgb, ${color} 15%, transparent)`, color }}
          >
            {icon}
          </span>
        )}
      </div>
      <div className="stat-value mt-2.5 text-2xl font-extrabold sm:text-[1.85rem]">
        {numeric ? fa(value.toLocaleString("en-US")) : value}
      </div>
      {hint && <div className="mt-1 truncate text-xs text-faint">{hint}</div>}
    </div>
  );
}

export function Empty({ title = "داده‌ای ثبت نشده", text, action }: { title?: string; text?: string; action?: ReactNode }) {
  return (
    <div className="glass-2 grid place-items-center gap-2 px-6 py-12 text-center">
      <span className="grid h-13 w-13 place-items-center rounded-2xl bg-[var(--brand-soft)] text-brand2">
        <Inbox size={24} />
      </span>
      <div className="font-bold">{title}</div>
      {text && <p className="m-0 max-w-md text-sm text-muted">{text}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function Disabled({ text = "این بخش در حال حاضر در دسترس نیست." }: { text?: string }) {
  return (
    <div className="glass-2 grid place-items-center gap-2 px-6 py-12 text-center">
      <span className="grid h-13 w-13 place-items-center rounded-2xl bg-[var(--warn-bg)] text-warn">
        <Lock size={24} />
      </span>
      <div className="font-bold">غیرفعال</div>
      <p className="m-0 text-sm text-muted">{text}</p>
    </div>
  );
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3.5 flex items-center justify-between gap-2">
      <h2 className="m-0 text-base font-extrabold sm:text-lg">{children}</h2>
      {right}
    </div>
  );
}

export function BarChart({
  data,
  height = 152,
  unit = "",
  color = "linear-gradient(180deg, var(--teal) 0%, var(--brand) 100%)",
}: {
  data: { label: string; value: number }[];
  height?: number;
  unit?: string;
  color?: string;
}) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="flex items-end gap-2 sm:gap-3" style={{ height }} role="img" aria-label="نمودار ستونی">
      {data.map((d, i) => (
        <div
          key={`${d.label}-${i}`}
          className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5"
          title={`${d.label}: ${fa(d.value)}${unit ? ` ${unit}` : ""}`}
        >
          <span className="text-[11px] font-bold text-muted">{fa(d.value)}</span>
          <div className="relative flex w-full max-w-10 items-end justify-center" style={{ height: `${height - 46}px` }}>
            <div
              className="bar w-full rounded-t-xl transition-opacity group-hover:opacity-90"
              style={{
                height: `${d.value > 0 ? Math.max(6, (d.value / max) * 100) : 3}%`,
                background: d.value > 0 ? color : "var(--glass-border)",
              }}
            />
          </div>
          <span className="truncate text-[11px] text-faint">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export function HorizontalBarChart({
  data,
  suffix = "٪",
}: {
  data: { label: string; value: number; hint?: string; tone?: "brand" | "teal" | "ok" | "warn" | "danger" | "violet" }[];
  suffix?: string;
}) {
  return (
    <div className="grid gap-3" role="img" aria-label="نمودار مقایسه افقی">
      {data.map((d, i) => {
        const pct = Math.max(0, Math.min(100, Math.round(d.value)));
        const col =
          d.tone === "ok"
            ? "var(--ok)"
            : d.tone === "warn"
              ? "var(--warn)"
              : d.tone === "danger"
                ? "var(--danger)"
                : d.tone === "violet"
                  ? "var(--violet-2)"
                  : d.tone === "teal"
                    ? "var(--teal)"
                    : "var(--brand-2)";
        return (
          <div key={`${d.label}-${i}`} className="grid gap-1.5">
            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
              <span className="truncate font-semibold">{d.label}</span>
              <span className="flex-none font-bold" style={{ color: col }}>
                {fa(pct)}
                {suffix}
                {d.hint ? <span className="ms-1.5 text-[11px] font-normal text-faint">({d.hint})</span> : null}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-[var(--glass-bg-2)]">
              <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(2, pct)}%`, background: col }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function TrendChart({
  points,
  height = 156,
}: {
  points: { label: string; value: number }[];
  height?: number;
}) {
  if (points.length === 0) return null;
  const w = 420;
  const h = height;
  const padX = 24;
  const padY = 22;
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;
  const max = Math.max(100, ...points.map((p) => p.value));
  const coords = points.map((p, i) => ({
    x: points.length === 1 ? w / 2 : padX + (i / (points.length - 1)) * innerW,
    y: padY + innerH - (Math.max(0, p.value) / max) * innerH,
    ...p,
  }));
  const lineD = coords.map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" ");
  const areaD = `${lineD} L ${coords[coords.length - 1].x.toFixed(1)} ${(h - padY).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(h - padY).toFixed(1)} Z`;

  return (
    <div className="w-full" role="img" aria-label="نمودار روند پیشرفت">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full overflow-visible" style={{ height }}>
        <defs>
          <linearGradient id="nm-trend-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 50, 100].map((v) => {
          const gy = padY + innerH - (v / max) * innerH;
          return (
            <g key={v}>
              <line x1={padX} y1={gy} x2={w - padX} y2={gy} stroke="var(--glass-border)" strokeDasharray="3 4" />
              <text x={padX - 6} y={gy + 4} textAnchor="end" fill="var(--faint)" fontSize="10">
                {fa(v)}
              </text>
            </g>
          );
        })}
        {coords.length > 1 && <path d={areaD} fill="url(#nm-trend-fill)" />}
        {coords.length > 1 && <path d={lineD} fill="none" stroke="var(--brand-2)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
        {coords.map((c, i) => (
          <g key={i}>
            <circle cx={c.x} cy={c.y} r="4.5" fill="var(--bg-b)" stroke="var(--teal)" strokeWidth="2.5">
              <title>{`${c.label}: ${fa(Math.round(c.value))}٪`}</title>
            </circle>
            <text x={c.x} y={h - 4} textAnchor="middle" fill="var(--faint)" fontSize="10">
              {c.label.length > 10 ? `${c.label.slice(0, 9)}…` : c.label}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

export function ProgressRing({
  value,
  size = 108,
  stroke = 9,
  label,
  sublabel,
  color = "var(--teal)",
}: {
  value: number;
  size?: number;
  stroke?: number;
  label?: string;
  sublabel?: string;
  color?: string;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = circ - (pct / 100) * circ;
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--glass-border)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeDasharray={circ}
          strokeDashoffset={dash}
          strokeLinecap="round"
          className="transition-all duration-500"
        />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <span className="text-lg font-extrabold leading-tight">{label ?? `${fa(pct)}٪`}</span>
        {sublabel && <span className="text-[10.5px] text-muted">{sublabel}</span>}
      </div>
    </div>
  );
}

export const STATUS_LABEL: Record<string, { label: string; cls: string }> = {
  draft: { label: "پیش‌نویس", cls: "badge" },
  published: { label: "منتشرشده", cls: "badge badge-ok" },
  archived: { label: "بایگانی", cls: "badge badge-warn" },
  active: { label: "فعال", cls: "badge badge-ok" },
  pending: { label: "در انتظار تأیید", cls: "badge badge-warn" },
  failed: { label: "ناموفق", cls: "badge badge-danger" },
  new: { label: "جدید", cls: "badge badge-info" },
  reviewed: { label: "بررسی‌شده", cls: "badge badge-ok" },
  needs_revision: { label: "نیازمند اصلاح", cls: "badge badge-danger" },
  not_started: { label: "انجام‌نشده", cls: "badge" },
  closed: { label: "بسته", cls: "badge" },
  in_progress: { label: "در حال انجام", cls: "badge badge-info" },
  submitted: { label: "ارسال‌شده", cls: "badge badge-warn" },
  graded: { label: "تصحیح‌شده", cls: "badge badge-ok" },
};

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS_LABEL[status] ?? { label: status, cls: "badge" };
  return <span className={s.cls}>{s.label}</span>;
}
