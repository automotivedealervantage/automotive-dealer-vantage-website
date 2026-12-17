import type { Metadata } from "next";
import Image from "next/image";
import { ComplaintPortal } from "@/components/site/ComplaintPortal";
import { Icon } from "@/components/site/Icon";
import { siteConfig } from "@/config/site";
import "./complaint.css";

export const metadata: Metadata = {
  title: "Customer Complaint",
  description: "Register a complaint about your vehicle or track an earlier complaint.",
  alternates: { canonical: "/customer-complaint" },
};

export default async function CustomerComplaintPage({ searchParams }: { searchParams: Promise<{ view?: string | string[] }> }) {
  const { view } = await searchParams;
  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="cmp-header">
        <div className="container header-inner">
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full page load, like the rest of the public site */}
          <a href="/" className="brand" aria-label={`${siteConfig.name} home`}>
            <Image src="/brand/adv-logo.webp" alt={siteConfig.name} width={640} height={235} priority className="brand-logo" />
          </a>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="cmp-home" href="/">
            <Icon name="arrowRight" size={16} style={{ transform: "rotate(180deg)" }} />
            Home
          </a>
        </div>
      </header>
      <main id="main" className="cmp-main">
        <div className="cmp-wrap">
          <h1>Customer complaint</h1>
          <p className="cmp-lead">Tell us about a problem with your vehicle or service, or check a complaint you already made.</p>
          <ComplaintPortal initial={view === "track" ? "track" : view === "create" ? "create" : ""} />
        </div>
      </main>
    </>
  );
}
