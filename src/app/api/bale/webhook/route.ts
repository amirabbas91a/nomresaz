import { NextRequest } from "next/server";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { getBaleSyncSettings, processBaleUpdate, type BaleUpdate } from "@/lib/bale-ingest";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ ok: true, service: "bale-webhook" });
}

export async function POST(req: NextRequest) {
  try {
    await ensureUpgradedSchema();
    const syncCfg = await getBaleSyncSettings();
    const secret = req.nextUrl.searchParams.get("secret") || req.headers.get("x-bale-secret") || "";
    if (!syncCfg.webhookSecret || secret !== syncCfg.webhookSecret) {
      return Response.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json().catch(() => null)) as BaleUpdate | null;
    if (!body || typeof body !== "object") {
      return Response.json({ ok: false, error: "Invalid payload" }, { status: 400 });
    }

    const res = await processBaleUpdate(body);
    return Response.json({ ok: true, ...res });
  } catch (e) {
    console.error("Bale webhook error:", e instanceof Error ? e.message : e);
    return Response.json({ ok: false, error: "Internal error" }, { status: 500 });
  }
}
