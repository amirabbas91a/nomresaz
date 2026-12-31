export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/api/logo"
      alt=""
      aria-hidden="true"
      width={size}
      height={size}
      className="shrink-0 rounded-[28%] object-cover"
      style={{ width: size, height: size }}
    />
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
