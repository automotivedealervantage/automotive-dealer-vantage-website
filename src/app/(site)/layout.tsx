import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans } from "next/font/google";
import { siteConfig } from "@/config/site";
import { NavProgress } from "@/components/site/NavProgress";
import "./site.css";

const font = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--font-plex-sans",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: `${siteConfig.name} | Dealership Management System`,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  keywords: [
    "dealer management system",
    "DMS",
    "two-wheeler dealership software",
    "warranty claims",
    "FSC claims",
    "accident claims",
    "service tracker",
    "TAT management",
    "credit bills",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: siteConfig.name,
    title: `${siteConfig.name} | ${siteConfig.tagline}`,
    description: siteConfig.description,
    images: [{ url: "/brand/adv-logo.png", width: 640, height: 235, alt: siteConfig.name }],
  },
  twitter: {
    card: "summary",
    title: siteConfig.name,
    description: siteConfig.description,
    images: ["/brand/adv-logo.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#ffffff",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={font.variable}>
      <body>
        <NavProgress />
        {children}
      </body>
    </html>
  );
}
