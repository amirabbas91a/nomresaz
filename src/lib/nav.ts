export type NavItem = { href: string; label: string; icon: string; feature?: string; perm?: string; mobile?: boolean };
export type NavGroup = { title: string; items: NavItem[] };

export const STUDENT_NAV: NavGroup[] = [
  {
    title: "یادگیری",
    items: [
      { href: "/dashboard", label: "داشبورد", icon: "dashboard", mobile: true },
      { href: "/lessons", label: "درس‌خانه", icon: "book", mobile: true },
      { href: "/library", label: "کتابخانه", icon: "library", feature: "library" },
      { href: "/notebook?tab=published", label: "نکته‌نامه‌ها", icon: "notebook", feature: "notebook" },
      { href: "/tips", label: "نکته‌های درسی", icon: "tips", feature: "tips" },
      { href: "/tutor", label: "دستیار هوشمند درسی", icon: "bot", feature: "ai" },
    ],
  },
  {
    title: "پیشرفت و برنامه",
    items: [
      { href: "/exams", label: "آزمون‌ها", icon: "exams", feature: "exams", mobile: true },
      { href: "/assignments", label: "تکالیف", icon: "assignments", feature: "assignments" },
      { href: "/planner", label: "برنامه مطالعاتی", icon: "target", mobile: true },
      { href: "/notes", label: "یادداشت‌ها", icon: "notes", feature: "notes" },
      { href: "/surveys", label: "نظرسنجی‌ها", icon: "surveys", feature: "surveys" },
      { href: "/leaderboard", label: "رتبه‌بندی و دستاوردها", icon: "trophy", feature: "leaderboard" },
    ],
  },
  {
    title: "جامعه و رویدادها",
    items: [
      { href: "/announcements", label: "اطلاعیه‌ها", icon: "megaphone", feature: "announcements" },
      { href: "/calendar", label: "تقویم و رویدادها", icon: "calendar", feature: "calendar" },
      { href: "/contests", label: "مسابقات و برنامه‌ها", icon: "flag", feature: "contests" },
      { href: "/football", label: "لذت فوتبال", icon: "trophy" },
      { href: "/help", label: "راهنما", icon: "sparkles" },
      { href: "/suggestions", label: "پیشنهادها", icon: "message", feature: "suggestions" },
      { href: "/search", label: "جست‌وجو", icon: "search", feature: "search" },
    ],
  },
];

export const ADMIN_NAV: NavGroup[] = [
  {
    title: "نمای کلی",
    items: [
      { href: "/admin", label: "داشبورد مدیریت", icon: "dashboard", mobile: true },
      { href: "/admin/messages", label: "پیام‌رسان مدیران", icon: "message", perm: "messages" },
      { href: "/admin/reports", label: "گزارش‌ها", icon: "chart", perm: "audit" },
      { href: "/admin/assistant", label: "ChatGPT - نمره‌ساز", icon: "bot", perm: "ai", feature: "ai", mobile: true },
    ],
  },
  {
    title: "محتوا",
    items: [
      { href: "/admin/subjects", label: "درس‌ها و استادان", icon: "book", perm: "subjects" },
      { href: "/admin/lessons", label: "درس‌خانه", icon: "book", perm: "lessons" },
      { href: "/admin/library", label: "منابع کتابخانه", icon: "library", perm: "library", mobile: true },
      { href: "/admin/tips", label: "نکته‌های درسی", icon: "tips", perm: "subjects" },
      { href: "/admin/notebooks", label: "نکته‌نامه‌ها", icon: "notebook", perm: "notebooks" },
      { href: "/admin/help", label: "راهنما و ویدئوها", icon: "sparkles", perm: "help" },
      { href: "/admin/football", label: "لذت فوتبال", icon: "trophy", perm: "football" },
      { href: "/admin/assignments", label: "تکالیف", icon: "assignments", perm: "assignments" },
      { href: "/admin/pages", label: "صفحه‌ساز", icon: "file", perm: "appearance" },
    ],
  },
  {
    title: "آموزش و ارزیابی",
    items: [
      { href: "/admin/exams", label: "آزمون‌ها و نتایج", icon: "exams", perm: "exams", mobile: true },
      { href: "/admin/submissions", label: "تحویل تکالیف", icon: "inbox", perm: "assignments" },
      { href: "/admin/points", label: "امتیازها", icon: "trophy", perm: "results" },
      { href: "/admin/surveys", label: "نظرسنجی‌ها", icon: "surveys", perm: "surveys" },
    ],
  },
  {
    title: "ارتباط",
    items: [
      { href: "/admin/announcements", label: "اطلاعیه‌ها", icon: "megaphone", perm: "announcements" },
      { href: "/admin/events", label: "رویدادهای تقویم", icon: "calendar", perm: "calendar" },
      { href: "/admin/contests", label: "مسابقات", icon: "flag", perm: "contests" },
      { href: "/admin/programs", label: "برنامه‌ها و آیه‌ها", icon: "sparkles", perm: "contests" },
      { href: "/admin/ads", label: "تبلیغات", icon: "ad", perm: "ads" },
      { href: "/admin/suggestions", label: "پیشنهادها", icon: "message", perm: "suggestions" },
    ],
  },
  {
    title: "سامانه",
    items: [
      { href: "/admin/users", label: "کاربران و نقش‌ها", icon: "users", perm: "users" },
      { href: "/admin/appearance", label: "ظاهر و صفحه اصلی", icon: "palette", perm: "appearance" },
      { href: "/admin/features", label: "مرکز قابلیت‌ها", icon: "toggle", perm: "settings" },
      { href: "/admin/bale", label: "ربات و هشتگ‌های بله", icon: "bot", perm: "settings" },
      { href: "/admin/audit", label: "ثبت رویدادها", icon: "shield", perm: "audit" },
    ],
  },
];
