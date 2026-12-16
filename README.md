# Automotive Dealer Vantage Management

Public website **and** the Dealer Management System (DMS) for **Dealer and Branch** logins, in one Next.js app on the main domain.

- `/` is the public website. **Login** opens `/login` (Dealer or Branch, with Sales / Service / Admin departments).
- **Super Admin is not here.** It has its own app on the admin subdomain: the `automotive-dealer-vantage-admin` repository. Both apps share the same Firestore data.
- **Stack:** Next.js 16 (App Router), React 19 and TypeScript, with plain CSS (no UI framework).
- **Auth:** a signed, HTTP-only session cookie (JWT, HS256). Passwords are hashed with bcrypt and stored in Firestore.
- **Data:** Cloud Firestore through the Firebase Admin SDK (server only). No demo or pre-built data.
- **Excel exports and uploads:** handled server-side with `exceljs`.

> The two repositories share the same core code (`src/lib`, `src/server`, `src/components`, the DMS pages).
> `src/lib/app.ts` sets which app it is (`APP_KIND`): `"dealer"` here, `"admin"` in the admin repo.
> Change shared code in both repositories.

## Getting started

Requires Node.js 20.9 or newer.

```bash
npm install
cp .env.example .env.local      # then set SESSION_SECRET and the FIREBASE_* values
npm run dev                     # http://localhost:3000
```

Dealer and branch logins are created by Super Admin in the admin app (run it on port 3001).

| Script | Purpose |
| --- | --- |
| `npm run dev` | Development server on port 3000 |
| `npm run build` / `npm start` | Production build / server |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm run firebase:env -- "<key.json>"` | Copy a Firebase service-account key into `.env.local` and test the connection |

## Environment variables

See `.env.example`. Never commit `.env.local` or any key file.

| Variable | Needed | Purpose |
|---|---|---|
| `SESSION_SECRET` | Yes | 32+ random characters; signs login sessions. Use a different value per environment. |
| `SESSION_HOURS` | No | Session length in hours (default 12). |
| `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` | Yes | Service account (server only). Same project as the admin app. |
| `NEXT_PUBLIC_SITE_URL` | Yes | Public URL, e.g. `https://yourdomain.com` (SEO tags, sitemap). |
| `NEXT_PUBLIC_CONTACT_EMAIL` / `_PHONE` / `_WHATSAPP` | No | Shown in the website's "Request a demo" section. |
| `NEXT_PUBLIC_DMS_LOGIN_URL` | No | Only if the DMS moves to its own domain. Default `/login`. |
| `SMS_PROVIDER` | Later | SMS gateway for OTP password reset. While empty, users are told to contact Super Admin. |
| `MAIL_*` | Later | SMTP for claim follow-up emails. |

`NEXT_PUBLIC_*` values are visible in the page. Never put passwords or keys in them.

## Connecting Firebase

1. **Create the database:** in Firebase Console, open **Firestore Database → Create database**. Choose location **asia-south1 (Mumbai)**, which cannot be changed later, and **production mode**.
2. **Lock down direct access:** set the Firestore **Rules** to deny all browser access. Only this server, using the service account, reads and writes data:
   ```
   rules_version = '2';
   service cloud.firestore { match /databases/{database}/documents { match /{document=**} { allow read, write: if false; } } }
   ```
3. **Download a key:** go to **Project settings → Service accounts → Generate new private key** and save the JSON file. Never commit it, and never share it in chat or email.
4. **Save the key and check the connection:** run `npm run firebase:env -- "<path to the .json>"`. This copies the key into `.env.local` and checks that Firestore can be reached.
5. **Restart** the dev server. Create the dealers and branches from the admin app, then log in here with their IDs.

On Vercel, add `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` (the value written to `.env.local`) under Environment Variables.

The Firebase **web** config (`apiKey`, `appId` and so on) is not needed. Browsers never talk to Firebase directly.


## How data is stored in Firestore

Both apps use the **same Firebase project**. All reads and writes go through the server (Firebase Admin SDK). Nothing is pre-loaded: Super Admin creates the dealers and branches, and the dealers and branches create their own records.

```
superAdmins/superadmin                       Super Admin profile (login ID, mobile, active)
credentials/{LOGIN_ID}                       one per login ID: role, account, bcrypt hashes
                                               SUPER_ADMIN -> passwordHash
                                               DEALER / BRANCH -> passwords.sales / service / admin
loginGuards/{ROLE:LOGIN_ID}                  failed-login counter and lockout
passwordResets/{id}                          OTP resets (used once SMS is connected)
auditLogs/{id}                               Super Admin activity
dealers/{dealerId}                           dealer profile (code, name, mobile, active)
  customerTypes|emailSettings|auditLogs|...  dealer-level records          id: {dealerId}_{key}
  branches/{branchId}                        branch profile                  id: {dealerId}_{key}
    vehicles/{id}                            branch records                  id: {branchId}_{key}
    claims, otherClaims, accidentClaims, tat, serviceVehicles, serviceEntries,
    serviceCalls, creditBills, motorChassis, supportTickets, vehicleAlerts, vehicleAlertEvents, emailLogs, auditLogs, ...
```

- **Login IDs are unique across all roles.** Creating a dealer or branch writes its profile and its `credentials` document in one transaction; deleting it removes both.
- **Record ids carry their parents** (`{dealerId}_{branchKey}_{recordKey}`), so any record can be opened directly by id. A branch's list reads only that branch's folder; a dealer's list reads the dealer and its branches; Super Admin reads everything.
- **The dealer and branch of a record never change** after it is created.
- `src/server/store/paths.ts` defines the layout; `src/server/store/firestore.ts` implements it.


## Logins and roles

| Login type | Login ID | Department | Sees |
| --- | --- | --- | --- |
| **Super Admin** | admin app only | — | Every dealer and branch, plus admin setup |
| **Dealer** | Dealer code (e.g. `DEMO01`) | Sales / Service / Admin | All branches of that dealer |
| **Branch** | Branch code (e.g. `DEMO01-HQ`) | Sales / Service / Admin | Only that branch |

This is the same login flow as the client's original app. Super Admin (in the admin app) creates each dealer and branch and sets a separate password for each department. The department chosen at login decides the modules:

| Module | Sales | Service | Admin | Super Admin |
| --- | :-: | :-: | :-: | :-: |
| Dashboard, Follow-up & Alerts, Support | ✓ | ✓ | ✓ | ✓ |
| Vehicle Master, Sold, Other Dealer Sale, Insurance | ✓ | | ✓ | ✓ |
| Warranty / FSC claims | | ✓ | ✓ | ✓ |
| Other claims *(Sales/Service see only their department's claims)* | ✓ | ✓ | ✓ | ✓ |
| Accident claims, TAT, Service Tracker, Motor & Chassis, Credit Bills | | ✓ | ✓ | ✓ |
| Claim email follow-up | ✓ | ✓ | ✓ | ✓ |
| Email settings (edit) | | | Dealer Admin | ✓ |
| Reports | Other claims + vehicles | ✓ | ✓ | ✓ |
| Dealers, branches, customer types, audit log | | | | ✓ |

The full matrix is in `src/lib/permissions.ts`.

**Only Super Admin can:**
- delete records (bulk delete with cascade);
- change claim core fields (invoice date, SAP RSO no., claim value);
- reset vehicle transfers;
- remove credit-bill payments;
- reply to and change the status of support tickets.

### How access is enforced

- `src/proxy.ts` sends anyone without a valid session to `/login`.
- Every page calls `requireUser` / `requireModule` / `requireSuperAdmin` (`src/server/auth/dal.ts`). Pages a role cannot open go to `/forbidden`.
- Every server action re-checks the permission and loads records through `getOwned`. A record outside the user's dealer or branch returns *not found*, never an error that reveals it exists.
- Branch users are always fixed to their own branch on create and update; Dealer users are fixed to their dealer.
- Excel exports (`/api/export/[key]`) use the same module check and scope as the on-screen list.
- Activity feeds and email history hide entries from modules the user cannot access.
- Failed logins are rate-limited per login ID. Every create, update, delete, export, login and password change is written to the audit log.

## Bulk Excel uploads

These are the same uploads as the client's app. Open them from the list pages ("Bulk upload" / "Import Excel") or at `/uploads/<key>`. Each upload page has a **Download template** button.

| Upload | Who | What happens |
| --- | --- | --- |
| `pdi` | Vehicle Master users | New STOCK vehicles. Existing chassis numbers in the dealer, and repeats in the file, are skipped. |
| `rto` | Vehicle Master users | Existing STOCK vehicles become SOLD and are added to Service Tracker (services 1-6). Already sold and other-dealer vehicles are skipped. |
| `warranty` | Super Admin | New claims. Any error, including a Ref No that already exists, saves nothing. |
| `fsc` | Super Admin | New claims, plus updates to existing ones matched by Ref No (the rejection value is kept). Any error saves nothing. |
| `accident` | Super Admin | New claims. Any error, including a Claim ID that already exists, saves nothing. |
| `service` | Service Tracker users | Vehicles are added (with services 1-6) or updated, matched by Frame No in the branch. |

Every upload has the same limits and behaviour:
- **Limits:** `.xlsx` files only, at most 5 MB and 2,000 rows.
- **Headings:** matched ignoring case, spaces and punctuation, and the client's alternative headings are accepted.
- **Dates:** accepted as Excel dates, `DD-MM-YYYY` or `YYYY-MM-DD`.
- **Results:** shown row by row as Added, Updated, Skipped or Failed, with the reason.
- **Audit:** each upload writes one audit-log entry.
- **Claim status:** worked out from the amounts, as in the client's code.


## Project structure

```
src/
  app/
    (site)/                     public website: home page (own root layout + site.css)
    (dms)/                      DMS (own root layout + globals.css)
      login, forgot-password    public auth pages
      (app)/                    logged-in area (sidebar shell)
        dashboard, alerts, account, reports, support
        vehicles/                 PDI stock, RTO (marks SOLD + creates Service Tracker), transfer, insurance
        claims/[type]/            warranty | fsc  (HOS- / FSC- running numbers per branch)
        other-claims, accident-claims, tat, service-tracker, credit-bills, motor-chassis
        email-followups/          pending-claims composer, settings, history
        uploads/[key]/            bulk Excel uploads (PDI, RTO, Warranty, FSC, Accident, Service Tracker)
    api/export/[key]            Excel exports
    api/upload-template/[key]   blank upload templates
    global-not-found.tsx        404 for unknown URLs (two root layouts)
  config/site.ts, content/      website settings and text
  components/                   site/ (website parts), AppShell, DataTable, EntityForm, FilterBar, ScopeSelects, ui
  lib/                          types, permissions, business rules, form + table definitions (shared client/server)
  server/
    auth/                       session, password, login/OTP actions, data-access layer
    store/                      DataStore interface, Firestore store, folder layout (paths.ts)
    modules/                    per-module form sections, columns, list queries and server actions
```


## Deploy on Vercel

1. In Vercel, **Add New → Project** and import this repository (framework preset **Next.js**, default build settings).
2. Add the environment variables above, then **Deploy**.
   `vercel.json` runs the server in Mumbai (`bom1`), next to Firestore (`asia-south1`).
3. Under **Settings → Domains**, add the main domain (and `www`), then set the DNS records Vercel shows.
4. Create the dealers and branches in the admin app; they then log in here.

The project and domain should be owned by the project owner's Vercel account.

## Still to do

- [ ] Data migration from the existing system
- [ ] SMTP sending for claim follow-up emails (they are saved as *Queued* for now)
- [ ] SMS gateway for password-reset OTPs (until then, Super Admin resets passwords)
- [ ] Screenshot paste in Support tickets (as in the client app)
- [ ] End existing sessions when a password is changed or reset
