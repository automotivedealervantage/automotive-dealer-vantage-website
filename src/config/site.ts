/**
 * Site-wide settings. Values come from environment variables so the same
 * code works locally, on Vercel previews and on the live domain.
 * See .env.example for the full list.
 */

function clean(value: string | undefined): string {
  return (value ?? "").trim();
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

const whatsapp = digitsOnly(clean(process.env.NEXT_PUBLIC_CONTACT_WHATSAPP));

export const siteConfig = {
  name: "Automotive Dealer Vantage Management",
  shortName: "ADV DMS",
  tagline: "Complete Dealership Management Solution",
  description:
    "A modular Dealer Management System that brings vehicle records, Warranty, FSC and accident claims, workshop TAT, service follow-up, credit billing, reports and support into one operating view.",
  url: clean(process.env.NEXT_PUBLIC_SITE_URL) || "http://localhost:3000",
  // The DMS runs in this same app; override only if it moves to its own domain.
  dmsLoginUrl: clean(process.env.NEXT_PUBLIC_DMS_LOGIN_URL) || "/login",
  contact: {
    email: clean(process.env.NEXT_PUBLIC_CONTACT_EMAIL),
    phone: clean(process.env.NEXT_PUBLIC_CONTACT_PHONE),
    whatsapp,
    whatsappUrl: whatsapp
      ? `https://wa.me/${whatsapp}?text=${encodeURIComponent(
          "Hello, I would like a demo of Automotive Dealer Vantage Management.",
        )}`
      : "",
  },
} as const;

export const hasContact = Boolean(
  siteConfig.contact.email || siteConfig.contact.phone || siteConfig.contact.whatsapp,
);
