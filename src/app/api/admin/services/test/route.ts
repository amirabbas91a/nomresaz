import { z } from "zod";
import { handler, HttpError, needPerm, rateLimit, readJson } from "@/lib/api";
import { aiBase } from "@/lib/ai";
import { testBale } from "@/lib/bale";
import { getServicesConfig, getSetting, setSetting } from "@/lib/settings";
import { logAudit } from "@/lib/audit";

export const POST = handler(async (req) => {
  const user = await needPerm("settings");
  rateLimit(`svc:${user.id}`, 10, 10 * 60_000);
  const { key } = z.object({ key: z.enum(["ai", "bale"]) }).parse(await readJson(req));
  let r: { ok: boolean; msg?: string };
  if (key === "ai") {
    const cfg = await getServicesConfig();
    if (!cfg.openaiApiKey) throw new HttpError(400, "کلید API هوش مصنوعی تنظیم نشده است.");
    try {
      const res = await fetch(`${cfg.openaiBaseUrl}/models`, { headers: { Authorization: `Bearer ${cfg.openaiApiKey}` }, signal: AbortSignal.timeout(15_000) });
      r = res.ok ? { ok: true } : { ok: false, msg: `پاسخ ناموفق از سرویس (کد ${res.status}).` };
    } catch {
      r = { ok: false, msg: "عدم اتصال به سرویس هوش مصنوعی." };
    }
  } else r = await testBale();
  const tests = await getSetting<Record<string, unknown>>("service_tests", {});
  await setSetting("service_tests", { ...tests, [key]: { ok: r.ok, at: new Date().toISOString(), msg: r.msg } });
  await logAudit({ user, action: `services.test.${key}`, result: r.ok ? "ok" : "failed", reason: r.msg });
  return r;
});
