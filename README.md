# HMG by Salman — Full-Stack Booking Platform

A production-structured booking platform for **HMG by Salman**, a men's grooming brand in Sargodha, Pakistan: a public marketing + booking site, a staff admin dashboard, and the REST API + MongoDB layer behind both.

**Stack note:** per the brief, this build uses **no frontend framework** — the public site and admin dashboard are plain HTML/CSS/JavaScript (ES modules, no build step). The backend is Node.js + Express + MongoDB/Mongoose, served as one app so the whole thing runs with a single `npm install` + `npm run dev`.

---

## 1. What's included

```
hmg-by-salman/
├── server/              Express API + static file server
│   ├── src/
│   │   ├── config/       env loading, MongoDB connection
│   │   ├── models/       Mongoose schemas (9 collections)
│   │   ├── controllers/  business logic per resource
│   │   ├── routes/       Express routers, mounted under /api
│   │   ├── middleware/   auth, error handling, rate limiting, validation
│   │   ├── validators/   Zod request schemas
│   │   ├── utils/        slot generation, tokens, WhatsApp links, etc.
│   │   └── app.js        Express app (security middleware + static hosting + /api)
│   ├── scripts/seed.js   database seed script
│   ├── tests/            automated tests (see §6)
│   └── server.js         entrypoint (connects Mongo, then listens)
│
├── public/               Customer-facing site — plain HTML/CSS/JS, no build step
│   ├── index.html, services.html, branches.html, gallery.html, book.html
│   ├── css/               site.css (design system), booking.css (wizard)
│   └── js/                api.js, format.js, main.js, home.js, services.js, branches.js, gallery.js, booking.js
│
├── admin/                Staff dashboard — plain HTML/CSS/JS, no build step
│   ├── login.html, index.html (dashboard home), bookings.html, calendar.html,
│   │   services.html, branches.html, customers.html, gallery.html, reviews.html,
│   │   faqs.html, settings.html
│   ├── css/admin.css      same look as the public site, set tighter for daily work
│   └── js/                admin-api.js, admin-common.js (auth guard + shell),
│                           booking-modal.js (shared detail/status modal),
│                           pages/*.js (one controller per page)
│
├── .env.example (see server/.env.example — the real file)
└── package.json          root convenience scripts (delegates into server/)
```

The public site is served at `/`, the admin dashboard at `/admin/`, and the API at `/api/*`, all from the same Express process — no separate frontend server, no CORS headaches in production.

---

## 2. Requirements

- Node.js 18+
- A MongoDB instance — local (`mongod`) or a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster

---

## 3. Setup

```bash
# 1. Install dependencies
npm run install:server

# 2. Configure environment
cp server/.env.example server/.env
# then edit server/.env — at minimum set MONGODB_URI, JWT_SECRET, JWT_REFRESH_SECRET

# 3. Seed the database (creates an admin user + demo branches/services/FAQs)
npm run seed

# 4. Run it
npm run dev      # nodemon, auto-restarts on change
# or
npm start        # plain node, for production-like runs
```

Then open:

- **Public site:** http://localhost:5000/
- **Admin dashboard:** http://localhost:5000/admin/login.html
- **API health check:** http://localhost:5000/api/health

The seed script prints the admin login it created (default `admin@hmgbysalman.com` / `ChangeMe123!` unless overridden via `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` in `.env`), plus one **branch admin** login per seeded branch (default password `ChangeMe123!`, overridable via `SEED_BRANCH_ADMIN_PASSWORD` — email is auto-derived from the branch, e.g. `new-satellite-town@hmgbysalman.com`; check the seed output for the exact list). **Sign in and change every one of these passwords immediately** — there's no self-service password-change screen yet (tracked as a P0 item), so for now change them directly in the database or via a one-off script if needed before going live.

---

## 4. ⚠️ Before you launch — replace the placeholder data

The seed script (`server/scripts/seed.js`) creates **demo data** so the app is runnable and demoable out of the box. None of it is real HMG content — per the brief, nothing here should be presented to the client as real:

- **Branch names, addresses, phone numbers, WhatsApp numbers, coordinates** — all placeholders. Edit or replace via `/admin/branches.html`.
- **Service names, descriptions, prices, durations** — reasonable example grooming services, but confirm every price and duration with the client before launch. Edit via `/admin/services.html`.
- **FAQs** — generic starter copy; a couple are explicitly marked `PLACEHOLDER` where a policy answer needs the client's input. Edit via `/admin/faqs.html`.
- **Reviews and gallery images** — intentionally **empty**. The system never fabricates testimonials or photos; add real ones via `/admin/reviews.html` and `/admin/gallery.html` once the client supplies them.
- **WhatsApp number, business contact info, booking rules, cancellation policy** — set the real values via `/admin/settings.html`.

Run `npm run seed:destroy` to wipe all seeded collections (bookings/customers created through real usage are untouched by the seed script either way, since it only upserts branches/services/FAQs and ensures the superadmin + one branch admin per branch + settings doc exist).

---

## 5. How the core systems work

### Booking & availability (the most important piece)

- Branch opening hours are stored per day-of-week (`server/src/models/Branch.js`).
- `server/src/utils/slotGenerator.js` is a **pure function** that turns opening hours + existing bookings + a requested service duration into a list of available/unavailable time slots, honoring a configurable slot interval, a buffer between appointments, and a minimum same-day notice window. It has no database or Express dependency, which is what makes it fully unit-testable (see `server/tests/slotGenerator.test.js`).
- `GET /api/availability` uses that function to answer "what times can I book?" for a given branch/date/service-set.
- `POST /api/bookings` **re-validates the same rules server-side** (never trusts client-side slot selection) and does a final double-booking check (`server/src/utils/checkSlotConflict.js`) immediately before writing to the database, closing the race window between "browsing" and "submitting." A unique index on `bookingNumber` plus a small retry loop handles the rare case of two bookings generating the same daily sequence number simultaneously.
- Dates are stored as plain `"YYYY-MM-DD"` strings and times as `"HH:MM"`, not a single UTC `Date`, specifically so slot math never depends on the server's local timezone.

### Customer records

Customer profiles aren't created through a signup form — a guest booking creates/updates one automatically (`server/src/utils/customerStats.js`), which recomputes stats (total bookings, completed, cancelled, total spent, last visit, favourite services) straight from the `Booking` collection whenever a booking is created or its status changes, so the admin customer list never drifts out of sync.

### Auth

JWT access + refresh tokens in httpOnly cookies (falls back to a `Bearer` header if you're calling the API directly). Passwords are hashed with bcrypt; failed-login lockout after repeated attempts. The admin frontend (`admin/js/admin-api.js`) transparently tries one silent refresh before bouncing an expired session to the login page.

### Roles & branch scoping

Three roles, enforced server-side on every request — never trusted from the client:

- **`superadmin`** — the owner. No `branch` attached. Sees and manages everything across every branch: consolidated bookings/stats, the full customer database, branch/service/global-content CRUD, settings.
- **`admin`** — a branch operator. Has exactly one `branch` attached (required — see the `User` model's validation). Can see and manage bookings, calendar, and customers **for their own branch only**, and can update their own branch's opening hours/phone/WhatsApp — but not its name, address, or active status, and not any other branch.
- **`staff`** — same branch-scoping as `admin`, intended for a more limited variant (e.g. no hard-delete on bookings). Not yet exercised by any seeded account or dedicated UI restrictions beyond what `admin` already has — flagged here as a gap if you need a real staff tier before launch.

How it's enforced: `middleware/auth.middleware.js` exposes a `scopeToBranch` middleware that sets `req.branchFilter` (a branch id to force every query by, or `null` for a superadmin) from the *authenticated user*, not from any client-supplied `?branch=` query param — a branch admin passing a different branch's id gets silently ignored, not honored. The actual decision logic (`resolveBookingBranchFilter`, `canAccessBranch`) lives in `utils/branchScope.js` as small, dependency-free functions, unit-tested the same way `slotGenerator.js` is (`tests/branchScope.test.js`). It's applied to bookings (list/get/update/reschedule/delete), dashboard stats, notifications, and customers.

Global resources — **services, gallery, reviews, FAQs, settings, and branch create/delete** — are `superadmin`-only to write (their `GET`s stay open to any authenticated admin, same as before). This is a behavior change from the original build: those write endpoints previously accepted any `admin`-or-`superadmin` token, which was fine when `admin` only ever meant "the one seeded owner account" — now that `admin` means "a specific branch's operator," that gate had to tighten, or every branch admin would be able to edit the master service catalog, other branches' content, and global settings.

**Customer-scoping default (flagged, not a confirmed business decision):** a customer's identity stays shared/global — deduped by phone, since the same client may visit more than one HMG branch — but a branch admin's customer list only shows customers who've booked at *their* branch, and only that branch's slice of their booking history. If the owner would rather each branch's customer relationships be fully siloed (or fully shared, with cross-branch history visible to every branch admin), that's a one-line filter change in `customer.controller.js` — worth confirming before launch rather than assuming.

**Migration note (schemas touched: `User`, `Notification`, `Customer`):**

- `User.branch` is required for `admin`/`staff` and forbidden for `superadmin`. This only bites an *existing* `admin`/`staff` account that predates this change and has no branch — its next `.save()` (e.g. on login, which updates `lastLoginAt`) would fail validation until it's assigned a branch. The only account this build ever seeded before now was the `superadmin`, which needs no branch, so a fresh/demo database is unaffected either way. `npm run seed` is idempotent and will attach a branch to any pre-existing branch-admin-shaped account it finds with a matching email.
- `Notification.branch` is not required at the schema level, specifically so notifications created before this migration (branch-less) don't error out — they just won't appear in a branch admin's filtered feed (superadmins still see them). No backfill needed; notifications are operational, not historical record.
- `Customer.branches` **is** worth backfilling: it's only kept current by `utils/customerStats.js` on new booking activity, so a customer who existed before this change but hasn't had a new booking since won't show up for any branch admin until then. Run `npm run migrate:customer-branches` once after deploying this change to resync every existing customer from the `Booking` collection (source of truth, same recompute logic that already runs continuously — safe to re-run any time).

### Everything else

Services, branches, gallery, reviews, and FAQs are all standard CRUD resources with public GET endpoints (only returning active/approved items) and admin-only write endpoints. Services and branches use soft-delete (deactivate) rather than hard delete, so historical bookings keep meaningful service names/prices even after something is discontinued.

---

## 6. Testing

```bash
npm test   # from the repo root, or `cd server && npm test`
```

This repo includes **35 automated tests**, all passing:

- **`server/tests/slotGenerator.test.js`** (12 tests) — pure unit tests of the scheduling engine: closed days, partial overlaps, buffer minutes, same-day notice cutoffs, boundary conditions on Morning/Afternoon/Evening grouping, and malformed-input handling.
- **`server/tests/branchScope.test.js`** (15 tests) — pure unit tests of the branch-access-control logic: superadmin sees everything, a branch-scoped user is forced to their own branch regardless of a client-supplied `?branch=` id, cross-branch access is denied, and a misconfigured account (no branch assigned) is denied rather than defaulted open.
- **`server/tests/app.routing.test.js`** (8 tests) — integration tests of the Express app wiring using `supertest`: health check, JSON 404s (not Express's default HTML page), request validation (malformed email, invalid Pakistani phone number, malformed ObjectIds), and that authenticated routes correctly reject requests with no token.

**Note on scope:** these tests don't require a running MongoDB (the routing/validation tests hit endpoints that fail validation before ever touching the database). This sandbox environment couldn't reach a real MongoDB instance or download a test-only `mongod` binary to run true end-to-end tests against a live database. Every static asset (all HTML/CSS/JS in `public/` and `admin/`) was verified to serve correctly, and every `data-*` DOM hook referenced by the JavaScript was cross-checked against the HTML it targets. Before going live, run through the full manual test matrix in §9 against a real MongoDB instance — the code is written and structured for it, but that final live pass is worth doing yourself.

---

## 7. API reference (summary)

All endpoints are prefixed with `/api`. Admin-only endpoints require a valid session (cookie or `Authorization: Bearer <token>`).

| Resource     | Endpoints                                                                                                                                                                                    |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Auth         | `POST /auth/login`, `POST /auth/logout`, `POST /auth/refresh`, `GET /auth/me`                                                                                                        |
| Services     | `GET /services`, `GET /services/:id`, `POST /services`†, `PATCH /services/:id`†, `DELETE /services/:id`† (soft-delete)                                                           |
| Branches     | `GET /branches`, `GET /branches/:id`, `POST /branches`†, `PATCH /branches/:id`* (own branch, limited fields, if not superadmin), `DELETE /branches/:id`† (soft-delete)                                                           |
| Availability | `GET /availability?branch=&date=&services=id1,id2`                                                                                                                                         |
| Bookings     | `POST /bookings` (public, rate-limited), `GET /bookings`\*‡, `GET /bookings/:id`\*‡, `PATCH /bookings/:id`\*‡ (status), `PATCH /bookings/:id/reschedule`\*‡, `DELETE /bookings/:id`\*‡ |
| Customers    | `GET /customers`\*‡, `GET /customers/:id`\*‡                                                                                                                                               |
| Gallery      | `GET /gallery`, `POST /gallery`†, `PATCH /gallery/:id`†, `DELETE /gallery/:id`†                                                                                                    |
| Reviews      | `GET /reviews` (approved only unless admin), `POST /reviews`†, `PATCH /reviews/:id`†, `DELETE /reviews/:id`†                                                                       |
| FAQs         | `GET /faqs`, `POST /faqs`†, `PATCH /faqs/:id`†, `DELETE /faqs/:id`†                                                                                                                |
| Settings     | `GET /settings` (public subset), `GET /settings/admin`†, `PATCH /settings`†                                                                                                          |
| Dashboard    | `GET /dashboard/overview`\*‡, `GET /dashboard/notifications`\*‡, `PATCH /dashboard/notifications/:id/read`\*‡, `PATCH /dashboard/notifications/read-all`\*‡                              |

\* admin-only (any authenticated role) · † superadmin-only · ‡ branch-scoped (a non-superadmin only sees/acts on their own branch — see §5 "Roles & branch scoping")

Every error response has the shape `{ success: false, error: { message, code, details? } }` with a human-readable `message`, never a bare "Something went wrong."

---

## 8. Security

- Helmet (CSP, standard hardening headers), CORS restricted to configured origins, `express-mongo-sanitize` against NoSQL injection, per-route rate limiting (tighter on `/auth/login` and `POST /bookings`).
- All admin write routes require authentication + role check; passwords hashed with bcrypt (never logged or returned in API responses).
- All input validated with Zod before touching the database; Mongoose schema validation as a second layer.
- Secrets (`MONGODB_URI`, `JWT_SECRET`, Cloudinary keys, WhatsApp number) live only in `server/.env`, never sent to the frontend or committed to Git (`.gitignore` excludes `.env`).

---

## 9. Manual test matrix (run before launch)

**Customer journey:** open site → browse services → pick a branch → pick services → pick a date → pick an available time → enter details → confirm → booking appears in MongoDB → booking appears in `/admin/bookings.html` → WhatsApp link opens with a pre-filled message.

**Admin journey:** log in → dashboard shows today's stats → open a booking → confirm it → customer's record updates in `/admin/customers.html`.

**Branch-scoping journey (new):** log in as a seeded branch admin (see `npm run seed` output) → confirm the dashboard/bookings/customers only ever show that one branch's data, even if you edit the URL or query params by hand → confirm they get a permission error trying to reach global settings/service/branch-management endpoints directly → confirm they CAN update their own branch's opening hours but not its name/address → log in as the superadmin and confirm nothing is restricted.

**Edge cases to click through by hand:** two browser tabs booking the same slot at once (should get "slot conflict" on the second), booking on a day the branch is closed, booking with an invalid phone number, cancelling and re-viewing a booking, deactivating a service that has existing bookings (history should still show the old price/name), an expired session redirecting `/admin/*` to the login page, and the whole flow on a real mobile device.

---

## 10. Deployment notes

This is a single Node process serving both the API and the static frontends, so it deploys like any Express app: point `MONGODB_URI` at a production database (e.g. Atlas), set real secrets, run behind a reverse proxy/HTTPS terminator (the app already sets `trust proxy`), and run `node server/server.js` (or `npm start`) under a process manager (pm2, systemd, or your platform's equivalent). No separate build step is needed for the frontend since there's no bundler in this stack.
