"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import { navLinks } from "@/content/content";
import { siteConfig } from "@/config/site";
import { Icon } from "./Icon";

export function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [current, setCurrent] = useState<string>("#top");

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // the menu entry of the section in the middle of the window
  useEffect(() => {
    const seen = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && setCurrent(`#${e.target.id}`)), { rootMargin: "-45% 0px -50% 0px" });
    for (const l of navLinks) {
      const section = document.querySelector(l.href);
      if (section) seen.observe(section);
    }
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className={`site-header${scrolled ? " is-scrolled" : ""}`}>
      <div className="container header-inner">
        <a href="#top" className="brand" aria-label={`${siteConfig.name} home`}>
          <Image
            src="/brand/adv-logo.webp"
            alt={siteConfig.name}
            width={640}
            height={235}
            priority
            className="brand-logo"
          />
        </a>
        <span className="brand-tag wide-only">DMS</span>

        <nav className="main-nav" aria-label="Main">
          {navLinks.map((link) => (
            <a key={link.href} href={link.href} aria-current={current === link.href ? "true" : undefined}>
              {link.label}
            </a>
          ))}
        </nav>

        <div className="header-actions">
          <a className="btn btn-complaint header-complaint" href="/customer-complaint">
            <Icon name="chat" size={18} />
            <span>
              <span className="wide-only">Customer </span>Complaint
            </span>
          </a>
          {siteConfig.dmsLoginUrl && (
            <a className="btn btn-quiet header-login" href={siteConfig.dmsLoginUrl}>
              <Icon name="login" size={18} />
              Login
            </a>
          )}
          <a className="btn btn-primary header-demo" href="#contact">
            Request a Demo
          </a>
          <button
            type="button"
            className="menu-toggle"
            aria-expanded={open}
            aria-controls="mobile-nav"
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((v) => !v)}
          >
            <Icon name={open ? "close" : "menu"} size={24} />
          </button>
        </div>
      </div>

      <nav id="mobile-nav" className={`mobile-nav${open ? " is-open" : ""}`} aria-label="Mobile">
        {navLinks.map((link) => (
          <a key={link.href} href={link.href} onClick={() => setOpen(false)}>
            {link.label}
          </a>
        ))}
        <a className="btn btn-complaint" href="/customer-complaint">
          <Icon name="chat" size={18} />
          Customer Complaint
        </a>
        {siteConfig.dmsLoginUrl && (
          <a className="btn btn-primary" href={siteConfig.dmsLoginUrl}>
            <Icon name="login" size={18} />
            Login to DMS
          </a>
        )}
      </nav>
    </header>
  );
}
