import { useId } from "react";

export function LogoMark({ size = 40 }: { size?: number }) {
  const uid = useId().replace(/:/g, "");
  const g1 = `nm-lg1-${uid}`;
  const g2 = `nm-lg2-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id={g1} x1="4" y1="4" x2="44" y2="44" gradientUnits="userSpaceOnUse">
          <stop stopColor="#60a5fa" />
          <stop offset="0.52" stopColor="#2563eb" />
          <stop offset="1" stopColor="#6d28d9" />
        </linearGradient>
        <linearGradient id={g2} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#fff" stopOpacity="0.65" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="44" height="44" rx="14" fill={`url(#${g1})`} />
      <rect x="2.5" y="2.5" width="43" height="43" rx="13.5" fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
      <rect x="3" y="3" width="42" height="20" rx="12" fill={`url(#${g2})`} opacity="0.45" />
      <text x="24" y="33" textAnchor="middle" fontSize="25">🎓</text>
      <circle cx="36" cy="12" r="3" fill="#22d3ee" />
    </svg>
  );
}

export function Logo({ name = "نمره‌ساز", compact = false }: { name?: string; compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-3">
      <LogoMark size={compact ? 34 : 38} />
      {!compact && <span className="logo-name text-[19px] font-extrabold tracking-tight">{name}</span>}
    </span>
  );
}
