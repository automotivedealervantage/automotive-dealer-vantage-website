import Image from "next/image";
import { DashboardPreview } from "@/components/site/DashboardPreview";
import { Header } from "@/components/site/Header";
import { Icon } from "@/components/site/Icon";
import { ModulesExplorer } from "@/components/site/ModulesExplorer";
import { hasContact, siteConfig } from "@/config/site";
import {
  areas,
  benefits,
  branchSetup,
  claimLifecycle,
  heroPoints,
  navLinks,
  roles,
  vehicleJourney,
} from "@/content/content";

export default function HomePage() {
  const { contact, dmsLoginUrl } = siteConfig;

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header />

      <main id="main">
        {/* HERO */}
        <section id="top" className="hero">
          <div className="hero-glow" aria-hidden="true" />
          <div className="container hero-inner">
            <div className="hero-copy">
              <p className="eyebrow eyebrow-light">
                <span className="eyebrow-line" aria-hidden="true" />
                Manage · Track · Analyze · Grow
              </p>
              <h1>
                Complete Dealership
                <span className="hero-accent"> Management Solution</span>
              </h1>
              <p className="hero-lead">
                Manage dealership operations with clear controls for claims, service tracking, TAT
                management, financials and reporting, all from one secure platform.
              </p>
              <div className="hero-actions">
                <a className="btn btn-primary btn-lg" href="#contact">
                  Request a demo
                  <Icon name="arrowRight" size={18} />
                </a>
                {dmsLoginUrl ? (
                  <a className="btn btn-outline-light btn-lg" href={dmsLoginUrl}>
                    <Icon name="login" size={18} />
                    Login to DMS
                  </a>
                ) : (
                  <a className="btn btn-outline-light btn-lg" href="#modules">
                    Explore modules
                  </a>
                )}
                <a className="btn btn-outline-light btn-lg" href="/customer-complaint">
                  <Icon name="chat" size={18} />
                  Customer complaint
                </a>
              </div>
              <ul className="hero-points">
                {heroPoints.map((p) => (
                  <li key={p}>
                    <Icon name="check" size={16} />
                    {p}
                  </li>
                ))}
              </ul>
            </div>
            <div className="hero-visual">
              <DashboardPreview />
            </div>
          </div>
        </section>

        {/* PLATFORM OVERVIEW */}
        <section id="platform" className="section">
          <div className="container">
            <header className="section-head">
              <p className="eyebrow">Platform overview</p>
              <h2>One platform. Connected dealership workflows.</h2>
              <p>
                A modular DMS that brings vehicle records, claims, workshop activity, billing and
                support into one operating view.
              </p>
            </header>
            <div className="area-grid">
              {areas.map((a) => (
                <article key={a.id} className={`area-card accent-${a.accent}`}>
                  <div className="area-card-top">
                    <span className="area-icon">
                      <Icon name={a.icon} size={22} />
                    </span>
                    <span className="area-number">{a.number}</span>
                  </div>
                  <h3>{a.title}</h3>
                  <p>{a.summary}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* MODULES */}
        <section id="modules" className="section section-tint">
          <div className="container">
            <header className="section-head">
              <p className="eyebrow">Modules & functions</p>
              <h2>Everything a dealership runs on, module by module</h2>
              <p>
                Pick an area to see its modules. Every register supports search, filters and Excel
                export.
              </p>
            </header>
            <ModulesExplorer />
          </div>
        </section>

        {/* WORKFLOW */}
        <section id="workflow" className="section">
          <div className="container">
            <header className="section-head">
              <p className="eyebrow">Connected workflows</p>
              <h2>Follow the vehicle journey and the claim lifecycle</h2>
              <p>Different modules connect the day-to-day activities dealership teams manage.</p>
            </header>

            <div className="flow-block">
              <h3 className="flow-title">Vehicle & after-sales journey</h3>
              <ol className="flow flow-blue">
                {vehicleJourney.map((s, i) => (
                  <li key={s.title}>
                    <span className="flow-step">{String(i + 1).padStart(2, "0")}</span>
                    <strong>{s.title}</strong>
                    <span>{s.text}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="flow-block">
              <h3 className="flow-title">Claim, credit & communication flow</h3>
              <ol className="flow flow-green">
                {claimLifecycle.map((s, i) => (
                  <li key={s.title}>
                    <span className="flow-step">{String(i + 1).padStart(2, "0")}</span>
                    <strong>{s.title}</strong>
                    <span>{s.text}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* ROLES & ACCESS */}
        <section id="access" className="section section-dark">
          <div className="container">
            <header className="section-head section-head-light">
              <p className="eyebrow eyebrow-light">Roles & access</p>
              <h2>Role-based login for controlled dealership access</h2>
              <p>
                A structured dealer-to-branch hierarchy keeps every user&apos;s data and working view
                aligned to their role.
              </p>
            </header>

            <div className="role-grid">
              {roles.map((r) => (
                <article key={r.title} className={`role-card accent-${r.accent}`}>
                  <span className="role-icon">
                    <Icon name={r.icon} size={24} />
                  </span>
                  <h3>{r.title}</h3>
                  <p className="role-scope">{r.scope}</p>
                  <ul className="check-list check-list-light">
                    {r.points.map((p) => (
                      <li key={p}>
                        <Icon name="check" size={16} />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>

            <div className="hierarchy-wrap">
              <div className="hierarchy" aria-label="Access hierarchy">
                <div className="h-node h-root">
                  <Icon name="crown" size={18} />
                  Super Admin <small>All dealers</small>
                </div>
                <div className="h-level">
                  {["Dealer A", "Dealer B"].map((d) => (
                    <div key={d} className="h-group">
                      <div className="h-node h-dealer">
                        <Icon name="building" size={18} />
                        {d} <small>Multiple branches</small>
                      </div>
                      <div className="h-branches">
                        <span className="h-node h-branch">
                          <Icon name="pin" size={16} />
                          Branch 01
                        </span>
                        <span className="h-node h-branch">
                          <Icon name="pin" size={16} />
                          Branch 02
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="setup-card">
                <h3>Branch setup & administration</h3>
                <ul className="setup-list">
                  {branchSetup.map((b) => (
                    <li key={b.title}>
                      <span className="setup-check">
                        <Icon name="check" size={14} />
                      </span>
                      <div>
                        <strong>{b.title}</strong>
                        <span>{b.text}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* BENEFITS */}
        <section className="section">
          <div className="container">
            <header className="section-head">
              <p className="eyebrow">Why dealerships choose it</p>
              <h2>More control across the dealership. More clarity for every team.</h2>
              <p>
                A practical DMS workspace for vehicle operations, claims, service, TAT, credit
                billing, reporting and support.
              </p>
            </header>
            <div className="benefit-grid">
              {benefits.map((b) => (
                <article key={b.title} className="benefit-card">
                  <span className="benefit-icon">
                    <Icon name={b.icon} size={22} />
                  </span>
                  <div>
                    <h3>{b.title}</h3>
                    <p>{b.text}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* CONTACT */}
        <section id="contact" className="section section-cta">
          <div className="container cta-inner">
            <div className="cta-copy">
              <p className="eyebrow eyebrow-light">Get started</p>
              <h2>Let&apos;s discuss how the platform can support your dealership operations.</h2>
              <p>
                See the DMS with your own dealership workflow: claims, service follow-up, TAT and
                credit billing in one place.
              </p>
            </div>
            <div className="cta-actions">
              {hasContact ? (
                <ul className="contact-list">
                  {contact.whatsappUrl && (
                    <li>
                      <a href={contact.whatsappUrl} target="_blank" rel="noopener noreferrer">
                        <Icon name="chat" size={20} />
                        <span>
                          <small>WhatsApp</small>
                          Chat with us
                        </span>
                      </a>
                    </li>
                  )}
                  {contact.phone && (
                    <li>
                      <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}>
                        <Icon name="phone" size={20} />
                        <span>
                          <small>Call</small>
                          {contact.phone}
                        </span>
                      </a>
                    </li>
                  )}
                  {contact.email && (
                    <li>
                      <a
                        href={`mailto:${contact.email}?subject=${encodeURIComponent(
                          "Demo request: Automotive Dealer Vantage Management",
                        )}`}
                      >
                        <Icon name="mail" size={20} />
                        <span>
                          <small>Email</small>
                          {contact.email}
                        </span>
                      </a>
                    </li>
                  )}
                </ul>
              ) : (
                <p className="cta-note">
                  Contact your Automotive Dealer Vantage representative to arrange a demo.
                </p>
              )}
              {dmsLoginUrl && (
                <a className="btn btn-light btn-lg" href={dmsLoginUrl}>
                  <Icon name="login" size={18} />
                  Existing user? Login
                </a>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="container footer-inner">
          <div className="footer-brand">
            <Image src="/brand/adv-logo.webp" alt={siteConfig.name} width={640} height={235} className="footer-logo" />
            <p>{siteConfig.description}</p>
          </div>
          <nav className="footer-nav" aria-label="Footer">
            {navLinks.map((l) => (
              <a key={l.href} href={l.href}>
                {l.label}
              </a>
            ))}
            {dmsLoginUrl && <a href={dmsLoginUrl}>Login</a>}
          </nav>
        </div>
        <div className="container footer-bottom">
          <span>
            © {new Date().getFullYear()} {siteConfig.name}. All rights reserved.
          </span>
        </div>
      </footer>
    </>
  );
}
