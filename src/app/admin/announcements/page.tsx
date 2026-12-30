import Link from "next/link";
import { asc, desc } from "drizzle-orm";
import { Plus } from "lucide-react";
import { db } from "@/db";
import { announcements } from "@/db/schema";
import { requireAdminPage } from "@/lib/auth";
import { ensureUpgradedSchema } from "@/lib/migrate";
import { formatJalali } from "@/lib/jalali";
import { ActionButton } from "@/components/SimpleActions";
import { Empty, PageHeader, StatusBadge } from "@/components/ui";

export const metadata = { title: "مدیریت اطلاعیه‌ها" };

const AUDIENCE_FA: Record<string, string> = { all: "همه", students: "دانش‌آموزان", staff: "مدیران" };

export default async function AdminAnnouncementsPage() {
  await requireAdminPage("announcements");
  await ensureUpgradedSchema();
  const rows = await db
    .select()
    .from(announcements)
    .orderBy(asc(announcements.sortOrder), desc(announcements.createdAt))
    .limit(200);

  return (
    <>
      <PageHeader
        title="مدیریت اطلاعیه‌ها"
        subtitle="ساخت اطلاعیه‌های دیجیتال A4 با صفحه‌ساز حرفه‌ای — هیچ فیلدی اجباری نیست"
        actions={
          <Link href="/admin/announcements/new" className="btn btn-primary !min-h-[46px] !px-5">
            <Plus size={18} />
            افزودن اطلاعیه جدید
          </Link>
        }
      />

      {rows.length === 0 ? (
        <Empty title="هنوز اطلاعیه‌ای نساخته‌اید" text="با دکمه «+ افزودن اطلاعیه جدید» اولین اطلاعیه را بسازید." />
      ) : (
        <div className="glass-solid tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>ترتیب</th>
                <th>عنوان / جلد</th>
                <th>وضعیت</th>
                <th>مخاطب</th>
                <th>تاریخ</th>
                <th>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.id}>
                  <td className="num">{a.sortOrder}</td>
                  <td>
                    <div className="flex items-center gap-3">
                      {(a.coverImageUrl || a.imageUrl) && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={a.coverImageUrl || a.imageUrl || ""} alt="" className="h-12 w-9 rounded border object-cover" />
                      )}
                      <div>
                        <div className="font-bold">{a.title || <span className="text-faint">(بدون عنوان)</span>}</div>
                        {a.pinned && <span className="badge badge-warn mt-1">ویژه</span>}
                        {a.showOnDashboard && <span className="badge badge-info ms-1 mt-1">اسلایدر داشبورد</span>}
                        {!a.active && <span className="badge badge-danger ms-1 mt-1">غیرفعال</span>}
                      </div>
                    </div>
                  </td>
                  <td><StatusBadge status={a.status} /></td>
                  <td>{AUDIENCE_FA[a.audience] ?? a.audience}</td>
                  <td className="text-xs text-muted">{formatJalali(a.createdAt)}</td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      <Link href={`/admin/announcements/${a.id}`} className="btn btn-sm btn-primary">ویرایش</Link>
                      <Link href={`/announcements/${a.id}`} className="btn btn-sm">مشاهده</Link>
                      <ActionButton
                        className="btn btn-sm btn-danger"
                        url={`/api/admin/announcements/${a.id}`}
                        method="DELETE"
                        label="حذف"
                        confirmText="این اطلاعیه حذف شود؟"
                        successText="حذف شد."
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
