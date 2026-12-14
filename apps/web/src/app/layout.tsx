import type { Metadata } from "next";
import type { ReactNode } from "react";
import { QueryProvider } from "@/components/providers/QueryProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Hostel Management System",
  description: "Warm, editorial operations for hostel residency, mess, fees and complaints.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-surface text-ink">
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
