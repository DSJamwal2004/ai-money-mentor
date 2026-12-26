import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { Toaster } from "@/components/toast";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "AI Money Mentor", template: "%s | AI Money Mentor" },
  description: "Track spending, keep budgets, plan goals, and ask a mentor whose figures come from your own records. Made for India.",
};
export const viewport: Viewport = { themeColor: "#0a4450", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: ReactNode }) {
  // The theme comes from a cookie, so the first paint is already right and no inline script is needed.
  const theme = (await cookies()).get("theme")?.value === "dark" ? "dark" : "light";
  return (
    <html lang="en-IN" data-theme={theme}>
      <body>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
