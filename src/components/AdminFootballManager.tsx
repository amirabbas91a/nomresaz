"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { fa, formatJalali } from "@/lib/jalali";
import { useToast } from "./Toast";

type Item = { id: number; kind: string; title: string; status: string; createdAt: string };
type League = { id: number; name: string; season: string };
type Match = { id: number; homeTeam: string; awayTeam: string; homeScore: number | null; awayScore: number | null; status: string };

export function AdminFootballManager({ items, leagues, matches }: { items: Item[]; leagues: League[]; matches: Match[] }) {
  const router = useRouter();
  const toast = useToast();
  const [tab, setTab] = useState<"items" | "matches" | "leagues">("items");

  const [itemForm, setItemForm] = useState({ kind: "news", title: "", summary: "", body: "", imageUrl: "", videoUrl: "", licenseNote: "", status: "published" });
  const [matchForm, setMatchForm] = useState({ homeTeam: "", awayTeam: "", homeScore: "", awayScore: "", matchAt: "", venue: "", status: "scheduled", sourceNote: "ثبت دستی مدیریت" });
  const [leagueForm, setLeagueForm] = useState({ name: "", season: "۱۴۰۵", description: "" });

  async function submitItem() {
    if (!itemForm.title.trim()) return toast("error", "عنوان را وارد کنید.");
    const r = await fetch("/api/admin/football", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "item", ...itemForm }),
    });
    if (r.ok) {
      toast("ok", "ثبت شد.");
      setItemForm({ kind: "news", title: "", summary: "", body: "", imageUrl: "", videoUrl: "", licenseNote: "", status: "published" });
      router.refresh();
    } else toast("error", "خطا در ثبت");
  }

  async function submitMatch() {
    if (!matchForm.homeTeam.trim() || !matchForm.awayTeam.trim()) return toast("error", "نام هر دو تیم الزامی است.");
    const r = await fetch("/api/admin/football", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        entity: "match",
        homeTeam: matchForm.homeTeam,
        awayTeam: matchForm.awayTeam,
        homeScore: matchForm.homeScore === "" ? null : Number(matchForm.homeScore),
        awayScore: matchForm.awayScore === "" ? null : Number(matchForm.awayScore),
        matchAt: matchForm.matchAt ? new Date(matchForm.matchAt).toISOString() : null,
        venue: matchForm.venue || null,
        status: matchForm.status,
        sourceNote: matchForm.sourceNote,
      }),
    });
    if (r.ok) {
      toast("ok", "مسابقه ثبت شد.");
      setMatchForm({ homeTeam: "", awayTeam: "", homeScore: "", awayScore: "", matchAt: "", venue: "", status: "scheduled", sourceNote: "ثبت دستی مدیریت" });
      router.refresh();
    } else toast("error", "خطا در ثبت مسابقه");
  }

  async function submitLeague() {
    if (!leagueForm.name.trim()) return toast("error", "نام لیگ الزامی است.");
    const r = await fetch("/api/admin/football", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entity: "league", ...leagueForm }),
    });
    if (r.ok) {
      toast("ok", "لیگ ثبت شد.");
      setLeagueForm({ name: "", season: "۱۴۰۵", description: "" });
      router.refresh();
    } else toast("error", "خطا در ثبت لیگ");
  }

  async function remove(entity: string, id: number) {
    const r = await fetch(`/api/admin/football?entity=${entity}&id=${id}`, { method: "DELETE" });
    if (r.ok) {
      toast("ok", "حذف شد.");
      router.refresh();
    }
  }

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap gap-2">
        <button className="chip" aria-pressed={tab === "items"} onClick={() => setTab("items")}>اخبار و گزارش‌ها ({fa(items.length)})</button>
        <button className="chip" aria-pressed={tab === "matches"} onClick={() => setTab("matches")}>مسابقات ({fa(matches.length)})</button>
        <button className="chip" aria-pressed={tab === "leagues"} onClick={() => setTab("leagues")}>لیگ‌ها ({fa(leagues.length)})</button>
      </div>

      {tab === "items" && (
        <div className="grid gap-5">
          <section className="glass-solid grid gap-3 p-5 sm:grid-cols-2">
            <h3 className="m-0 text-base font-extrabold sm:col-span-2">افزودن خبر / گزارش / ویدئو / معرفی بازیکن</h3>
            <input className="input" placeholder="عنوان" value={itemForm.title} onChange={(e) => setItemForm((f) => ({ ...f, title: e.target.value }))} />
            <select className="input" value={itemForm.kind} onChange={(e) => setItemForm((f) => ({ ...f, kind: e.target.value }))}>
              <option value="news">خبر</option><option value="report">گزارش</option><option value="video">ویدئو</option><option value="player">معرفی بازیکن</option><option value="analysis">تحلیل</option>
            </select>
            <input className="input ltr" placeholder="نشانی تصویر مجاز (اختیاری)" value={itemForm.imageUrl} onChange={(e) => setItemForm((f) => ({ ...f, imageUrl: e.target.value }))} />
            <input className="input ltr" placeholder="نشانی ویدئو (اختیاری)" value={itemForm.videoUrl} onChange={(e) => setItemForm((f) => ({ ...f, videoUrl: e.target.value }))} />
            <input className="input sm:col-span-2" placeholder="خلاصه کوتاه" value={itemForm.summary} onChange={(e) => setItemForm((f) => ({ ...f, summary: e.target.value }))} />
            <textarea className="input sm:col-span-2" rows={4} placeholder="متن کامل..." value={itemForm.body} onChange={(e) => setItemForm((f) => ({ ...f, body: e.target.value }))} />
            <input className="input" placeholder="منبع / مجوز تصویر" value={itemForm.licenseNote} onChange={(e) => setItemForm((f) => ({ ...f, licenseNote: e.target.value }))} />
            <button type="button" className="btn btn-primary" onClick={submitItem}><Plus size={16} />ثبت و انتشار</button>
          </section>
          <div className="glass-solid tbl-wrap">
            <table className="tbl"><thead><tr><th>عنوان</th><th>دسته</th><th>تاریخ</th><th>حذف</th></tr></thead><tbody>
              {items.map((it) => (
                <tr key={it.id}><td className="font-bold">{it.title}</td><td>{it.kind}</td><td className="text-xs text-muted">{formatJalali(it.createdAt)}</td><td><button className="btn btn-sm btn-danger" onClick={() => remove("item", it.id)}><Trash2 size={14} /></button></td></tr>
              ))}
            </tbody></table>
          </div>
        </div>
      )}

      {tab === "matches" && (
        <div className="grid gap-5">
          <section className="glass-solid grid gap-3 p-5 sm:grid-cols-3">
            <h3 className="m-0 text-base font-extrabold sm:col-span-3">ثبت مسابقه و نتیجه تأییدشده</h3>
            <input className="input" placeholder="تیم میزبان" value={matchForm.homeTeam} onChange={(e) => setMatchForm((f) => ({ ...f, homeTeam: e.target.value }))} />
            <input className="input" placeholder="تیم مهمان" value={matchForm.awayTeam} onChange={(e) => setMatchForm((f) => ({ ...f, awayTeam: e.target.value }))} />
            <select className="input" value={matchForm.status} onChange={(e) => setMatchForm((f) => ({ ...f, status: e.target.value }))}>
              <option value="scheduled">برنامه‌ریزی‌شده</option><option value="live">در حال برگزاری</option><option value="finished">پایان‌یافته</option><option value="postponed">معوق</option>
            </select>
            <input type="number" className="input" placeholder="گل میزبان" value={matchForm.homeScore} onChange={(e) => setMatchForm((f) => ({ ...f, homeScore: e.target.value }))} />
            <input type="number" className="input" placeholder="گل مهمان" value={matchForm.awayScore} onChange={(e) => setMatchForm((f) => ({ ...f, awayScore: e.target.value }))} />
            <input type="datetime-local" className="input ltr" value={matchForm.matchAt} onChange={(e) => setMatchForm((f) => ({ ...f, matchAt: e.target.value }))} />
            <input className="input" placeholder="ورزشگاه (اختیاری)" value={matchForm.venue} onChange={(e) => setMatchForm((f) => ({ ...f, venue: e.target.value }))} />
            <input className="input" placeholder="منبع نتیجه" value={matchForm.sourceNote} onChange={(e) => setMatchForm((f) => ({ ...f, sourceNote: e.target.value }))} />
            <button type="button" className="btn btn-primary" onClick={submitMatch}><Plus size={16} />ثبت مسابقه</button>
          </section>
          <div className="glass-solid tbl-wrap">
            <table className="tbl"><thead><tr><th>مسابقه</th><th>نتیجه</th><th>وضعیت</th><th>حذف</th></tr></thead><tbody>
              {matches.map((m) => (
                <tr key={m.id}><td className="font-bold">{m.homeTeam} - {m.awayTeam}</td><td className="num">{m.homeScore ?? "—"} : {m.awayScore ?? "—"}</td><td>{m.status}</td><td><button className="btn btn-sm btn-danger" onClick={() => remove("match", m.id)}><Trash2 size={14} /></button></td></tr>
              ))}
            </tbody></table>
          </div>
        </div>
      )}

      {tab === "leagues" && (
        <div className="grid gap-5">
          <section className="glass-solid grid gap-3 p-5 sm:grid-cols-3">
            <h3 className="m-0 text-base font-extrabold sm:col-span-3">افزودن لیگ</h3>
            <input className="input" placeholder="نام لیگ" value={leagueForm.name} onChange={(e) => setLeagueForm((f) => ({ ...f, name: e.target.value }))} />
            <input className="input" placeholder="فصل" value={leagueForm.season} onChange={(e) => setLeagueForm((f) => ({ ...f, season: e.target.value }))} />
            <button type="button" className="btn btn-primary" onClick={submitLeague}><Plus size={16} />ثبت لیگ</button>
          </section>
          <div className="glass-solid tbl-wrap">
            <table className="tbl"><thead><tr><th>نام</th><th>فصل</th><th>حذف</th></tr></thead><tbody>
              {leagues.map((l) => (
                <tr key={l.id}><td className="font-bold">{l.name}</td><td>{l.season}</td><td><button className="btn btn-sm btn-danger" onClick={() => remove("league", l.id)}><Trash2 size={14} /></button></td></tr>
              ))}
            </tbody></table>
          </div>
        </div>
      )}
    </div>
  );
}
