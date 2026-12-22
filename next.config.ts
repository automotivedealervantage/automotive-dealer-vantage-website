import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production";

// Strict Content Security Policy. Next.js needs 'unsafe-inline' for its
// inline bootstrap scripts unless nonces are used; eval only in development.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // private photos are shown through short-lived signed links (Cloudinary: only files from before Firebase Storage)
  "img-src 'self' data: blob: https://storage.googleapis.com https://res.cloudinary.com https://api.cloudinary.com",
  "font-src 'self' data:",
  // browser uploads go straight to Firebase Storage with a one-time address from our server
  "connect-src 'self' https://storage.googleapis.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Location and camera may be asked for on our own pages only (attendance punch, branch QR). They must be allowed on every
  // page: the browser keeps the policy of the first page opened while the user moves around inside the app.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Dev only: also allow http://127.0.0.1:3000.
  allowedDevOrigins: ["127.0.0.1"],
  reactStrictMode: true,
  // the letter PDFs read the logo from disk
  outputFileTracingIncludes: { "/api/warranty-rejections/[kind]": ["./public/brand/tvs-logo.png"] },
  serverExternalPackages: ["exceljs", "bcryptjs", "pdf-lib"],
  images: {
    formats: ["image/avif", "image/webp"],
  },
  experimental: {
    // Two root layouts (public website + DMS), so 404s for unknown URLs come from app/global-not-found.tsx.
    globalNotFound: true,
    serverActions: {
      bodySizeLimit: "4.5mb",
    },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // the claim paper reader runs WebAssembly in a worker; a worker follows the policy of its own file, so the pages stay strict
      { source: "/ocr/:path*", headers: [{ key: "Content-Security-Policy", value: csp.replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'") }] },
    ];
  },
};

export default nextConfig;
