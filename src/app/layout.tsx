import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/vazirmatn";
import "./globals.css";
import { ToastProvider } from "@/components/Toast";
import { Ambient } from "@/components/Ambient";

export const metadata: Metadata = {
  metadataBase: new URL("https://nomresaz.cv"),
  title: { default: "نمره‌ساز — پلتفرم هوشمند آموزشی پایه نهم", template: "%s | نمره‌ساز" },
  description: "پلتفرم آموزشی هوشمند پایه نهم: درس‌خانه تعاملی، آزمون آنلاین با تحلیل دقیق، برنامه‌ریز مطالعاتی، کتابخانه منابع، تکالیف، معلم هوشمند و رتبه‌بندی.",
  keywords: ["نمره‌ساز", "آموزش پایه نهم", "آزمون آنلاین", "درس‌خانه", "برنامه‌ریز مطالعاتی", "کتابخانه درسی", "نکته‌نامه"],
  alternates: { canonical: "/" },
  icons: { icon: "/api/logo", apple: "/api/logo" },
  openGraph: {
    type: "website",
    locale: "fa_IR",
    url: "https://nomresaz.cv",
    siteName: "نمره‌ساز",
    title: "نمره‌ساز — پلتفرم هوشمند آموزشی پایه نهم",
    description: "درس‌خانه، آزمون آنلاین، تکالیف، برنامه‌ریز مطالعاتی، کتابخانه و معلم هوشمند در یک محیط فارسی و سریع.",
  },
  twitter: {
    card: "summary_large_image",
    title: "نمره‌ساز — پلتفرم هوشمند آموزشی پایه نهم",
    description: "درس‌خانه، آزمون آنلاین، تکالیف، برنامه‌ریز مطالعاتی و کتابخانه منابع پایه نهم.",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#060913" },
    { media: "(prefers-color-scheme: light)", color: "#ecf2fc" },
  ],
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

// Dark-first default; honors explicit user override in localStorage.
const themeScript = `try{var t=localStorage.getItem('nm-theme');document.documentElement.dataset.theme=(t==='light'?'light':'dark')}catch(e){}`;

const jsonLd = JSON.stringify({
  "@context": "https://schema.org",
  "@type": "EducationalOrganization",
  name: "نمره‌ساز",
  url: "https://nomresaz.cv",
  description: "پلتفرم هوشمند آموزشی پایه نهم",
  inLanguage: "fa",
});

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fa" dir="rtl" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      </head>
      <body suppressHydrationWarning>
        <a href="#main-content" className="skip-link">رفتن به محتوای اصلی</a>
        <Ambient />
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
