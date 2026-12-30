// Client-safe helpers for the «نکته‌های درسی» section.

const SUBJECT_ICONS: [RegExp, string][] = [
  [/ریاضی/, "📐"],
  [/علوم|زیست|شیمی|فیزیک/, "🔬"],
  [/فارسی|ادبیات/, "📚"],
  [/انگلیسی|زبان/, "🌍"],
  [/عربی/, "🕌"],
  [/قرآن|دینی|پیام/, "🌙"],
  [/اجتماعی|تاریخ|جغرافیا/, "🗺️"],
  [/هنر/, "🎨"],
  [/ورزش|تربیت بدنی/, "⚽"],
  [/کار|فناوری|رایانه|کامپیوتر/, "💻"],
  [/تفکر|سبک زندگی/, "🧭"],
];

/** Fallback subject icon until the admin picks one in the panel. */
export function subjectIcon(name: string, icon?: string | null): string {
  if (icon?.trim()) return icon.trim();
  for (const [re, emoji] of SUBJECT_ICONS) if (re.test(name)) return emoji;
  return "📖";
}

export const TIP_ICON_CHOICES = [
  "💡", "📌", "⭐", "🔑", "🧠", "✏️", "📐", "🔢", "🧪", "🔬", "🌱", "🌍",
  "📚", "🗣️", "🔤", "📖", "🕌", "🌙", "🗺️", "🏛️", "🎨", "⚽", "💻", "🧭",
  "⚡", "🎯", "🧩", "📏", "🧮", "🔭", "🧬", "⚗️", "🪐", "🌡️", "💬", "🏺",
];

export function tipIcon(icon?: string | null): string {
  return icon?.trim() ? icon.trim() : "💡";
}

export function progressPct(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((done / total) * 100);
}
