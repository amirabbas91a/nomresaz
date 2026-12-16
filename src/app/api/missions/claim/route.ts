import { z } from "zod";
import { handler, HttpError, needUser, rateLimit, readJson } from "@/lib/api";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { awardPoints, checkBadges, getMissions } from "@/lib/points";

const schema = z.object({
  key: z.string().trim().min(1).max(60),
});

export const POST = handler(async (req) => {
  await ensureUpgradedSchema();
  const user = await needUser();
  rateLimit(`mission:${user.id}`, 30, 10 * 60_000);
  const { key } = schema.parse(await readJson(req));
  const missions = await getMissions(user.id);
  const m = missions.find((x) => x.key === key);
  if (!m) throw new HttpError(404, "مأموریت یافت نشد.");
  if (m.progress < m.target) throw new HttpError(400, "این مأموریت هنوز تکمیل نشده است.");
  if (m.claimed) throw new HttpError(409, "جایزه این مأموریت قبلاً دریافت شده است.");

  const granted = await awardPoints({
    userId: user.id,
    kind: "mission",
    refId: m.refId,
    points: m.xp,
    reason: `مأموریت: ${m.title}`,
  });
  if (!granted) throw new HttpError(409, "جایزه این مأموریت قبلاً دریافت شده است.");
  await checkBadges(user.id);
  return { ok: true, xp: m.xp };
});
