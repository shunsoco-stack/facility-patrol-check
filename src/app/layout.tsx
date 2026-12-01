import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { AppFrame } from "@/components/app-frame";
import { PatrolProvider } from "@/components/patrol-provider";
import "./globals.css";
import "./frame.css";
import "./forms.css";
import "./dashboard.css";

export const metadata: Metadata = {
  title: {
    default: "事務所の巡回点検チェック",
    template: "%s | 事務所の巡回点検チェック",
  },
  description: "事務所内の巡回点検と、見つかった異常の是正を記録するデモです。",
};

export const viewport: Viewport = {
  themeColor: "#174839",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja">
      <body>
        <PatrolProvider>
          <AppFrame>{children}</AppFrame>
        </PatrolProvider>
      </body>
    </html>
  );
}
