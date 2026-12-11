import type { Metadata } from "next";
import Link from "@/components/AppLink";
import "./(dms)/globals.css";

export const metadata: Metadata = {
  title: "Page not found | ADV DMS",
  robots: { index: false, follow: false },
};

/** 404 for URLs that match no route (the app has two root layouts: website and DMS). */
export default function GlobalNotFound() {
  return (
    <html lang="en-IN">
      <body>
        <main className="login-panel" style={{ minHeight: "100vh" }}>
          <div className="login-card" style={{ textAlign: "center" }}>
            <h2>Page not found</h2>
            <p className="sub">The page you are looking for does not exist.</p>
            <p style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              <Link className="btn btn-secondary" href="/">
                Home
              </Link>
              <Link className="btn btn-primary" href="/dashboard">
                Go to dashboard
              </Link>
            </p>
          </div>
        </main>
      </body>
    </html>
  );
}
