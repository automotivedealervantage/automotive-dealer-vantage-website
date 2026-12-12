import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import { GlobalLoader } from "@/components/loader/GlobalLoader";
import { ServiceWorker } from "@/components/staff/ServiceWorker";
import "./staff.css";

const plexSans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--font-plex-sans", display: "swap" });

/** Employee attendance app (installable PWA). Its own root layout, manifest and service worker. */
export const metadata: Metadata = {
  title: { default: "ADV Attendance", template: "%s | ADV Attendance" },
  description: "Employee attendance: punch in / out, attendance history and salary slips.",
  applicationName: "ADV Attendance",
  manifest: "/staff/manifest.webmanifest",
  robots: { index: false, follow: false },
  icons: { icon: "/staff/icon-192.png", apple: "/staff/icon-192.png" },
  appleWebApp: { capable: true, title: "ADV Attendance", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#0e1e33",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function StaffLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={plexSans.variable}>
      <body>
        <GlobalLoader />
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
