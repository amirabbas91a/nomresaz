export function isTelegramStorageConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);
}

export async function uploadToTelegram(file: File | Blob, filename: string): Promise<string> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    throw new Error("TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID must be set");
  }

  const formData = new FormData();
  formData.append("chat_id", chatId);
  formData.append("document", file, filename);

  const res = await fetch(`https://api.telegram.org/bot${token}/sendDocument`, {
    method: "POST",
    body: formData,
  });

  const data = (await res.json()) as { ok: boolean; result?: { document?: { file_id: string } }; description?: string };
  if (!data.ok || !data.result?.document?.file_id) {
    throw new Error(`Telegram upload failed: ${data.description || "Unknown error"}`);
  }

  return data.result.document.file_id;
}

// مسیر دانلود هر فایل تلگرام دست‌کم یک ساعت معتبر است؛ کش کردنش یعنی برای هر
// درخواست Range نمایشگر PDF یک تماس اضافه با API تلگرام زده نمی‌شود.
const filePathCache = new Map<string, { path: string; expires: number }>();

async function resolveTelegramFilePath(token: string, fileId: string, force = false): Promise<string> {
  const hit = filePathCache.get(fileId);
  if (!force && hit && hit.expires > Date.now()) return hit.path;
  const fileInfoRes = await fetch(`https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`);
  const fileInfo = (await fileInfoRes.json()) as { ok: boolean; result?: { file_path: string }; description?: string };
  if (!fileInfo.ok || !fileInfo.result?.file_path) {
    throw new Error(`Failed to retrieve file info from Telegram: ${fileInfo.description || "Unknown error"}`);
  }
  if (filePathCache.size > 500) filePathCache.clear();
  filePathCache.set(fileId, { path: fileInfo.result.file_path, expires: Date.now() + 50 * 60_000 });
  return fileInfo.result.file_path;
}

export async function getTelegramFileStream(fileId: string, range?: string | null): Promise<Response> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    throw new Error("TELEGRAM_BOT_TOKEN is not configured");
  }

  // Range به تلگرام پاس داده می‌شود تا فقط همان تکه لازم برای صفحه فعلی بیاید،
  // نه کل فایل در هر درخواست.
  const fetchRange = async (force: boolean) => {
    const path = await resolveTelegramFilePath(token, fileId, force);
    return fetch(`https://api.telegram.org/file/bot${token}/${path}`, {
      headers: range ? { Range: range } : undefined,
    });
  };

  let fileRes = await fetchRange(false);
  if (fileRes.status === 404 || fileRes.status === 410) {
    // مسیر کش‌شده منقضی شده؛ یک بار تازه‌اش کن و دوباره بزن.
    fileRes = await fetchRange(true);
  }
  if (!fileRes.ok && fileRes.status !== 206) {
    throw new Error(`Failed to download file from Telegram: ${fileRes.statusText}`);
  }

  return fileRes;
}
