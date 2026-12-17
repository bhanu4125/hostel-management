import type { Metadata } from "next";
import type { ReactNode } from "react";
import { I18nProvider } from "@/components/layout/I18nProvider";
import { PwaRegister } from "@/components/layout/PwaRegister";
import { QueryProvider } from "@/components/providers/QueryProvider";
import { THEME_INIT_SCRIPT } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hostel Management System",
  description: "Warm, editorial operations for hostel residency, mess, fees and complaints.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-surface text-ink">
        <PwaRegister />
        <I18nProvider>
          <QueryProvider>{children}</QueryProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
