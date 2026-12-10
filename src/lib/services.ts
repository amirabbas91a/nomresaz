import "server-only";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getServicesConfig, getSetting } from "./settings";

export type ServiceState = "connected" | "unconfigured" | "configured" | "error";
export type ServiceInfo = { key: string; label: string; state: ServiceState; detail: string; testable: boolean };

export const aiConfigured = () => !!process.env.OPENAI_API_KEY;

export async function getServices(): Promise<ServiceInfo[]> {
  const [tests, cfg] = await Promise.all([
    getSetting<Record<string, { ok: boolean; at: string; msg?: string }>>("service_tests", {}),
    getServicesConfig(),
  ]);
  let dbOk = true;
  try {
    await db.execute(sql`select 1`);
  } catch {
    dbOk = false;
  }
  const fromTest = (key: string, configured: boolean, name: string): Pick<ServiceInfo, "state" | "detail"> => {
    if (!configured) return { state: "unconfigured", detail: `پیکربندی نشده — ${name} را در پنل مالک تنظیم کنید.` };
    const t = tests[key];
    if (!t) return { state: "configured", detail: "کلید تنظیم شده؛ هنوز آزمایش نشده است." };
    return t.ok ? { state: "connected", detail: "اتصال آزمایش و تأیید شد." } : { state: "error", detail: t.msg ?? "آخرین آزمایش ناموفق بود." };
  };
  const aiOk = !!cfg.openaiApiKey;
  const baleOk = !!cfg.baleBotToken && !!cfg.baleChatId;
  return [
    { key: "db", label: "پایگاه داده PostgreSQL", state: dbOk ? "connected" : "error", detail: dbOk ? "متصل" : "عدم پاسخ‌گویی پایگاه داده", testable: false },
    { key: "storage", label: "ذخیره‌سازی فایل", state: dbOk ? "connected" : "error", detail: "فایل‌ها با کنترل دسترسی امن ذخیره می‌شوند.", testable: false },
    { key: "ai", label: "هوش مصنوعی (دستیار، OCR، تبدیل گفتار، ویراستار)", ...fromTest("ai", aiOk, "کلید API هوش مصنوعی"), testable: aiOk },
    { key: "bale", label: "ربات بله (ارسال به کانال)", ...fromTest("bale", baleOk, "توکن ربات و شناسه کانال بله"), testable: !!cfg.baleBotToken },
  ];
}

export const SERVICE_STATE_LABEL: Record<ServiceState, { label: string; cls: string }> = {
  connected: { label: "متصل و آزمایش‌شده", cls: "badge badge-ok" },
  configured: { label: "پیکربندی‌شده، آزمایش‌نشده", cls: "badge badge-info" },
  unconfigured: { label: "پیکربندی نشده", cls: "badge" },
  error: { label: "خطادار", cls: "badge badge-danger" },
};
