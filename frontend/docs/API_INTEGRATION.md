# UPTIMEGRID Frontend API Integration

## 1. Environment Variables
Configured in `frontend/.env` (see `frontend/.env.example`):
- `VITE_API_BASE_URL` (default: `http://localhost:5000/api`)
- `VITE_SOCKET_URL` (default: `http://localhost:5000`)
- `VITE_APP_NAME` (default: `UPTIMEGRID`)

No backend secrets or Gemini API keys are ever placed in frontend environment variables.

## 2. Authentication & Single-Flight Refresh
- Access & refresh tokens are stored via `tokenStorage` alongside `withCredentials: true` for `httpOnly` cookie support.
- On HTTP `401`, `apiClient.js` coordinates a single-flight `POST /api/auth/refresh` promise so concurrent requests share one refresh rotation and retry safely without triggering reuse-family revocation.
- Only idempotent `GET` requests retry once on transient `502/503/504`; unsafe mutations (`POST`, `PATCH`, `DELETE`) never auto-retry blindly and use `Idempotency-Key` headers on critical operations (`/requests`, `/requests/:id/accept`, `/reservations`, `/resources/:id/request`).

## 3. Integrated Backend Endpoints
- **System**: `GET /health`, `GET /ready`
- **Auth**: `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`, `PATCH /auth/profile`, `POST /auth/change-password`
- **Organizations**: `POST /organizations`, `GET /organizations/me`, `PATCH /organizations/me`
- **Suppliers**: `GET /suppliers`, `GET /suppliers/:id`, `POST /suppliers`, `PATCH /suppliers/:id`
- **Parts**: `GET /parts`, `GET /parts/:id`, `POST /parts`, `PATCH /parts/:id`
- **Inventory**: `GET /inventory`, `POST /inventory`, `PATCH /inventory/:id`, `DELETE /inventory/:id`, `POST /inventory/import`, `POST /inventory/:id/confirm`
- **Search & AI**: `POST /search/extract`, `POST /search`
- **Emergency SOS**: `POST /requests`, `GET /requests`, `GET /requests/:id`, `POST /requests/:id/respond`, `POST /requests/:id/accept`, `POST /requests/:id/cancel`, `PATCH /requests/:id/status`
- **Reservations**: `GET /reservations`, `GET /reservations/:id`, `POST /reservations`, `POST /reservations/:id/cancel`, `POST /reservations/:id/fulfill`
- **Resource Sharing**: `GET /resources`, `POST /resources`, `POST /resources/:id/request`, `PATCH /resources/transfers/:transferId/decide`
- **Notifications**: `GET /notifications`, `PATCH /notifications/:id/read`, `PATCH /notifications/read-all`
- **Analytics**: `GET /analytics/overview`, `GET /analytics/suppliers`, `GET /analytics/inventory`, `GET /analytics/downtime`, `POST /analytics/downtime/calculate`

## 4. Documented Unavailable Backend Endpoints
- `GET /api/resources/transfers`: Historical transfer list is not exposed by the backend; `ResourceSharingPage` tracks session-initiated transfers and supports approving/rejecting any transfer ID via `PATCH /api/resources/transfers/:transferId/decide`.
- `GET /api/admin/users`, `GET /api/admin/organizations`, `GET /api/admin/audit-logs`: Not exposed by the backend; `AdminDashboardPage` implements supplier verification (`PATCH /api/suppliers/:id`), platform analytics, and readiness checks, and displays an explicit notice for unavailable endpoints.

## 5. Socket.IO Events
- Connected via `connectSocket(accessToken)` in `AppLifecycle`.
- Subscribes to `notification:new`, `emergency:created`, `emergency:response`, `emergency:accepted`, `emergency:dispatch`, `emergency:status`, `reservation:updated`, `inventory:stock_confirmed`, `resource:transfer`.
- On reconnect, re-fetches `GET /api/notifications` so missed updates are recovered cleanly.

## 6. Testing Instructions
```bash
cd frontend
npm test        # Vitest + React Testing Library suite
npm run lint    # ESLint check
npm run build   # Production Vite bundle
```
