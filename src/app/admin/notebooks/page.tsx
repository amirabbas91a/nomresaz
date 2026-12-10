import { asc, desc, eq, like, or } from "drizzle-orm";
import { db } from "@/db";
import { auditLogs, notebooks, subjects, users } from "@/db/schema";
import { hasPerm, requireAdminPage } from "@/lib/auth";
import { isBaleConfiguredAsync } from "@/lib/bale";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getServices } from "@/lib/services";
import { getServicesConfig, getSetting } from "@/lib/settings";
import { AdminNotebookManager } from "@/components/AdminNotebookManager";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "مدیریت نکته‌نامه‌ها" };

export default async function AdminNotebooks() {
  const user = await requireAdminPage("notebooks");
  await ensureUpgradedSchema();

  const [rows, subs, services, logs, cfg, baleUrl, baleReady] = await Promise.all([
    db
      .select({ n: notebooks, sub: subjects.name, owner: users.name })
      .from(notebooks)
      .innerJoin(users, eq(users.id, notebooks.userId))
      .leftJoin(subjects, eq(subjects.id, notebooks.subjectId))
      .orderBy(desc(notebooks.updatedAt))
      .limit(200),
    db.select().from(subjects).orderBy(asc(subjects.sortOrder), asc(subjects.id)),
    getServices(),
    db
      .select()
      .from(auditLogs)
      .where(or(like(auditLogs.action, "notebooks.%"), like(auditLogs.action, "services.%")))
      .orderBy(desc(auditLogs.createdAt))
      .limit(40),
    getServicesConfig(),
    getSetting("bale_url", "https://ble.ir/moaalem2"),
    isBaleConfiguredAsync(),
  ]);

  return (
    <>
      <PageHeader
        title="مدیریت نکته‌نامه‌ها"
        subtitle="بررسی و انتشار نکته‌نامه‌ها، مدیریت درس‌ها و استادان، تنظیمات هوش مصنوعی و کانال بله"
      />
      <AdminNotebookManager
        notebooks={rows.map(({ n, sub, owner }) => ({
          id: n.id,
          title: n.title,
          subjectName: sub,
          ownerName: owner,
          status: n.status,
          statusNote: n.statusNote,
          baleSentAt: n.baleSentAt ? n.baleSentAt.toISOString() : null,
          updatedAt: n.updatedAt.toISOString(),
        }))}
        subjects={subs}
        services={services}
        logs={logs.map((l) => ({
          id: l.id,
          userName: l.userName,
          action: l.action,
          result: l.result,
          reason: l.reason,
          createdAt: l.createdAt.toISOString(),
        }))}
        canManageSubjects={hasPerm(user, "subjects")}
        canManageSettings={user.isOwner || hasPerm(user, "settings")}
        baleReady={baleReady}
        initialCfg={{
          hasOpenaiKey: !!cfg.openaiApiKey,
          openaiBaseUrl: cfg.openaiBaseUrl ?? "https://api.openai.com/v1",
          openaiModel: cfg.openaiModel ?? "gpt-4o-mini",
          openaiVisionModel: cfg.openaiVisionModel ?? "gpt-4o-mini",
          openaiSttModel: cfg.openaiSttModel ?? "whisper-1",
          aiEnabled: cfg.aiEnabled ?? true,
          ocrEnabled: cfg.ocrEnabled ?? true,
          sttEnabled: cfg.sttEnabled ?? true,
          hasBaleToken: !!cfg.baleBotToken,
          baleChatId: cfg.baleChatId ?? "",
          baleChannelUrl: baleUrl,
        }}
      />
    </>
  );
}
