import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import "./globals.css";
import Header from "@/components/Header";
import Snowfall from "@/components/Snowfall";
import DeletedNotice from "@/components/DeletedNotice";
import WhatsNew from "@/components/WhatsNew";
import { I18nProvider } from "@/lib/i18n/client";
import { getLocale } from "@/lib/i18n/server";
import { preload } from "react-dom";
import { FirstPoseProvider } from "@/components/MascotLoader";
import { MASCOT_POSES, randomPose } from "@/lib/mascot";
import { isWinterSeason } from "@/lib/season";

const appFont = Nunito({
  variable: "--font-app",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Quadricount",
  description: "Split expenses with friends and groups",
  appleWebApp: { capable: true, title: "Quadricount", statusBarStyle: "default" },
};

// viewport-fit=cover + safe-area padding (Header) keep the layout stable in the iPhone app
export const viewport: Viewport = { viewportFit: "cover" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  // fetch the loading-screen mascot early so it shows instantly later
  for (const { src } of MASCOT_POSES) preload(src, { as: "image", fetchPriority: "low" });
  // "winter" lets globals.css theme the whole app (colours, mountains, snowy buttons)
  const winter = isWinterSeason();
  return (
    <html lang={locale} className={`${appFont.variable} ${winter ? "winter " : ""}h-full antialiased`}>
      <body className="flex min-h-full flex-col bg-bg text-ink">
        <I18nProvider locale={locale}>
          {winter && <Snowfall />}
          <Header />
          {/* one loading scene per page load, shared by every loader on it */}
          <FirstPoseProvider pose={randomPose()}>
            <div className="flex flex-1 flex-col">{children}</div>
          </FirstPoseProvider>
          <WhatsNew />
          {/* on top of it: this one needs an answer */}
          <DeletedNotice />
        </I18nProvider>
      </body>
    </html>
  );
}
