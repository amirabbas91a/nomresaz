import "server-only";
import { getServicesConfig } from "./settings";

export const baleConfigured = () => !!process.env.BALE_BOT_TOKEN && !!process.env.BALE_CHAT_ID;

export async function isBaleConfiguredAsync() {
  const cfg = await getServicesConfig();
  return !!cfg.baleBotToken && !!cfg.baleChatId;
}

/** Official Bale Bot API (https://tapi.bale.ai). The bot must be an admin of the channel. */
export async function sendToBale(text: string, chatIdOverride?: string): Promise<{ ok: boolean; error?: string }> {
  const cfg = await getServicesConfig();
  const token = cfg.baleBotToken;
  const chatId = chatIdOverride?.trim() || cfg.baleChatId;
  if (!token || !chatId) return { ok: false, error: "ربات بله پیکربندی نشده است (توکن یا شناسه کانال در پنل مالک)." };
  try {
    const res = await fetch(`https://tapi.bale.ai/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: AbortSignal.timeout(15_000),
    });
    const j = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string };
    return res.ok && j.ok ? { ok: true } : { ok: false, error: j.description ?? `کد ${res.status}` };
  } catch {
    return { ok: false, error: "عدم اتصال به سرویس بله." };
  }
}

export async function sendDocumentToBale(
  fileBuffer: Buffer,
  filename: string,
  caption: string,
  chatIdOverride?: string,
): Promise<{ ok: boolean; error?: string }> {
  const cfg = await getServicesConfig();
  const token = cfg.baleBotToken;
  const chatId = chatIdOverride?.trim() || cfg.baleChatId;
  if (!token || !chatId) return { ok: false, error: "ربات بله پیکربندی نشده است (توکن یا شناسه کانال در پنل مالک)." };
  try {
    const fd = new FormData();
    fd.append("chat_id", chatId);
    fd.append("caption", caption.slice(0, 1000));
    fd.append("document", new Blob([new Uint8Array(fileBuffer)], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), filename);
    const res = await fetch(`https://tapi.bale.ai/bot${token}/sendDocument`, {
      method: "POST",
      body: fd,
      signal: AbortSignal.timeout(25_000),
    });
    const j = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string };
    return res.ok && j.ok ? { ok: true } : { ok: false, error: j.description ?? `کد ${res.status}` };
  } catch {
    return { ok: false, error: "عدم اتصال به سرویس بله برای ارسال فایل." };
  }
}

export async function testBale(): Promise<{ ok: boolean; msg?: string }> {
  const cfg = await getServicesConfig();
  if (!cfg.baleBotToken) return { ok: false, msg: "توکن ربات بله تنظیم نشده است." };
  try {
    const res = await fetch(`https://tapi.bale.ai/bot${cfg.baleBotToken}/getMe`, { signal: AbortSignal.timeout(15_000) });
    return res.ok ? { ok: true } : { ok: false, msg: `پاسخ ناموفق (کد ${res.status}).` };
  } catch {
    return { ok: false, msg: "عدم اتصال به سرویس بله." };
  }
}
