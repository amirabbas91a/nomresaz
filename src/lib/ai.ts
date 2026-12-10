import "server-only";
import { HttpError } from "./api";
import { getServicesConfig } from "./settings";

export const aiConfigured = () => !!process.env.OPENAI_API_KEY;
export const aiBase = () => (process.env.OPENAI_BASE_URL?.replace(/\/$/, "") || "https://api.openai.com/v1");
export const aiModel = () => process.env.OPENAI_MODEL || "gpt-4o-mini";

export async function isAiConfiguredAsync() {
  const cfg = await getServicesConfig();
  return !!cfg.openaiApiKey;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function chatCompletion(body: { messages: any[]; tools?: any[]; response_format?: any; temperature?: number; model?: string }) {
  const cfg = await getServicesConfig();
  if (!cfg.aiEnabled) throw new HttpError(403, "پردازش هوش مصنوعی توسط مدیریت غیرفعال شده است.");
  if (!cfg.openaiApiKey) throw new HttpError(503, "سرویس هوش مصنوعی پیکربندی نشده است (کلید API در پنل مالک یا OPENAI_API_KEY).");
  const model = body.model || cfg.openaiModel || "gpt-4o-mini";
  const res = await fetch(`${cfg.openaiBaseUrl}/chat/completions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.openaiApiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ...body, model }),
    signal: AbortSignal.timeout(55_000),
  }).catch(() => {
    throw new HttpError(504, "اتصال به سرویس هوش مصنوعی برقرار نشد.");
  });
  if (!res.ok) {
    console.error("AI error status", res.status);
    throw new HttpError(502, `سرویس هوش مصنوعی خطا برگرداند (کد ${res.status}).`);
  }
  return (await res.json()) as {
    choices: { message: { content: string | null; tool_calls?: { id: string; function: { name: string; arguments: string } }[] } }[];
  };
}

export async function aiText(system: string, user: string, temperature = 0.2) {
  const r = await chatCompletion({ messages: [{ role: "system", content: system }, { role: "user", content: user }], temperature });
  return r.choices[0]?.message.content ?? "";
}

export async function aiVisionOcr(dataUrl: string) {
  const cfg = await getServicesConfig();
  if (!cfg.ocrEnabled) throw new HttpError(403, "استخراج متن از تصویر (OCR) توسط مدیریت غیرفعال شده است.");
  const r = await chatCompletion({
    model: cfg.openaiVisionModel || cfg.openaiModel || "gpt-4o-mini",
    temperature: 0,
    messages: [
      {
        role: "system",
        content:
          "تو یک ابزار OCR دقیق برای متن فارسی هستی. فقط متن موجود در تصویر را بازنویسی کن. تیترها را با # و فهرست‌ها را با - و جدول‌ها را با قالب | ستون | ستون | بنویس. فرمول‌ها و شماره‌ها را دقیقاً حفظ کن. اگر بخشی ناخوانا یا مشکوک بود آن را حدس نزن و به صورت [؟ ...] علامت بزن. هیچ توضیح اضافه‌ای نده.",
      },
      { role: "user", content: [{ type: "text", text: "متن این تصویر را استخراج کن." }, { type: "image_url", image_url: { url: dataUrl } }] },
    ],
  });
  return r.choices[0]?.message.content ?? "";
}

export async function aiTranscribe(file: File) {
  const cfg = await getServicesConfig();
  if (!cfg.sttEnabled) throw new HttpError(403, "تبدیل گفتار به متن توسط مدیریت غیرفعال شده است.");
  if (!cfg.openaiApiKey) throw new HttpError(503, "سرویس تبدیل گفتار پیکربندی نشده است (کلید API در پنل مالک یا OPENAI_API_KEY).");
  const fd = new FormData();
  fd.append("file", file);
  fd.append("model", cfg.openaiSttModel || "whisper-1");
  fd.append("language", "fa");
  const res = await fetch(`${cfg.openaiBaseUrl}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.openaiApiKey}` },
    body: fd,
    signal: AbortSignal.timeout(55_000),
  }).catch(() => {
    throw new HttpError(504, "اتصال به سرویس تبدیل گفتار برقرار نشد.");
  });
  if (!res.ok) throw new HttpError(502, `سرویس تبدیل گفتار خطا برگرداند (کد ${res.status}).`);
  const raw = ((await res.json()) as { text?: string }).text ?? "";
  if (!raw.trim() || !cfg.aiEnabled) return raw;
  // Format spoken Persian into punctuated, organized text without inventing content
  try {
    return await aiText(
      "تو ویراستار متن گفتاری فارسی هستی. گفتار محاوره‌ای را با حفظ کامل مفهوم و بدون افزودن اطلاعات جدید، به متن خوانا با علائم نگارشی، پاراگراف‌بندی و تفکیک موضوعات تبدیل کن.",
      raw,
      0.1,
    );
  } catch {
    return raw;
  }
}
