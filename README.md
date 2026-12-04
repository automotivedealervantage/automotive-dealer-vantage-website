# Automotive Dealer Vantage Management: Website

Public website for **Automotive Dealer Vantage Management (DMS)**, served on the main domain.
The DMS application itself (Super Admin, Dealer and Branch logins) lives in the
[`automotive-dealer-vantage-admin`](https://github.com/automotivedealervantage/automotive-dealer-vantage-admin)
repository and runs on the admin subdomain. This site links to it through the **Login** buttons.

## Tech

- [Next.js](https://nextjs.org) (App Router) + React + TypeScript
- Plain CSS (`src/app/globals.css`), brand colours taken from the DMS app
- Fully static output, no database and no server code

## Project structure

```
public/brand/          Logo files
src/app/               Layout, page, SEO files (robots, sitemap, icons), styles
src/components/        Header, modules explorer, dashboard illustration, icons
src/config/site.ts     Site settings read from environment variables
src/content/content.ts All website text (modules, workflows, roles, benefits)
```

To change any wording, edit `src/content/content.ts`. Only list features that exist in the DMS.

## Run locally

Requires Node.js 20.9 or newer.

```bash
npm install
cp .env.example .env.local   # then fill in values
npm run dev                  # http://localhost:3000
```

Checks before pushing:

```bash
npm run lint
npm run typecheck
npm run build
```

## Environment variables

All are optional. Set them in Vercel under **Project Settings → Environment Variables**.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | Public URL of this site, e.g. `https://yourdomain.com`. Used for SEO tags and the sitemap. |
| `NEXT_PUBLIC_DMS_LOGIN_URL` | Login page of the DMS on the admin subdomain. Login buttons are hidden while it is empty. |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Email shown in the "Request a demo" section. |
| `NEXT_PUBLIC_CONTACT_PHONE` | Phone number shown in the "Request a demo" section. |
| `NEXT_PUBLIC_CONTACT_WHATSAPP` | WhatsApp number with country code, digits only (e.g. `919876543210`). |

These values are public (they appear in the page). Never put passwords or keys here.
After changing a variable in Vercel, redeploy for it to take effect.

## Deploy on Vercel

1. In Vercel, **Add New → Project** and import this GitHub repository.
2. Framework preset: **Next.js** (detected automatically). Keep the default build settings.
3. Add the environment variables above, then **Deploy**.
4. Under **Settings → Domains**, add the main domain (and `www`), then set the DNS records Vercel shows at the domain registrar.

The project and domain should be owned by the project owner's Vercel account.
