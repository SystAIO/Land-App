# Handoff — SystIO Land

Quick orientation for AI agents working in this repo. Read this first, then go to the
specific source file. **Prefer source code over `README.md`** — the README is correct on the
big picture but has a few stale lines (see "Gotchas" at the end).

## 1. What this project is

A premium Indian property marketplace (plots, flats, houses, commercial, agricultural land)
shipped as three parts:

| Part | Path | What it is |
| --- | --- | --- |
| Mobile | `mobile/` | Expo / React Native app (iOS + Android). Full offline **demo mode** (AsyncStorage) and **real mode** (HTTP to backend) |
| Backend | `backend/` | Node/Express JSON API in TypeScript → compiled JS, PostgreSQL (`pg`), JWT auth, Razorpay, MSG91 OTP |
| Deploy | `deploy/` | Plain bash scripts for a self-hosted Ubuntu VPS: PostgreSQL + PM2 + nginx + DuckDNS. **No Docker, no K8s, no CI/CD** |

Root `package.json` (`systio-land`) is a thin orchestrator — it only delegates to
`npm --prefix mobile` / `npm --prefix backend`.

**Core user flow:** phone OTP sign-in → choose role `owner` / `broker` / `browse` → create
listing (map pin, boundary, ≥4 photos) → first listing free, subsequent ₹100 via Razorpay →
admin approves/declines → listing goes live. Admin console lives inside the same app.

Git: `main` branch, remote `https://github.com/SystAIO/Land-App.git`, working tree clean as
of the last analysis.

---

## 2. Quick start

```bash
# Mobile (Expo) — demo mode works with zero backend setup
npm install                 # at repo root + in mobile/ (mobile/node_modules was absent locally)
npm run start               # expo dev server; use -c to clear cache when switching modes

# Backend
cd backend
cp .env.example .env        # fill DATABASE_URL, JWT_SECRET, Razorpay keys
npm ci
npm run build               # tsc -> dist/
npm start                   # http://localhost:3000/health

# Verification
npm run typecheck                             # mobile types (root script)
cd backend && npx tsc --noEmit                # backend types (passes)

# EAS builds
npm run build:apk           # mobile preview profile
npm run build:aab           # mobile production profile
```

**Demo credentials:** OTP `123456`; admin `admin@systio.land` / `Admin@123`; first listing
free, then simulated ₹100 payment. Demo data lives in AsyncStorage.

**Real mode:** set `EXPO_PUBLIC_DEMO_MODE=false` and `EXPO_PUBLIC_API_BASE_URL`
(emulator: `http://10.0.2.2:3000`; device: LAN IP; production:
`http://66.116.242.64:3000` on `server.systaio.com`),
then restart Expo with `-c`. Demo mode is the default and is forced on whenever no API URL
is set (`mobile/src/lib/env.ts`).

Database setup: run `backend/db/schema.sql`, then `backend/db/seed.sql` (admin account) in
the Supabase SQL editor or via `psql`. `backend/db/reset.sql` wipes all app data.

---

## 3. Architecture & key conventions

### Mobile (`mobile/src/`)
- `App.tsx` provider stack: `SafeAreaProvider > ToastProvider > AuthProvider >
  ListingsProvider > AdminProvider > NavigationContainer > RootNavigator`.
- **State management = React Context, no Redux/Zustand:**
  - `context/AuthContext.tsx` — `ready`, `profile`, `isDemo`, `isAdmin`, `requestOtp`,
    `verifyOtp`, `saveProfile`, `adminLogin`, `updateProfile`, `signOut`, `resetDemoAccount`.
  - `context/ListingsContext.tsx` — listings, favorites, refresh, optimistic favorite toggle.
  - `context/AdminContext.tsx` — one `{properties, profiles, payments}` blob + derived stats.
  - `context/ToastContext.tsx` — `showToast(message, type)`.
- **Dual-mode data layer (most important convention):** `services/api.ts` branches on
  `DEMO_MODE` for *every* operation — demo → `services/demoStore.ts` (AsyncStorage, keys
  `systio.demo.*.v1`); real → `lib/api.ts#apiFetch` (bearer token in `systio.api.token`,
  throws backend `error`). **Any new feature must implement both branches.**
- `lib/env.ts` is the single source of truth for demo constants; demo code is dynamically
  imported only when needed.
- Navigation typed in `navigation/types.ts`: `AuthNavigator` (Welcome/Phone/Otp/RoleSetup/
  AdminLogin), `UserNavigator` + `AppTabs` (Explore is the default/first tab, then Home,
  Listings, Profile, with central "Sell" FAB), `AdminNavigator` + `AdminTabs`
  (Overview/Approvals/Listings/Users/Payments).
- `ExploreScreen` flow (one per app launch; caption marker `v16`): full NASA Earth image held
  ~0.6s → camera zoom to India → SVG India outline with demo red pins (`IndiaIntroMap.tsx`) shown
  for ~2s → **live Google map** with real seller price pins. No bundled satellite images remain.
  The globe no longer scales while fading, so it stays fully visible.
- The live Google map draws every visible listing's stored `boundary` as a red dashed outline +
  faint red fill, so a seller-defined plot area appears when zoomed in. The seller's own
  draft/pending listings are merged in (gold pins labelled Draft/Pending) so they see their drawn
  area before admin approval; other users see approved listings only.
- A "Sell Land Faster" promo banner stays at the bottom and navigates to `ListProperty`.
- Native Google tiles render black inside Expo Go on the test device (stock Maps app works, DNS
  fine, no key errors), but work in standalone EAS APKs with the Maps SDK key.
- Big files to know: `screens/ListPropertyScreen.tsx` (~70 KB, 4-step wizard),
  `components/LocationPicker.tsx` (pin/boundary/measure + Nominatim search),
  `components/PaymentModal.tsx` (Razorpay checkout in a WebView).
- Design tokens in `constants/theme.ts`; admin console uses a separate dark/gold theme.
  **Avoid `StyleSheet.absoluteFillObject` in admin UI** — use `StyleSheet.absoluteFill`
  (prior RN/TS issue).
- Maps: Google provider on Android, Apple Maps on iOS (`constants/mapStyle.ts`);
  `plugins/withCleartextTraffic.js` exists only for the HTTP DuckDNS backend.
- Formatting (`₹` Lakhs/Crores, en-IN) in `utils/format.ts`; phone normalized to `+91…`
  client-side, last 10 digits server-side.

### Backend (`backend/src/`)
- `config/index.ts` — validates env **at import time**, exits process if
  `DATABASE_URL`, `JWT_SECRET`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` are missing;
  production JWT must be ≥32 chars.
- `app.ts` — `helmet()`, `cors()`, `express.json({limit:'2mb'})`, rate limiters, routers,
  404/500 handlers. The Razorpay webhook is mounted **before** `express.json()` with
  `express.raw()` so the raw body is preserved for HMAC verification.
- `server.ts` — `SELECT NOW()` fail-fast, then `app.listen`. `backend/server.js` is a
  compatibility shim to `dist/server.js`.
- No ORM: raw parameterized SQL via `src/db/pool.ts` (`query`, `withTransaction`);
  jsonb fields serialized manually. `utils/mappers.ts` holds `publicProfile`,
  `publicProperty`, `mapPayment`, `LISTING_SQL`; `utils/crypto.ts` holds `signToken`,
  `verifyToken`, `safeEqual` (constant-time HMAC checks).
- Errors are always `{ error: string }`; route handlers wrapped in `asyncHandler`.
- **`backend/dist/` is compiled output — never edit it.** It also contains a stale duplicate
  tree at `dist/src/` from an older tsconfig; ignore it and always rebuild with `npm run build`.

### Database (`backend/db/schema.sql`)
- `profiles` — UUID PK, unique phone/email, bcrypt `password_hash` (admin only), `role`
  (`owner|broker|browse|admin`), `free_listing_used`, `onboarding_completed`, `phone_verified`.
- `properties` — owner FK, title/description, `listing_type` (`sale|rent`), `property_type`,
  price/area + `area_unit`, address/city/pincode, lat/lng, `boundary` + `nearby_landmarks`
  (jsonb), `images text[]`, `youtube_url`, `status` (`draft|pending|approved|declined`),
  `admin_note`, `is_featured`, `views_count`. **DB check: non-draft properties need ≥4 images.**
- `favorites` — composite PK (user_id, property_id), cascade delete.
- `payments` — user FK `ON DELETE RESTRICT`, property FK `SET NULL`, status
  (`created|paid|failed|refunded`), kind (`free_listing|listing_fee`), unique Razorpay
  order/payment IDs, partial unique index for one open order per property.
- Trigram GIN indexes on `locality`/`title`; pgcrypto provides `crypt`/`gen_salt('bf')`.

---

## 4. HTTP API (all JSON; mounted paths)

**Auth** (`src/routes/auth.ts`, mounted `/auth`)
| Method | Path | Auth | Purpose |
| --- | --- | --- | --- |
| POST | `/auth/request-otp` | rate-limited | Validates 10-digit Indian mobile; test-OTP bypass or MSG91 send |
| POST | `/auth/verify-otp` | rate-limited | Locks profile row, creates/verifies user, returns 30-day JWT + profile |
| POST | `/auth/admin-login` | rate-limited | pgcrypto bcrypt check, always signs role `admin` |
| GET | `/auth/profile` | JWT | Current profile (see gotcha #1 — mobile calls `/profile`) |
| POST | `/auth/save-profile` | JWT | name + role + `onboarding_completed`, re-signs token |
| POST | `/auth/update-profile` | JWT | patches name/role/avatar; self-promotion to admin rejected |
| POST | `/auth/signout` | JWT | stateless no-op (client deletes token) |

**Listings** (`mounted /listings`): `GET /listings` (approved only, newest first, limit 500),
`GET /listings/my` (JWT), `GET /listings/:id` (approved public; non-approved owner/admin only),
`POST /listings` (owner/broker, creates `draft`), `PUT /listings/:id` (whitelisted fields,
preserves status), `DELETE /listings/:id`, `POST /listings/:id/resubmit` (requires an existing
paid payment for the property).

**Favorites** (`/favorites`): `GET /favorites`, `PUT /favorites/:propertyId`,
`DELETE /favorites/:propertyId` — all JWT, UUID validated.

**Payments** (mounted at `/`): `POST /listings/:id/submit` (one-shot: first listing →
`mode:'free'` + marks `free_listing_used`; otherwise creates/reuses ₹100 = 10000 paise
Razorpay order → `mode:'razorpay'`), `POST /payments/verify` (JWT, HMAC-SHA256 of
`orderId|paymentId`, `draft → pending`, idempotent), `GET /payments/history` (JWT),
`POST /payments/webhook` (raw body, `x-razorpay-signature`, handles `payment.captured` /
`order.paid` / `payment.failed`).

**Admin** (`/admin`, `authMiddleware + adminMiddleware`): `GET /admin/data` (all profiles,
properties, payments in one round trip), `POST /admin/properties/:id/status` (decline
requires ≥5-char note), `POST /admin/properties/:id/featured`, `DELETE /admin/properties/:id`,
`PUT /admin/users/:id/role` (no mobile caller implemented — AdminUsersScreen is read-only).

Auth: JWT HS256, payload `{sub, role, phone}`, 30-day expiry, no refresh/revocation;
`adminMiddleware` trusts the token's `role` claim.

---

## 5. Configuration & secrets

Never print real secret values. Local `.env` files exist and are gitignored; they contain
real-looking Supabase/Razorpay/Google Maps credentials — treat as live and rotate if exposed.

- `backend/.env.example`: required `PORT`, `NODE_ENV`, `CORS_ORIGIN`, `DATABASE_URL`,
  `JWT_SECRET`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`; optional `DATABASE_SSL`
  (default `true`; set `false` for local self-hosted Postgres without SSL), `DATABASE_CA`,
  `MSG91_AUTHKEY`, `MSG91_TEMPLATE_ID`, `TEST_OTP_ENABLED`, `TEST_OTP` (default `123456`),
  `RAZORPAY_WEBHOOK_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`. Point `DATABASE_URL` at the
  Supabase **pooler** (IPv4, port 6543) when using Supabase.
- `mobile/.env.example`: `EXPO_PUBLIC_DEMO_MODE`, `EXPO_PUBLIC_API_BASE_URL`,
  `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`, `EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME`,
  `EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET`. The mobile app never reads Razorpay keys — the
  key ID comes from the backend. `EXPO_PUBLIC_OTP_PROVIDER` in `mobile/.env` is legacy/unused.
- `deploy/.env.example`: app/domain/DB/JWT/MSG91/Razorpay/DuckDNS settings; filled
  `deploy.env` must never be committed. Server secrets live in `/etc/land-app/*.env` and
  `backend/.env` with mode 600.
- `TEST_OTP_ENABLED=true` is a temporary staging bypass — **must be off for public release**.
  It is currently **enabled on the Pango server** (`server.systaio.com`) because MSG91 is not
  configured there; any valid Indian mobile signs in with OTP `123456`.
- The Google Maps key is duplicated in tracked `mobile/eas.json` (preview + production env
  blocks) — restrict/rotate that key.

---

## 6. Deployment (`deploy/README.md` has the full runbook)

Root-only, idempotent bash scripts targeting the legacy Ubuntu VPS `129.121.186.158`, app at
`/var/www/Land-App`, public host `http://estately.duckdns.org`, coexisting with an unrelated
app on port 4000.

The active production backend is on `server.systaio.com` (`66.116.242.64`) at
`/home/systaioc/land-app`, PM2 process `land-app` on port 3000, with a local PostgreSQL
database `land_app`.

**AI-agent server access (verified 2026-12-10):** this agent can connect to the SystAIO server
as root using the local private key `~/.ssh/pango-deploy` (public-key comment `pango-deploy`),
whose public half is installed in `/root/.ssh/authorized_keys` there:

```bash
ssh -i ~/.ssh/pango-deploy root@server.systaio.com
```

That access was used to deploy the backend, create/seed the `land_app` database, enable the
gated test OTP, and verify the API. To revoke it on the server:

```bash
sed -i '/pango-deploy/d' /root/.ssh/authorized_keys && systemctl restart sshd
```

Do **not** confuse this with the legacy VPS `129.121.186.158`, which uses the different local
key `~/.ssh/pagal-deploy` (`pagalpagal-admin-deploy`). A mistaken deployment there was reverted
back to commit `4e04909`.

- `scripts/setup-server.sh` — installs nginx/pm2, clones/pulls repo, `npm ci && npm run build`,
  creates Postgres role/DB, applies `db/schema.sql` only if `public.profiles` is absent
  (preserves data), seeds admin via `db/admin.sql`, writes `backend/.env`, starts
  `pm2 start ecosystem.config.js --env production`, renders nginx site, sets DuckDNS cron,
  checks `/health`.
- `scripts/update.sh` — pull `--ff-only`, rebuild, restart PM2, health check (no DB changes).
- `scripts/smoke.sh` — `/health`, admin login, public listings.
- `scripts/seed-demo.sh` — applies `db/demo-seed.sql` with stable UUIDs
  (`00000000-0000-4000-8000-…`) so it can delete only its own rows.
- `configure-duckdns.sh` / `duckdns-update.sh` — DuckDNS token storage and 5-min cron.
- `ecosystem.config.js` — PM2 process `land-app`, port 3000, logs `/var/log/land-app/`.
- `nginx-land-app.conf` — port 80, `client_max_body_size 12m`, reverse proxy to
  `127.0.0.1:3000`, selects this backend by `Host` header. HTTPS via optional certbot.

---

## 7. Tests & verification

**No automated tests exist** — no Jest/Vitest/Detox/Cypress/Playwright, no `__tests__`, no CI
workflows. Verification options:

- `cd backend && npx tsc --noEmit` — passes cleanly.
- `npm run typecheck` (mobile) — README says it passes; could not verify locally because
  `mobile/node_modules` was absent.
- `deploy/scripts/smoke.sh` on the server.
- Manual demo flows; reset via `ProfileScreen → Reset demo account`.

If adding tests, introduce the framework deliberately — there is no existing harness to extend.

---

## 8. Known bugs & gotchas (verify before "fixing")

1. **`/profile` route mismatch (real mode broken for session restore).** Backend defines
   `GET '/profile'` inside `authRouter`, which is mounted at `/auth` → actual URL
   **`/auth/profile`**. Mobile calls `/profile` in `context/AuthContext.tsx:74` and
   `services/api.ts:72,82`. In real mode, restoring a session clears the token and
   current-user lookups 404. Fix by changing mobile calls to `/auth/profile` (or add a
   root-level alias in `app.ts`). Do not "fix" the backend route path to `/profile` without
   checking all callers.
2. **Demo admin login is not validated.** `AuthContext.adminLogin` demo branch accepts any
   non-empty email/password and never calls `demoStore.demoSignInAdmin()` (which does
   validate). Demo-mode only.
3. **Role claims go stale.** JWT carries `role`; `PUT /admin/users/:id/role` changes the DB
   but not issued tokens, and there is no mobile caller. Self-service role change via
   `/auth/update-profile` re-signs the token and is the supported path.
4. **`resubmit` uses `SELECT … FOR UPDATE` outside a transaction** — lock released
   immediately; concurrent submissions can race. The free-listing submit path uses
   `withTransaction` correctly.
5. **Image-count constraint is DB-side only** — `validateListingBody()` doesn't enforce ≥4
   images; a direct API client can create a short draft and get a 500 on submit.
6. **`startListingCheckout` checks `data.already_paid`, which the backend never returns** —
   backend returns 409 for an already-submitted draft; mobile falls through to a broken
   Razorpay session.
7. **Stale `backend/dist/src/` tree** from an older tsconfig — don't debug/edit compiled files.
8. **README staleness:** it mentions `EXPO_PUBLIC_OTP_PROVIDER`, lists Razorpay keys as Expo
   vars, and references Supabase Edge-Function-era file comments. Source code is authoritative.
10. **Google Maps billing changed on 1 Mar 2025:** the old $200/month credit was replaced by
   per-SKU free usage (10,000 events/mo globally; 70,000 for India-billed accounts). Map
   loads without a Map ID bill to a no-cost SKU. Only enable SDKs the app uses (currently
   Maps SDK for Android; iOS uses Apple Maps) and restrict the key by package + SHA-1.
9. Cleartext HTTP is enabled app-wide by `plugins/withCleartextTraffic.js` until HTTPS is set up.

## 9. When making changes

- Keep strict TypeScript clean (`npx tsc --noEmit` in both `backend/` and `mobile/`).
- Implement **both** demo and real branches in `mobile/src/services/api.ts` for any new
  data operation; keep demo constants in `lib/env.ts`.
- Use parameterized SQL and `withTransaction()` for multi-step writes; never hand-edit SQL
  result mappers inconsistently — extend `utils/mappers.ts`.
- Verify Razorpay signature paths use `safeEqual()` and keep the webhook on the raw-body
  route before `express.json()`.
- Preserve the deploy scripts' idempotency and their "don't disturb the other app on port
  4000" assumption.
- Prefer placeholders over real secrets in any output or documentation.
