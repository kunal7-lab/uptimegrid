# UPTIMEGRID — Final Project Readiness Audit & Deployment Checklist

**Audit Scope:** Complete static + test verification audit of `frontend/`, `backend/`, and repository root configuration.  
**Important Accuracy Note:** No raw secrets, passwords, API keys, or tokens appear in this document. Live MongoDB Atlas connectivity and live Gemini API connectivity are currently blocked/unconfigured in this environment, so database-backed end-to-end runtime flows against Atlas have not yet executed against a live cluster.

---

## 1. Executive Summary

| Area | Verified Status | Deployment Readiness |
|---|---|---|
| Backend Modular Monolith (`Express 5`, ESM) | Implemented (11 controllers, 12 models, 13 routers) | Ready once MongoDB Atlas IP access is restored |
| Frontend React 19 + Vite 8 + Tailwind v4 SPA | Implemented (21 lazy/routed pages + landing page) | Production build succeeds (`vite build`, 0 warnings) |
| Frontend ↔ Backend API Layer | Implemented (`Axios` + single-flight JWT refresh + `Socket.IO`) | Needs production `VITE_API_BASE_URL` & `VITE_SOCKET_URL` |
| MongoDB Atlas Connection | Code fixed for Windows DNS SRV (`127.0.0.1` fallback); **Atlas TLS Alert 80 blocked** | **Critical Blocker** — verify Atlas IP Access List (`27.97.181.131`) & Cluster0 Active status |
| Optional SaaS Add-ons (Google Sign-In, FCM, Cloudinary, Geoapify, Resend, Upstash Redis, Turnstile, Sentry) | **Not implemented** in repository | Optional / future roadmap — not needed for core launch |
| Automated Tests | Backend: **18 files, 64/64 passed** (models mocked in integration tests)<br>Frontend: **7 files, 13/13 passed** + ESLint `0` errors + Playwright responsive check | Passing within mocked/offline scope |

---

## 2. Detailed Feature & Integration Audit

For every audited area below, the nine required readiness dimensions are documented based strictly on inspected source files, test outputs, and masked `.env` checks.

### 2.1 Frontend and Backend API Connectivity
- **1. Current implementation status:** Implemented end-to-end in code.
- **2. Actual integration code exists:** Yes — `frontend/src/services/apiClient.js` (Axios with `withCredentials: true`, single-flight `POST /auth/refresh`, `Idempotency-Key` support), `frontend/src/services/api.js` (all 12 API groups), `backend/src/app.js` (mounted at `/api` and `/api/${env.API_VERSION}` with CORS allowlist).
- **3. Credentials configured:** `backend/.env` has `PORT`, `API_VERSION`, `CLIENT_URL` set. `frontend/.env` does **not** exist yet (`frontend/src/config/env.js` falls back to `http://localhost:5000/api`).
- **4. Tested:** Frontend API error normalization & mocked integration flows verified in Vitest; backend CORS/JSON envelopes tested in Supertest (`tests/integration/health.test.js`, `auth-rbac.test.js`). Live browser-to-Atlas-backed API round-trip is **not yet tested** due to MongoDB block.
- **5. Work remaining:** Create production `frontend/.env` (or hosting env vars) pointing `VITE_API_BASE_URL` and `VITE_SOCKET_URL` to the deployed backend HTTPS URL, and set `CLIENT_URL` on backend to the deployed frontend URL.
- **6. Manual configuration required:** Yes (environment variables at hosting provider).
- **7. Required environment variable names:** `VITE_API_BASE_URL`, `VITE_SOCKET_URL`, `VITE_APP_NAME`, `CLIENT_URL`, `PORT`, `API_VERSION`.
- **8. Depends on MongoDB:** Health endpoint (`/api/health`) does not; `/api/ready` and all domain APIs require MongoDB.
- **9. Mandatory or optional:** **Mandatory**.

### 2.2 MongoDB (Mongoose + MongoDB Atlas)
- **1. Current implementation status:** Implemented (`backend/src/config/database.js`), with Windows c-ares DNS SRV loopback fallback (`127.0.0.1` → `1.1.1.1,8.8.8.8`), `family: 4` for `mongodb+srv://`, `dbName: 'uptimegrid'` fallback, transaction detection (`runInTransaction`), and credential masking (`sanitizeMongoUri`).
- **2. Actual integration code exists:** Yes (`mongoose@9.13.6`, `backend/src/config/database.js`, `backend/src/server.js`, `backend/scripts/seed.js`).
- **3. Credentials configured:** `MONGODB_URI` is set in `backend/.env` (valid `mongodb+srv://` format targeting `cluster0.c4okqzx.mongodb.net`, currently omitting `/uptimegrid` path which `database.js` handles via `dbName: 'uptimegrid'`). `MONGO_SUPPORTS_TRANSACTIONS` is set (`false`).
- **4. Tested:** DNS SRV fallback & URI sanitization unit-tested (`tests/unit/database.test.js`). Live Atlas connection **failed** at TLS handshake (`ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR` / `SSL alert number 80`) from egress IP `27.97.181.131` across all 3 shards (`159.41.196.19`, `.35`, `.47`).
- **5. Work remaining:** Allow current public IP / deployment IPs in MongoDB Atlas Network Access, verify Cluster0 is Active (not paused), re-verify `connectDatabase()`, and run `npm run seed` in `backend/` against a non-production database if demo data is desired. Also consider appending `/uptimegrid?retryWrites=true&w=majority` explicitly in `MONGODB_URI` and setting `MONGO_SUPPORTS_TRANSACTIONS=true` on Atlas replica sets.
- **6. Manual configuration required:** **Yes (Urgent)** — Atlas Network Access & Cluster status check.
- **7. Required environment variable names:** `MONGODB_URI`, `MONGO_SUPPORTS_TRANSACTIONS`, `MONGO_DNS_SERVERS` (optional override).
- **8. Depends on MongoDB:** Is MongoDB itself.
- **9. Mandatory or optional:** **Mandatory**.

### 2.3 Google Sign-In (OAuth)
- **1. Current implementation status:** **Not implemented**.
- **2. Actual integration code exists:** No (`0` references in `backend/src`, `frontend/src`, or `package.json`).
- **3. Credentials configured:** None.
- **4. Tested:** Not applicable.
- **5. Work remaining:** Decide whether email/password JWT login suffices for deployment; if Google OAuth is required post-launch, add `@react-oauth/google` + `google-auth-library` + backend `/api/auth/google` verification endpoint.
- **6. Manual configuration required:** Only if implemented later (Google Cloud OAuth 2.0 Client ID).
- **7. Required environment variable names:** None currently used (would require e.g. `GOOGLE_CLIENT_ID`, `VITE_GOOGLE_CLIENT_ID`).
- **8. Depends on MongoDB:** Would require MongoDB `User` lookup/creation if added.
- **9. Mandatory or optional:** **Optional** (email/password JWT auth is already complete).

### 2.4 JWT Authentication & Session Rotation
- **1. Current implementation status:** Implemented across backend & frontend.
- **2. Actual integration code exists:** Yes — `backend/src/utils/jwt.js`, `backend/src/utils/password.js` (`bcryptjs`), `backend/src/services/auth.service.js`, `backend/src/models/RefreshSession.model.js` (SHA-256 token hash + reuse-family detection + TTL index), `backend/src/middlewares/auth.js`, `frontend/src/store/authSlice.js`, `frontend/src/services/apiClient.js`, `LoginPage.jsx`, `RegisterPage.jsx`, `SettingsPage.jsx`.
- **3. Credentials configured:** `JWT_SECRET` (len 128), `JWT_REFRESH_SECRET` (len 128), `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `COOKIE_SECURE`, `COOKIE_SAME_SITE` are all set in `backend/.env`.
- **4. Tested:** Unit-tested (`tests/unit/auth.utils.test.js`) and mocked Supertest tested (`tests/integration/auth-rbac.test.js`, covering role blocking, refresh token purpose enforcement, reuse revocation, and IDOR). Frontend login validation & `ProtectedRoute` tested (`frontend/tests/auth.test.jsx`). Live DB auth flow untested due to MongoDB block.
- **5. Work remaining:** Verify login/register/refresh/logout end-to-end once MongoDB Atlas connects. For cross-domain production HTTPS, set `COOKIE_SECURE=true` and `COOKIE_SAME_SITE=none`.
- **6. Manual configuration required:** Yes, for production cookie flags (`COOKIE_SECURE`, `COOKIE_SAME_SITE`) and generating fresh production-only `JWT_SECRET` / `JWT_REFRESH_SECRET` (32+ chars).
- **7. Required environment variable names:** `JWT_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `COOKIE_SECURE`, `COOKIE_SAME_SITE`.
- **8. Depends on MongoDB:** Yes (`User`, `RefreshSession`, `AuditLog`).
- **9. Mandatory or optional:** **Mandatory**.

### 2.5 Firebase Cloud Messaging (FCM)
- **1. Current implementation status:** **Not implemented**.
- **2. Actual integration code exists:** No (`0` references). In-app real-time notifications use Socket.IO + MongoDB `Notification` model instead.
- **3. Credentials configured:** None.
- **4. Tested:** Not applicable.
- **5. Work remaining:** None for current launch unless mobile/background Web Push notifications are added later.
- **6. Manual configuration required:** Only if FCM is added later.
- **7. Required environment variable names:** None currently used.
- **8. Depends on MongoDB:** Only if storing device push tokens in `User`.
- **9. Mandatory or optional:** **Optional**.

### 2.6 Gemini AI (Natural-Language Requirement Extraction)
- **1. Current implementation status:** Implemented with automatic deterministic fallback.
- **2. Actual integration code exists:** Yes — `backend/src/services/aiExtraction.service.js` (`@google/genai` `GoogleGenAI`, JSON response schema, timeout guard, Zod `extractedRequirementSchema` validation, plus `extractRequirementsDeterministically()`), wired to `POST /api/search/extract` and `POST /api/search`, and consumed by `SearchPage.jsx`, `CreateEmergencyPage.jsx`, and `LandingPage.jsx`.
- **3. Credentials configured:** `GEMINI_API_KEY` is **EMPTY** in `backend/.env`. `GEMINI_MODEL` and `GEMINI_TIMEOUT_MS` are set.
- **4. Tested:** Deterministic fallback & Zod schema coercion tested (`tests/unit/aiExtraction.test.js`, `tests/integration/search.test.js`). **Live Gemini API calls have NOT been tested** because `GEMINI_API_KEY` is empty.
- **5. Work remaining:** Obtain a Google AI Studio key for `GEMINI_API_KEY` if AI-powered extraction is desired in production, and verify `/api/search/extract` returns `extractionSource: 'gemini'`. Without it, deterministic regex/keyword extraction operates safely.
- **6. Manual configuration required:** Optional — add `GEMINI_API_KEY` from Google AI Studio.
- **7. Required environment variable names:** `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS`.
- **8. Depends on MongoDB:** `POST /api/search/extract` does **not** depend on MongoDB; `POST /api/search` depends on MongoDB `Inventory`.
- **9. Mandatory or optional:** **Optional** (deterministic fallback prevents breakage, though `GEMINI_API_KEY` enhances hackathon demo quality).

### 2.7 Cloudinary (Image / File Storage)
- **1. Current implementation status:** **Not implemented**.
- **2. Actual integration code exists:** No (`0` references). CSV uploads (`backend/src/middlewares/upload.js`) use `multer.memoryStorage()` capped at 2 MB in memory and do not persist files externally.
- **3. Credentials configured:** None.
- **4. Tested:** Not applicable.
- **5. Work remaining:** None unless user avatars or spare-part image uploads are added later (currently part cards use technical metadata and `ExplodedBearingVisual` SVG).
- **6. Manual configuration required:** Only if added later.
- **7. Required environment variable names:** None currently used.
- **8. Depends on MongoDB:** Only if saving uploaded image URLs on `SparePart`/`Organization`.
- **9. Mandatory or optional:** **Optional**.

### 2.8 Geoapify and Maps
- **1. Current implementation status:** **Geoapify is NOT implemented.** Maps **ARE implemented** using **Leaflet + React-Leaflet + OpenStreetMap tiles** plus Haversine straight-line distance calculation (`backend/src/utils/geo.js`).
- **2. Actual integration code exists:** Yes for Leaflet/OSM (`frontend/src/features/suppliers/SupplierMap.jsx`, `SuppliersPage.jsx`, `SupplierDetailPage.jsx`); No for Geoapify (`0` references).
- **3. Credentials configured:** None required for OpenStreetMap standard tiles (attribution included in `SupplierMap.jsx`).
- **4. Tested:** `SuppliersPage` and `SupplierMap` compile cleanly and render in Playwright without overflow/console errors; live supplier markers depend on backend `GET /api/suppliers`. Note: high-traffic production apps should be aware of OpenStreetMap's tile usage policy if scaling significantly.
- **5. Work remaining:** None for OSM/Leaflet; optional Geoapify/MapTiler tile URL swap only if high-volume commercial map tiles or road-routing ETA are needed later.
- **6. Manual configuration required:** None currently.
- **7. Required environment variable names:** None currently used.
- **8. Depends on MongoDB:** Map component renders without DB; supplier pins come from MongoDB `SupplierProfile` (`2dsphere` index).
- **9. Mandatory or optional:** Maps (**Implemented, no key needed**); Geoapify (**Optional / Not used**).

### 2.9 Resend (Transactional Email)
- **1. Current implementation status:** **Not implemented**.
- **2. Actual integration code exists:** No (`0` references). No password-reset email or email verification workflow exists.
- **3. Credentials configured:** None.
- **4. Tested:** Not applicable.
- **5. Work remaining:** None required for current scope (notifications are in-app via Socket.IO + MongoDB `Notification`). Add Resend only if email password-reset or email SOS alerts are desired later.
- **6. Manual configuration required:** Only if implemented later.
- **7. Required environment variable names:** None currently used.
- **8. Depends on MongoDB:** Indirectly (e.g., reset tokens if implemented).
- **9. Mandatory or optional:** **Optional**.

### 2.10 Upstash Redis (Caching / Distributed Rate Limiting)
- **1. Current implementation status:** **Not implemented**.
- **2. Actual integration code exists:** No (`0` references). Rate limiting (`backend/src/middlewares/rateLimiter.js`) uses `express-rate-limit` in-memory store, and reservation expiry (`backend/src/jobs/reservationExpiry.job.js`) uses `setInterval`.
- **3. Credentials configured:** None.
- **4. Tested:** Rate limiter runs in Express pipeline; single-instance deployment works without Redis. Note: multi-instance horizontal scaling would not share in-memory rate-limit counters or Socket.IO adapter state without Redis.
- **5. Work remaining:** Keep single backend instance for deployment tonight, or add Redis later if scaling horizontally.
- **6. Manual configuration required:** None for single-instance deployment.
- **7. Required environment variable names:** None currently used.
- **8. Depends on MongoDB:** No.
- **9. Mandatory or optional:** **Optional**.

### 2.11 Cloudflare Turnstile (Bot Protection)
- **1. Current implementation status:** **Not implemented**.
- **2. Actual integration code exists:** No (`0` references). Public auth endpoints rely on `authRateLimiter` (20 attempts per 15 min) instead.
- **3. Credentials configured:** None.
- **4. Tested:** Not applicable.
- **5. Work remaining:** Optional hardening post-launch if public registration spam occurs.
- **6. Manual configuration required:** Only if implemented later.
- **7. Required environment variable names:** None currently used.
- **8. Depends on MongoDB:** No.
- **9. Mandatory or optional:** **Optional**.

### 2.12 Socket.IO (Real-Time Updates & Notifications)
- **1. Current implementation status:** Implemented across backend & frontend.
- **2. Actual integration code exists:** Yes — `backend/src/sockets/index.js` (`authenticateSocket`, org & user rooms `org:<id>`, `user:<id>`, role rooms, listening to `domainEvents`), `frontend/src/services/socketClient.js`, and `AppLifecycle` in `frontend/src/App.jsx` (subscribing to `notification:new`, `emergency:*`, `reservation:updated`, `inventory:stock_confirmed`, `resource:transfer` + REST re-sync on reconnect).
- **3. Credentials configured:** Uses `JWT_SECRET` (set), `CLIENT_URL` (set), and `VITE_SOCKET_URL` (fallback `http://localhost:5000` in dev; needs explicit `VITE_SOCKET_URL` in production).
- **4. Tested:** Socket auth handshake (`authenticateSocket`) tested (`backend/tests/integration/socket-auth.test.js`); notification UI tested (`frontend/tests/notifications-dashboard.test.jsx`). Live WebSocket connection across frontend & backend **not yet tested** end-to-end due to MongoDB block.
- **5. Work remaining:** Verify real-time room event delivery against running backend + MongoDB; ensure deployment host supports WebSockets (`wss://`).
- **6. Manual configuration required:** Set `VITE_SOCKET_URL` on frontend hosting and `CLIENT_URL` on backend hosting.
- **7. Required environment variable names:** `VITE_SOCKET_URL`, `CLIENT_URL`, `JWT_SECRET`.
- **8. Depends on MongoDB:** Socket auth queries MongoDB `User`, and events persist `Notification` documents in MongoDB.
- **9. Mandatory or optional:** **Mandatory** for real-time SOS/notifications (REST fallback also recovers missed updates).

### 2.13 Redux (Frontend State Management)
- **1. Current implementation status:** Implemented.
- **2. Actual integration code exists:** Yes — `frontend/src/store/index.js`, `authSlice.js`, `notificationsSlice.js`, `searchSlice.js`.
- **3. Credentials configured:** None required.
- **4. Tested:** Covered across `frontend/tests/*.jsx` (auth, notifications-dashboard, search).
- **5. Work remaining:** None.
- **6. Manual configuration required:** No.
- **7. Required environment variable names:** None.
- **8. Depends on MongoDB:** Indirectly via API data fetched into Redux thunks.
- **9. Mandatory or optional:** **Mandatory** (core frontend state).

### 2.14 Sentry (Error Tracking)
- **1. Current implementation status:** **Not implemented**.
- **2. Actual integration code exists:** No (`0` references). Errors are handled by structured JSON logging (`backend/src/utils/logger.js`), centralized Express `errorHandler`, and React `ErrorBoundary.jsx`.
- **3. Credentials configured:** None.
- **4. Tested:** ErrorBoundary & Express error envelopes tested; Sentry not present.
- **5. Work remaining:** Optional post-launch observability upgrade.
- **6. Manual configuration required:** Only if Sentry is added later.
- **7. Required environment variable names:** None currently used.
- **8. Depends on MongoDB:** No.
- **9. Mandatory or optional:** **Optional**.

### 2.15 Security Middleware & Hardening
- **1. Current implementation status:** Implemented.
- **2. Actual integration code exists:** Yes — `helmet()`, `cors()` allowlist, `express.json({ limit: '1mb' })`, `cookieParser()`, `sanitizeMiddleware` (strips `$` / `.` Mongo operators recursively), `requestIdMiddleware`, `requestLoggerMiddleware` with `redactSensitive()`, `apiRateLimiter` & `authRateLimiter`, `validate()` Zod validation, `uploadCsvMiddleware` (2 MB `.csv` filter), RBAC & org ownership guards.
- **3. Credentials configured:** `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX`, `CLIENT_URL`, `COOKIE_SECURE`, `COOKIE_SAME_SITE` set in `backend/.env`.
- **4. Tested:** Tested in `tests/unit/sanitize.test.js`, `tests/integration/auth-rbac.test.js`, `tests/integration/inventory.test.js`, `tests/integration/health.test.js`.
- **5. Work remaining:** Set `NODE_ENV=production`, `COOKIE_SECURE=true`, exact HTTPS `CLIENT_URL`, and `LOG_LEVEL=info` in production environment. Note: in `backend/src/app.js`, rate limiter & CORS origin check reject unknown origins with generic `Error('Not allowed by CORS')` → handled by Express error middleware.
- **6. Manual configuration required:** Yes (production env values).
- **7. Required environment variable names:** `NODE_ENV`, `CLIENT_URL`, `COOKIE_SECURE`, `COOKIE_SAME_SITE`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX`.
- **8. Depends on MongoDB:** No (except RBAC/token checks query `User`/`RefreshSession`).
- **9. Mandatory or optional:** **Mandatory**.

### 2.16 All Frontend Pages, Buttons, and Forms
- **1. Current implementation status:** Implemented across 21 routed pages (`LandingPage`, `LoginPage`, `RegisterPage`, `OnboardingPage`, `SettingsPage`, `SearchPage`, `PartDetailPage`, `SuppliersPage`, `SupplierDetailPage`, `EmergencyListPage`, `CreateEmergencyPage`, `EmergencyDetailPage`, `ReservationsPage`, `ResourceSharingPage`, `InventoryPage`, `AnalyticsPage`, `RoleDashboardPage`, `AdminDashboardPage`, `NotificationsPage`, `UnauthorizedPage`, `NotFoundPage`) plus shared layout/UI widgets (`PublicNavbar`, `Footer`, `DashboardLayout`, `NotificationCenter`, `DowntimeCalculatorWidget`, `ExplodedBearingVisual`).
- **2. Actual integration code exists:** Yes, all routes/pages/forms exist. **Observed gaps/notes:**
  - `frontend/index.html` references `<link rel="icon" type="image/svg+xml" href="/favicon.svg" />`, while `frontend/public/favicon.svg` and `frontend/public/icons.svg` are currently deleted in git status (`frontend/public/` is empty), causing a 404 for `/favicon.svg`.
  - `AdminDashboardPage.jsx` explicitly notes unavailable backend endpoints (`GET /api/admin/users`, `GET /api/admin/organizations`, `GET /api/admin/audit-logs`), while supplier verification (`PATCH /api/suppliers/:id`), readiness (`/api/ready`), and platform analytics work.
  - `ResourceSharingPage.jsx` explicitly notes `GET /api/resources/transfers` (historical list) is not exposed by the backend; session transfers and `PATCH /api/resources/transfers/:transferId/decide` work.
- **3. Credentials configured:** No frontend API secrets required (`VITE_API_BASE_URL` / `VITE_SOCKET_URL` needed at build time for prod).
- **4. Tested:** Vitest/RTL (`7` files, `13` tests), ESLint (`0` errors/warnings), Vite production build (`dist/`), and Playwright + headless Edge verification across `/`, `/search`, `/suppliers`, `/login`, `/register` at `360px`, `768px`, `1024px`, `1440px` (`0` overflow failures, `0` JS errors). Authenticated `/app/*` live browser flows have **not yet been verified** end-to-end against a live backend + MongoDB.
- **5. Work remaining:** Restore/add `frontend/public/favicon.svg`; verify authenticated `/app/*` pages in browser once MongoDB is connected.
- **6. Manual configuration required:** Set Vite env vars before production build.
- **7. Required environment variable names:** `VITE_API_BASE_URL`, `VITE_SOCKET_URL`, `VITE_APP_NAME`.
- **8. Depends on MongoDB:** Public landing UI & client-side calculator preview work without MongoDB; all persisted workflows require MongoDB.
- **9. Mandatory or optional:** **Mandatory** (missing favicon is minor/cosmetic).

### 2.17 Database Models
- **1. Current implementation status:** Implemented (12 Mongoose models + GeoJSON `geoPoint.schema.js`): `User`, `Organization`, `SupplierProfile`, `SparePart`, `Inventory`, `EmergencyRequest`, `SupplierResponse`, `Reservation`, `ResourceTransfer`, `Notification`, `AuditLog`, `RefreshSession`.
- **2. Actual integration code exists:** Yes (`backend/src/models/*`).
- **3. Credentials configured:** Uses `MONGODB_URI`.
- **4. Tested:** Schema constraints tested indirectly via mocked unit/integration suites and static imports; **live MongoDB index creation (`2dsphere`, compound unique indexes, TTL) has not been executed** against Atlas yet.
- **5. Work remaining:** Connect to Atlas and run `seed.js` / server startup to verify index creation and schema operations on live MongoDB.
- **6. Manual configuration required:** Blocked only on Atlas connection.
- **7. Required environment variable names:** `MONGODB_URI`.
- **8. Depends on MongoDB:** Yes.
- **9. Mandatory or optional:** **Mandatory**.

### 2.18 Emergency SOS Workflow
- **1. Current implementation status:** Implemented (`OPEN → QUOTED → RESERVED → DISPATCHED → DELIVERED → CLOSED`, plus `CANCELLED`, `EXPIRED`).
- **2. Actual integration code exists:** Yes — `emergency.routes.js`, `emergency.controller.js`, `emergency.service.js`, `EmergencyRequest.model.js`, `SupplierResponse.model.js`, and frontend `EmergencyListPage.jsx`, `CreateEmergencyPage.jsx`, `EmergencyDetailPage.jsx`.
- **3. Credentials configured:** Uses `MONGODB_URI`, `JWT_SECRET`, Socket.IO.
- **4. Tested:** State transitions, duplicate quotation acceptance prevention, and closed-request quote blocking tested via mocked Supertest & unit tests (`tests/unit/emergencyStateMachine.test.js`, `tests/integration/reservation-concurrency.test.js`, `frontend/tests/emergency.test.jsx`). Live Atlas workflow untested.
- **5. Work remaining:** End-to-end live verification (create SOS → supplier quote → accept & lock stock → dispatch → deliver → close) once Atlas connects.
- **6. Manual configuration required:** Only MongoDB Atlas access.
- **7. Required environment variable names:** `MONGODB_URI`, `JWT_SECRET`, `CLIENT_URL`.
- **8. Depends on MongoDB:** Yes.
- **9. Mandatory or optional:** **Mandatory** (core hackathon workflow).

### 2.19 Supplier Discovery
- **1. Current implementation status:** Implemented.
- **2. Actual integration code exists:** Yes — `supplier.routes.js`, `supplier.service.js`, `geo.js`, `SupplierProfile.model.js` (`2dsphere` index), `SuppliersPage.jsx`, `SupplierMap.jsx`, `SupplierDetailPage.jsx`. Prevents suppliers from self-assigning `VERIFIED` status.
- **3. Credentials configured:** Uses `MONGODB_URI`. Map tiles use public OpenStreetMap URL.
- **4. Tested:** Self-verification block and IDOR ownership tested in `tests/integration/auth-rbac.test.js`; Haversine ranking proximity tested in `tests/unit/ranking.test.js`. Live geospatial `$geoNear`/`$near` query untested against Atlas.
- **5. Work remaining:** Verify `GET /api/suppliers` with lat/lng/radius against seeded Atlas data.
- **6. Manual configuration required:** Only MongoDB Atlas access.
- **7. Required environment variable names:** `MONGODB_URI`.
- **8. Depends on MongoDB:** Yes.
- **9. Mandatory or optional:** **Mandatory**.

### 2.20 Inventory Management & CSV Import
- **1. Current implementation status:** Implemented (`SparePart` & `Inventory` CRUD, low-stock threshold detection, stock confirmation timestamps, `stockConfidence.service.js`, `csvImport.service.js` with `papaparse` + `multer`, sample CSV download on frontend).
- **2. Actual integration code exists:** Yes — `inventory.routes.js`, `part.routes.js`, `inventory.service.js`, `csvImport.service.js`, `stockConfidence.service.js`, `InventoryPage.jsx`, `StockConfidenceBadge.jsx`.
- **3. Credentials configured:** Uses `MONGODB_URI`.
- **4. Tested:** Tested in `tests/unit/csvImport.test.js`, `tests/unit/stockConfidence.test.js`, `tests/integration/inventory.test.js`, and `frontend/tests/inventory-reservations.test.jsx`. Live MongoDB persistence untested.
- **5. Work remaining:** Verify live CSV upload & atomic stock confirmation once Atlas connects.
- **6. Manual configuration required:** Only MongoDB Atlas access.
- **7. Required environment variable names:** `MONGODB_URI`.
- **8. Depends on MongoDB:** Yes.
- **9. Mandatory or optional:** **Mandatory**.

### 2.21 Reservations, Quotations & Resource Sharing
- **1. Current implementation status:** Implemented with atomic `findOneAndUpdate` stock holds (`reservedQuantity`), compensating rollback on standalone DB, `runInTransaction` when replica set is active, `Idempotency-Key` support, reservation expiry job (`jobs/reservationExpiry.job.js`), and inter-factory `ResourceTransfer` workflow.
- **2. Actual integration code exists:** Yes — `reservation.service.js`, `reservation.routes.js`, `resourceSharing.service.js`, `resourceSharing.routes.js`, `ReservationsPage.jsx`, `ResourceSharingPage.jsx`.
- **3. Credentials configured:** `MONGODB_URI`, `MONGO_SUPPORTS_TRANSACTIONS` (set to `false` in `backend/.env`; should be `true` on MongoDB Atlas M0/replica set!).
- **4. Tested:** Concurrency/oversell prevention & idempotency tested with mocks (`tests/integration/reservation-concurrency.test.js`, `frontend/tests/inventory-reservations.test.jsx`). **True simultaneous MongoDB Atlas replica-set transaction verification not yet run.**
- **5. Work remaining:** Verify multi-document reservations on live Atlas (`MONGO_SUPPORTS_TRANSACTIONS=true` since Atlas clusters are replica sets).
- **6. Manual configuration required:** Update `MONGO_SUPPORTS_TRANSACTIONS=true` once connected to Atlas replica set (auto-detection also runs via `hello` command if `false`).
- **7. Required environment variable names:** `MONGODB_URI`, `MONGO_SUPPORTS_TRANSACTIONS`.
- **8. Depends on MongoDB:** Yes.
- **9. Mandatory or optional:** Reservations & quotations (**Mandatory**); Resource Sharing (**Implemented, secondary workflow**).

### 2.22 Analytics & Downtime Calculator
- **1. Current implementation status:** Implemented.
- **2. Actual integration code exists:** Yes — `analytics.routes.js`, `analytics.service.js` (MongoDB aggregation pipelines), `downtime.service.js` (deterministic math), `AnalyticsPage.jsx` (`recharts`), `RoleDashboardPage.jsx`, `DowntimeCalculatorWidget.jsx`.
- **3. Credentials configured:** Uses `MONGODB_URI`.
- **4. Tested:** Tested in `tests/unit/downtime.test.js` and `tests/integration/analytics-notifications.test.js`. Live aggregation pipelines untested against Atlas.
- **5. Work remaining:** Verify dashboard & analytics aggregation endpoints once Atlas has seeded data.
- **6. Manual configuration required:** Only MongoDB Atlas access.
- **7. Required environment variable names:** `MONGODB_URI`.
- **8. Depends on MongoDB:** Calculator formula (`POST /api/analytics/downtime/calculate`) works statelessly; overview/suppliers/inventory/downtime endpoints require MongoDB.
- **9. Mandatory or optional:** **Mandatory** for operational dashboards.

### 2.23 Automated Tests
- **1. Current implementation status:** Implemented in both `backend/tests/` and `frontend/tests/`.
- **2. Actual integration code exists:** Yes — 18 backend Vitest test files, 7 frontend Vitest/RTL test files. Root `package.json` `"test"` script is still the npm placeholder (`echo "Error: no test specified" && exit 1`).
- **3. Credentials configured:** Tests run safely with isolated test defaults (`NODE_ENV=test`), requiring no production secrets.
- **4. Tested (Verified in this session):**
  - `backend`: `npm test` → **18 files passed, 64/64 tests passed** (note: integration tests mock Mongoose models).
  - `frontend`: `npm test` → **7 files passed, 13/13 tests passed**; `npm run lint` → **0 errors, 0 warnings**; `npm run build` → **succeeded in 2.31s**.
  - Playwright + headless Edge UI check verified 5 public routes across 4 responsive widths (`360px`–`1440px`).
- **5. Work remaining:** Add post-Atlas-fix smoke test against live/seeded database; optionally wire root `package.json` scripts cleanly if monorepo orchestration is desired.
- **6. Manual configuration required:** None for unit/mocked suite.
- **7. Required environment variable names:** None (`NODE_ENV=test` defaults apply).
- **8. Depends on MongoDB:** Current mocked test suites do **not** depend on live MongoDB; real E2E smoke testing does.
- **9. Mandatory or optional:** **Mandatory** gate before deployment.

### 2.24 Production Deployment Configuration
- **1. Current implementation status:** **Partial / Not yet configured for a specific host.** `.env.example` templates exist in both `backend/` and `frontend/`, but no host manifests (`vercel.json`, `netlify.toml`, `render.yaml`, `Dockerfile`, or `.github/workflows/`) exist, and `frontend/.env` does not exist.
- **2. Actual integration code exists:** Backend `startServer()` and graceful `shutdown()` work cleanly; frontend builds static SPA assets into `frontend/dist/`. Note: SPA client routes (`/login`, `/search`, `/app/*`) require rewrite rules (`/* -> /index.html`) on static hosts like Vercel/Netlify!
- **3. Credentials configured:** `backend/.env` currently uses local development values (`NODE_ENV=development`, `CLIENT_URL=http://localhost:5173`, `COOKIE_SECURE=false`, `COOKIE_SAME_SITE=lax`).
- **4. Tested:** `vite build` succeeds; `backend` starts on port `5000` (fails only on Atlas connection when `NODE_ENV=production` triggers `process.exit(1)`).
- **5. Work remaining:**
  - Create SPA fallback rewrite config (e.g., `frontend/vercel.json`) if deploying frontend to Vercel/Netlify.
  - Set production env vars on backend host (`Render`/`Railway`/`Fly`) and frontend host (`Vercel`/`Netlify`).
  - Restore `frontend/public/favicon.svg`.
  - Commit and merge reviewed changes cleanly when approved.
- **6. Manual configuration required:** Yes (cloud hosting setup + production env vars).
- **7. Required environment variable names:**
  - **Backend Production:** `NODE_ENV=production`, `PORT`, `API_VERSION=v1`, `LOG_LEVEL=info`, `MONGODB_URI`, `MONGO_SUPPORTS_TRANSACTIONS=true`, `JWT_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=none` (if frontend & backend are on different domains; `lax` if same-site), `CLIENT_URL`, `RATE_LIMIT_WINDOW_MS`, `RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX`, `GEMINI_API_KEY` (optional), `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS`.
  - **Frontend Production Build:** `VITE_API_BASE_URL`, `VITE_SOCKET_URL`, `VITE_APP_NAME`.
- **8. Depends on MongoDB:** Yes — in `NODE_ENV=production`, `backend/src/server.js` intentionally exits (`process.exit(1)`) if `connectDatabase()` fails.
- **9. Mandatory or optional:** **Mandatory** before going live tonight.

---

## 3. Feature Dependency & Deployment Priority Matrix

| Feature / Service | Code Exists? | Env Vars Configured? | Tested? | Depends on MongoDB? | Priority |
|---|---|---|---|---|---|
| MongoDB Atlas (`Cluster0`) | Yes | `MONGODB_URI` set (add `/uptimegrid`) | DNS fixed; TLS blocked (`Alert 80`) | N/A | **P0 Mandatory** |
| JWT Auth + RBAC + Refresh Rotation | Yes | Yes (regenerate for prod) | Mocked unit/int passed | Yes | **P0 Mandatory** |
| Security Middleware (`Helmet`, `CORS`, Rate Limit, Sanitize) | Yes | Yes (update `CLIENT_URL`, `COOKIE_*` for prod) | Unit/int passed | Partial | **P0 Mandatory** |
| Core Workflows (Search, Suppliers, Inventory, SOS, Reservations, Analytics) | Yes | Uses MongoDB/JWT | Mocked unit/int passed | Yes | **P0 Mandatory** |
| Frontend Build + API/Socket Env Vars | Yes | `frontend/.env` missing | Build + Playwright public routes passed | For live data | **P0 Mandatory** |
| Socket.IO Real-Time Notifications | Yes | Uses `JWT_SECRET`, `CLIENT_URL`, `VITE_SOCKET_URL` | Handshake unit-tested | Yes | **P1 Mandatory (with REST fallback)** |
| Leaflet + OpenStreetMap Supplier Map | Yes | None needed | Renders cleanly | Yes (supplier coords) | **P1 Ready** |
| Gemini AI Extraction | Yes (with deterministic fallback) | `GEMINI_API_KEY` empty | Fallback tested; live Gemini untested | No (`extract`) / Yes (`search`) | **P2 Optional (Enhanced UX)** |
| Favicon Asset (`frontend/public/favicon.svg`) | Missing (`404` on `/favicon.svg`) | None | Missing file | No | **P2 Quick Fix** |
| Google Sign-In, FCM, Cloudinary, Geoapify, Resend, Upstash Redis, Turnstile, Sentry | **Not implemented** | No | No | Varies | **P3 Future / Not Required** |
