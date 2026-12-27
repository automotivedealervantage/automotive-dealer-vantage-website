import Image from "next/image";
import { Header } from "@/components/site/Header";
import { Icon } from "@/components/site/Icon";
import { ModulesExplorer } from "@/components/site/ModulesExplorer";
import { ScreenTour } from "@/components/site/ScreenTour";
import { hasContact, siteConfig } from "@/config/site";
import {
  benefits,
  branchSetup,
  flowPoints,
  flows,
  heroAreas,
  heroPoints,
  navLinks,
  ownerPage,
  roles,
  staffApp,
} from "@/content/content";
import dashboard from "@/assets/screens/dashboard.webp";
import employeeApp from "@/assets/screens/employee-app.webp";
import complaintPage from "@/assets/screens/complaint-page.webp";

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
          <div className="container hero-inner">
            <div className="hero-copy">
              <p className="hero-tag">ADV DMS – Dealership Management System</p>
              <h1>
                Complete Dealership <span>Management Solution</span>
              </h1>
              <p className="hero-lead">
                Claims, service tracking, workshop TAT, billing and reports for every branch, in one
                secure system.
              </p>
              <div className="hero-actions">
                <a className="btn btn-primary btn-lg" href="#contact">
                  <Icon name="monitor" size={20} />
                  Request a Demo
                </a>
                {dmsLoginUrl && (
                  <a className="btn btn-outline-light btn-lg" href={dmsLoginUrl}>
                    <Icon name="login" size={20} />
                    Login to DMS
                  </a>
                )}
                <a className="btn btn-complaint btn-complaint-dark btn-lg" href="/customer-complaint">
                  <Icon name="chat" size={20} />
                  Customer Complaint
                </a>
              </div>
              <p className="hero-owner">
                <Icon name="car" size={24} />
                <span>
                  <b>Vehicle owner?</b> No login needed. Create or track your complaint.
                </span>
              </p>
            </div>
            <div className="laptop">
              <Image
                src={dashboard}
                alt="DMS dashboard with follow-ups, stock, claims and service counts for all branches"
                className="laptop-screen"
                sizes="(max-width: 1160px) 90vw, 46vw"
                placeholder="blur"
                preload
              />
            </div>
          </div>
        </section>
        <div className="hero-below">
          <div className="container">
            <ul className="area-card">
              {heroAreas.map((a) => (
                <li key={a.title}>
                  <span className="area-icon">
                    <Icon name={a.icon} size={30} />
                  </span>
                  <strong>{a.title}</strong>
                  <span className="area-parts">
                    {a.parts.map((t) => (
                      <span key={t}>{t}</span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
            <ul className="hero-points">
              {heroPoints.map((t) => (
                <li key={t}>
                  <span>
                    <Icon name="check" size={16} strokeWidth={2.6} />
                  </span>
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* SCREENS */}
        <section id="screens" className="section section-screens">
          <div className="container">
            <header className="section-head">
              <p className="eyebrow">
                <Icon name="monitor" size={22} />
                Product Screens
              </p>
              <h2>
                The screens your <span>team works in every day</span>
              </h2>
              <p>Real screens of the DMS, filled with sample data from key modules.</p>
            </header>
            <ScreenTour />
          </div>
        </section>

        {/* ON THE PHONE */}
        <section className="section section-tint">
          <div className="container phones">
            <article className="phone-card">
              <div className="phone-copy">
                <h2>For your staff, on their phone</h2>
                <ul className="check-list">
                  {staffApp.map((t) => (
                    <li key={t}>
                      <Icon name="check" size={16} />
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <Image src={employeeApp} alt="Employee app with punch in, punch out and assigned tasks" className="phone-shot" sizes="280px" placeholder="blur" />
            </article>
            <article className="phone-card">
              <div className="phone-copy">
                <h2>For vehicle owners, no login needed</h2>
                <ul className="check-list">
                  {ownerPage.map((t) => (
                    <li key={t}>
                      <Icon name="check" size={16} />
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
                <a className="btn btn-complaint btn-lg" href="/customer-complaint">
                  <Icon name="chat" size={18} />
                  Customer Complaint
                </a>
              </div>
              <Image src={complaintPage} alt="Customer complaint page with the create and track options" className="phone-shot" sizes="280px" placeholder="blur" />
            </article>
          </div>
        </section>

        {/* MODULES */}
        <section id="modules" className="section section-screens">
          <div className="container">
            <header className="section-head">
              <p className="eyebrow">
                <Icon name="layers" size={22} />
                DMS Modules
              </p>
              <h2>
                Everything a dealership runs on, <span>module by module</span>
              </h2>
              <p>
                Pick an area to see its modules. Every register supports search, filters and Excel
                export.
              </p>
            </header>
            <ModulesExplorer />
          </div>
        </section>

        {/* WORKFLOW */}
        <section id="workflow" className="section section-screens section-flow">
          <div className="container">
            <header className="section-head">
              <p className="eyebrow">
                <Icon name="route" size={22} />
                Workflow Overview
              </p>
              <h2>
                Follow the vehicle journey and the <span>claim lifecycle</span>
              </h2>
              <p>Different modules connect the day-to-day activities dealership teams manage.</p>
            </header>

            {flows.map((f) => (
              <div key={f.title} className="flow-block">
                <div className="flow-bar">
                  <span className="flow-bar-icon">
                    <Icon name={f.icon} size={28} />
                  </span>
                  <h3>{f.title}</h3>
                  <p>{f.note}</p>
                </div>
                <ol className="flow">
                  {f.steps.map((s, i) => (
                    <li key={s.title}>
                      <span className="flow-step">{i + 1}</span>
                      <Icon name={s.icon} size={42} strokeWidth={1.6} className="flow-icon" />
                      <strong>{s.title}</strong>
                      <span className="flow-text">{s.text}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </div>
          <div className="flow-strip">
            <ul className="container">
              {flowPoints.map((t) => (
                <li key={t.text}>
                  <Icon name={t.icon} size={26} />
                  {t.text}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ROLES & ACCESS */}
        <section id="access" className="section section-dark">
          <div className="container">
            <header className="section-head section-head-light">
              <h2>Role-based login for controlled dealership access</h2>
              <p>
                A structured dealer-to-branch hierarchy keeps every user&apos;s data and working view
                aligned to their role.
              </p>
            </header>

            <div className="role-grid">
              {roles.map((r) => (
                <article key={r.title} className="role-card">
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
              <h2>More control across the dealership, more clarity for every team</h2>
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
              <h2>Let&apos;s discuss how the platform can support your dealership operations</h2>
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
            <a href="/customer-complaint">Customer complaint</a>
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
