"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogOut, Shield, Upload } from "lucide-react";
import { formatJalali } from "@/lib/jalali";
import { useToast } from "./Toast";

type SessionRow = { id: string; current: boolean; createdAt: string; expiresAt: string };

type Props = {
  name: string;
  grade: string;
  bio: string;
  avatarUrl: string;
  coverUrl: string;
  visible: boolean;
  privacy: { showBio?: boolean; showBadges?: boolean; showExams?: boolean; showGrade?: boolean };
  sessions: SessionRow[];
};

export function ProfileForm({ name, grade, bio: initBio, avatarUrl: initAvatar, coverUrl: initCover, visible, privacy: initPrivacy, sessions: initSessions }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [vis, setVis] = useState(visible);
  const [bio, setBio] = useState(initBio);
  const [avatarUrl, setAvatarUrl] = useState(initAvatar);
  const [coverUrl, setCoverUrl] = useState(initCover);
  const [privacy, setPrivacy] = useState({
    showBio: initPrivacy.showBio ?? true,
    showBadges: initPrivacy.showBadges ?? true,
    showExams: initPrivacy.showExams ?? false,
    showGrade: initPrivacy.showGrade ?? true,
  });
  const [sessions, setSessions] = useState(initSessions);
  const [busy, setBusy] = useState(false);

  async function uploadImg(file: File, setter: (u: string) => void) {
    const fd = new FormData();
    fd.append("file", file);
    const r = await fetch("/api/files", { method: "POST", body: fd });
    const j = await r.json().catch(() => ({}));
    if (r.ok) {
      setter(j.url);
      toast("ok", "تصویر بارگذاری شد؛ دکمه ذخیره را بزنید.");
    } else toast("error", j.error ?? "خطا در آپلود");
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const body: Record<string, unknown> = {
      name: fd.get("name"),
      bio,
      avatarUrl: avatarUrl || null,
      coverUrl: coverUrl || null,
      leaderboardVisible: vis,
      privacy,
    };
    if (fd.get("newPassword")) {
      body.newPassword = fd.get("newPassword");
      body.currentPassword = fd.get("currentPassword");
    }
    setBusy(true);
    try {
      const r = await fetch("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return toast("error", j.error ?? "خطا");
      toast("ok", "پروفایل ذخیره شد.");
      router.refresh();
    } catch {
      toast("error", "خطا در برقراری ارتباط");
    } finally {
      setBusy(false);
    }
  }

  async function revokeOthers() {
    try {
      const r = await fetch("/api/profile/sessions", { method: "DELETE" });
      if (r.ok) {
        setSessions((s) => s.filter((x) => x.current));
        toast("ok", "همه نشست‌های دیگر بسته شدند.");
      }
    } catch {
      toast("error", "خطا در برقراری ارتباط");
    }
  }

  return (
    <div className="grid gap-6">
      {/* Public Profile Preview */}
      <section className="glass-solid overflow-hidden">
        <div className="h-28 bg-gradient-to-l from-[#1d4ed8] to-[#12b5a6]">
          {coverUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={coverUrl} alt="" className="h-full w-full object-cover" />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-4 p-5">
          <div className="-mt-12 grid h-20 w-20 place-items-center overflow-hidden rounded-2xl border-4 border-[var(--glass-solid)] bg-[var(--brand)] text-2xl font-extrabold text-white shadow-md">
            {avatarUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={avatarUrl} alt={name} className="h-full w-full object-cover" />
            ) : (
              name.trim().slice(0, 1)
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="font-extrabold">{name} {privacy.showGrade && <span className="badge badge-info ms-1">پایه {grade}</span>}</div>
            {privacy.showBio && bio && <p className="m-0 mt-1 text-xs text-muted">{bio}</p>}
          </div>
          <span className="badge">پیش‌نمایش پروفایل عمومی</span>
        </div>
      </section>

      <form onSubmit={submit} className="glass-solid grid gap-4 p-6">
        <div><label className="label" htmlFor="pn">نام نمایشی</label><input id="pn" name="name" className="input" defaultValue={name} required minLength={2} /></div>
        <div><label className="label" htmlFor="pb">معرفی کوتاه</label><textarea id="pb" className="input" rows={2} value={bio} onChange={(e) => setBio(e.target.value)} placeholder="درباره خودتان..." /></div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-end gap-2">
            <div className="flex-1"><label className="label">تصویر پروفایل</label><input className="input ltr" value={avatarUrl} onChange={(e) => setAvatarUrl(e.target.value)} placeholder="https://..." /></div>
            <label className="btn btn-sm cursor-pointer"><Upload size={14} /><input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadImg(f, setAvatarUrl); }} /></label>
          </div>
          <div className="flex items-end gap-2">
            <div className="flex-1"><label className="label">تصویر کاور</label><input className="input ltr" value={coverUrl} onChange={(e) => setCoverUrl(e.target.value)} placeholder="https://..." /></div>
            <label className="btn btn-sm cursor-pointer"><Upload size={14} /><input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadImg(f, setCoverUrl); }} /></label>
          </div>
        </div>

        <hr className="w-full border-[var(--glass-border)]" />
        <div className="text-sm font-bold">تنظیمات حریم خصوصی</div>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={vis} onChange={(e) => setVis(e.target.checked)} />نمایش در جدول رتبه‌بندی</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={privacy.showBio} onChange={(e) => setPrivacy((p) => ({ ...p, showBio: e.target.checked }))} />نمایش معرفی کوتاه</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={privacy.showGrade} onChange={(e) => setPrivacy((p) => ({ ...p, showGrade: e.target.checked }))} />نمایش پایه تحصیلی</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={privacy.showBadges} onChange={(e) => setPrivacy((p) => ({ ...p, showBadges: e.target.checked }))} />نمایش نشان‌های آموزشی</label>
        </div>

        <hr className="w-full border-[var(--glass-border)]" />
        <div className="text-sm font-bold">تغییر رمز عبور (اختیاری)</div>
        <div><label className="label" htmlFor="cp">رمز فعلی</label><input id="cp" name="currentPassword" type="password" dir="ltr" className="input ltr text-left" autoComplete="current-password" /></div>
        <div><label className="label" htmlFor="np">رمز جدید</label><input id="np" name="newPassword" type="password" dir="ltr" className="input ltr text-left" autoComplete="new-password" /></div>
        <button className="btn btn-primary w-fit" disabled={busy}>{busy && <Loader2 size={17} className="spin" />}ذخیره تغییرات</button>
      </form>

      {/* Appearance */}
      <section className="glass-solid grid gap-3 p-6">
        <div className="font-extrabold text-sm">تنظیمات ظاهری</div>
        <p className="m-0 text-xs text-muted">حالت تاریک به‌عنوان طراحی اصلی نمره‌ساز پیشنهاد می‌شود.</p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              document.documentElement.dataset.theme = "dark";
              localStorage.setItem("nm-theme", "dark");
              toast("ok", "حالت تاریک فعال شد.");
            }}
          >
            حالت تاریک (اصلی)
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              document.documentElement.dataset.theme = "light";
              localStorage.setItem("nm-theme", "light");
              toast("ok", "حالت روشن فعال شد.");
            }}
          >
            حالت روشن
          </button>
        </div>
      </section>

      {/* Active Sessions */}
      <section className="glass-solid grid gap-3 p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-extrabold"><Shield size={17} className="text-brand2" />نشست‌های فعال ({sessions.length.toLocaleString("fa-IR")})</div>
          {sessions.length > 1 && (
            <button type="button" className="btn btn-sm btn-danger" onClick={revokeOthers}><LogOut size={14} />خروج از سایر دستگاه‌ها</button>
          )}
        </div>
        <div className="grid gap-2 text-xs">
          {sessions.map((s) => (
            <div key={s.id} className="glass-2 flex items-center justify-between p-3">
              <span>ورود: {formatJalali(s.createdAt, true)}</span>
              {s.current ? <span className="badge badge-ok">نشست فعلی</span> : <span className="text-muted">انقضا: {formatJalali(s.expiresAt)}</span>}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
