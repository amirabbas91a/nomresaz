import { z } from "zod";
import { handler, needPerm, readJson } from "@/lib/api";
import { logAudit } from "@/lib/audit";
import { getServicesConfig, getSetting, saveServicesConfig, setSetting } from "@/lib/settings";

const schema = z.object({
  openaiApiKey: z.string().max(500).optional(),
  openaiBaseUrl: z.string().max(500).optional(),
  openaiModel: z.string().max(120).optional(),
  openaiVisionModel: z.string().max(120).optional(),
  openaiSttModel: z.string().max(120).optional(),
  aiEnabled: z.boolean().optional(),
  ocrEnabled: z.boolean().optional(),
  sttEnabled: z.boolean().optional(),
  baleBotToken: z.string().max(500).optional(),
  baleChatId: z.string().max(120).optional(),
  baleChannelUrl: z.string().max(500).optional(),
});

export const GET = handler(async () => {
  await needPerm("settings");
  const [cfg, baleUrl] = await Promise.all([getServicesConfig(), getSetting("bale_url", "https://ble.ir/moaalem2")]);
  return {
    hasOpenaiKey: !!cfg.openaiApiKey,
    openaiBaseUrl: cfg.openaiBaseUrl,
    openaiModel: cfg.openaiModel,
    openaiVisionModel: cfg.openaiVisionModel,
    openaiSttModel: cfg.openaiSttModel,
    aiEnabled: cfg.aiEnabled,
    ocrEnabled: cfg.ocrEnabled,
    sttEnabled: cfg.sttEnabled,
    hasBaleToken: !!cfg.baleBotToken,
    baleChatId: cfg.baleChatId,
    baleChannelUrl: baleUrl,
  };
});

export const POST = handler(async (req) => {
  const user = await needPerm("settings");
  const b = schema.parse(await readJson(req));
  const patch: Record<string, unknown> = {};
  if (b.openaiApiKey && b.openaiApiKey.trim()) patch.openaiApiKey = b.openaiApiKey.trim();
  if (b.openaiBaseUrl !== undefined) patch.openaiBaseUrl = b.openaiBaseUrl.trim();
  if (b.openaiModel !== undefined) patch.openaiModel = b.openaiModel.trim();
  if (b.openaiVisionModel !== undefined) patch.openaiVisionModel = b.openaiVisionModel.trim();
  if (b.openaiSttModel !== undefined) patch.openaiSttModel = b.openaiSttModel.trim();
  if (b.aiEnabled !== undefined) patch.aiEnabled = b.aiEnabled;
  if (b.ocrEnabled !== undefined) patch.ocrEnabled = b.ocrEnabled;
  if (b.sttEnabled !== undefined) patch.sttEnabled = b.sttEnabled;
  if (b.baleBotToken && b.baleBotToken.trim()) patch.baleBotToken = b.baleBotToken.trim();
  if (b.baleChatId !== undefined) patch.baleChatId = b.baleChatId.trim();

  await saveServicesConfig(patch);
  if (b.baleChannelUrl !== undefined && b.baleChannelUrl.trim()) {
    await setSetting("bale_url", b.baleChannelUrl.trim());
  }
  await logAudit({ user, action: "services.config.update", entity: "settings", entityId: "services_config" });
  return { ok: true };
});
