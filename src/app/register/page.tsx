import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { AuthForm } from "@/components/AuthForm";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";

export const dynamic = "force-dynamic";
export const metadata = { title: "ساخت حساب جدید" };

export default async function RegisterPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <main id="main-content" className="relative flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="fixed end-4 top-4 z-20"><ThemeToggle /></div>
      <div className="fade-up my-auto w-full max-w-md">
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
