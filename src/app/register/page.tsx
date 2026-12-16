import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { AuthForm } from "@/components/AuthForm";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";

export const dynamic = "force-dynamic";
export const metadata = { title: "ساخت حساب جدید" };

export default async function RegisterPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <main id="main-content" className="relative flex min-h-dvh flex-col px-4 py-6">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between">
        <Link href="/" className="btn btn-sm">
          <ArrowRight size={15} />
          صفحه اصلی
        </Link>
        <div className="glass-2 rounded-xl p-0.5"><ThemeToggle /></div>
      </header>
      <div className="fade-up my-auto mx-auto w-full max-w-md py-6">
        <Link href="/" className="mb-6 flex justify-center"><Logo /></Link>
        <div className="glass-float p-6 sm:p-8">
          <h1 className="m-0 text-2xl font-extrabold">ساخت حساب جدید</h1>
          <p className="mb-6 mt-1.5 text-sm text-muted">در چند ثانیه عضو پلتفرم آموزشی نمره‌ساز شو.</p>
          <AuthForm mode="register" />
        </div>
        <p className="mt-4 flex items-center justify-center gap-2 text-xs text-faint">
          <ShieldCheck size={15} className="text-ok" />
          اطلاعات حساب شما محرمانه و تحت حفاظت است.
        </p>
      </div>
    </main>
  );
}
