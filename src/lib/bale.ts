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

export async function baleApiCall<T = unknown>(
  method: string,
  payload?: Record<string, unknown>,
  tokenOverride?: string,
): Promise<{ ok: boolean; result?: T; description?: string; status?: number }> {
  const cfg = await getServicesConfig();
  const token = tokenOverride || cfg.baleBotToken;
  if (!token) return { ok: false, description: "توکن ربات بله تنظیم نشده است." };
  try {
    const res = await fetch(`https://tapi.bale.ai/bot${token}/${method}`, {
      method: payload ? "POST" : "GET",
      headers: payload ? { "Content-Type": "application/json" } : undefined,
      body: payload ? JSON.stringify(payload) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    const data = (await res.json().catch(() => null)) as { ok?: boolean; result?: T; description?: string } | null;
    if (!res.ok || !data?.ok) {
      return { ok: false, status: res.status, description: data?.description || `خطای بله (کد ${res.status})` };
    }
    return { ok: true, result: data.result };
  } catch {
    return { ok: false, description: "عدم اتصال به سرویس بله." };
  }
}

export type BaleWebhookInfo = {
  url?: string;
  has_custom_certificate?: boolean;
  pending_update_count?: number;
  last_error_message?: string;
};

export async function getBaleWebhookInfo() {
  return baleApiCall<BaleWebhookInfo>("getWebhookInfo");
}

export async function setBaleWebhook(url: string) {
  return baleApiCall<boolean>("setWebhook", { url });
}

export async function deleteBaleWebhook() {
  return baleApiCall<boolean>("deleteWebhook");
}

export async function getBaleUpdates(offset?: number, limit = 50) {
  const payload: Record<string, unknown> = { limit };
  if (typeof offset === "number" && offset > 0) payload.offset = offset;
  return baleApiCall<unknown[]>("getUpdates", payload);
}

const MAX_BALE_DOWNLOAD_BYTES = 20 * 1024 * 1024;

export async function downloadBaleFile(
  fileId: string,
  fallbackName = "bale-file",
  fallbackMime = "application/octet-stream",
): Promise<{ buffer: Buffer; name: string; mime: string; size: number } | null> {
  const cfg = await getServicesConfig();
  const token = cfg.baleBotToken;
  if (!token || !fileId) return null;

  const info = await baleApiCall<{ file_path?: string; file_size?: number }>("getFile", { file_id: fileId }, token);
  const filePath = info.result?.file_path;
  if (!info.ok || !filePath) return null;
  if (info.result?.file_size && info.result.file_size > MAX_BALE_DOWNLOAD_BYTES) return null;

  try {
    const fileRes = await fetch(`https://tapi.bale.ai/file/bot${token}/${filePath}`, {
      signal: AbortSignal.timeout(30_000),
    });
    if (!fileRes.ok) return null;
    const arr = await fileRes.arrayBuffer();
    if (arr.byteLength > MAX_BALE_DOWNLOAD_BYTES) return null;
    const buffer = Buffer.from(arr);
    const ext = filePath.includes(".") ? filePath.split(".").pop()?.toLowerCase() : "";
    const mimeFromRes = fileRes.headers.get("content-type")?.split(";")[0]?.trim();
    const mime =
      mimeFromRes && mimeFromRes !== "application/octet-stream"
        ? mimeFromRes
        : ext === "jpg" || ext === "jpeg"
          ? "image/jpeg"
          : ext === "png"
            ? "image/png"
            : ext === "webp"
              ? "image/webp"
              : ext === "mp4"
                ? "video/mp4"
                : ext === "pdf"
                  ? "application/pdf"
                  : fallbackMime;
    const name = fallbackName !== "bale-file" ? fallbackName : ext ? `bale-${Date.now()}.${ext}` : `bale-${Date.now()}`;
    return { buffer, name, mime, size: buffer.byteLength };
  } catch {
    return null;
  }
}
