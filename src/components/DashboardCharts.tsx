"use client";
import { useState } from "react";
import { BarChart3, BookOpen, TrendingUp } from "lucide-react";
import { BarChart, Empty, HorizontalBarChart, TrendChart } from "./ui";
import { fa } from "@/lib/jalali";

type Props = {
  trend: { label: string; value: number }[];
  subjects: { label: string; value: number; hint?: string }[];
  activity: { label: string; value: number }[];
  avgScore: number | null;
  weeklyMinutes: number;
};

export function DashboardCharts({ trend, subjects, activity, avgScore, weeklyMinutes }: Props) {
  const [tab, setTab] = useState<"trend" | "subjects" | "activity">(
    trend.length > 0 ? "trend" : subjects.length > 0 ? "subjects" : "activity",
  );

  return (
    <section className="glass p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="m-0 text-base font-extrabold sm:text-lg">تحلیل پیشرفت تحصیلی</h2>
          <p className="m-0 mt-0.5 text-xs text-muted">
            {avgScore !== null ? `میانگین آزمون‌های تصحیح‌شده: ${fa(avgScore)}٪` : "بر پایه فعالیت‌های واقعی ثبت‌شده"}
            {weeklyMinutes > 0 ? ` — ${fa(weeklyMinutes)} دقیقه مطالعه در ۷ روز اخیر` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-1" role="tablist" aria-label="نمای نمودار">
          {[
            { id: "trend" as const, label: "روند آزمون", icon: TrendingUp },
            { id: "subjects" as const, label: "درس‌ها", icon: BookOpen },
            { id: "activity" as const, label: "فعالیت ۷ روز", icon: BarChart3 },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className="chip !min-h-[32px] !px-3 !text-xs"
              >
                <Icon size={13} />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {tab === "trend" && (
        trend.length === 0 ? (
          <Empty title="هنوز آزمون تصحیح‌شده‌ای نیست" text="پس از شرکت در اولین آزمون، روند پیشرفت نمراتت اینجا رسم می‌شود." />
        ) : (
          <TrendChart points={trend} />
        )
      )}

      {tab === "subjects" && (
        subjects.length === 0 ? (
          <Empty title="داده‌ای برای مقایسه درس‌ها نیست" text="با شرکت در آزمون‌های درس‌های مختلف، درصد تسلط هر درس نمایش داده می‌شود." />
        ) : (
          <HorizontalBarChart
            data={subjects.map((s) => ({
              ...s,
              tone: s.value >= 80 ? "ok" : s.value >= 60 ? "brand" : "warn",
            }))}
          />
        )
      )}

      {tab === "activity" && (
        activity.every((a) => a.value === 0) ? (
          <Empty title="فعالیتی در ۷ روز گذشته ثبت نشده" text="مطالعه در برنامه‌ریز، انجام تکلیف یا شرکت در آزمون اینجا ثبت می‌شود." />
        ) : (
          <BarChart data={activity} unit="فعالیت" />
        )
      )}
    </section>
  );
}
