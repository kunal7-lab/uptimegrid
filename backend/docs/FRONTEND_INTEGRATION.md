# UPTIMEGRID Frontend Integration Guide

## 1. Base URL & Versioning

- **Primary API Base URL**: `http://localhost:5000/api` (also mirrored at `http://localhost:5000/api/v1`)
- **Socket.IO URL**: `http://localhost:5000`
- **CORS**: Configure `CLIENT_URL` in `backend/.env` (default `http://localhost:5173`). Send `withCredentials: true` on Axios auth calls if using the `httpOnly` `refreshToken` cookie.

## 2. Standard Response Envelopes

**Success:**
```json
{
  "success": true,
  "message": "Operation completed",
  "data": {},
  "meta": {}
}
```
Collection endpoints include `meta.pagination`: `{ page, limit, total, totalPages, hasNextPage, hasPrevPage }`.

**Error:**
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": [{ "field": "email", "message": "Invalid email" }]
  }
}
```

## 3. Authentication & Token Handling

- **Roles**: `MAINTENANCE_ENGINEER`, `SUPPLIER`, `WAREHOUSE_MANAGER`, `ADMINISTRATOR` (public registration blocks `ADMINISTRATOR`).
- **Access Token**: Send `Authorization: Bearer <accessToken>` on protected REST requests.
- **Refresh Flow**: When an API call returns `401`, call `POST /api/auth/refresh` (with `{ refreshToken }` or cookie) once in an Axios response interceptor, store the new `accessToken` + `refreshToken`, and retry the failed request. Never reuse an old refresh token after rotation (reuse revokes the entire session family).

## 4. Core Endpoint Contracts

| Domain | Endpoints |
| :--- | :--- |
| System | `GET /api/health`, `GET /api/ready` |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/profile`, `POST /api/auth/change-password` |
| Organizations | `POST /api/organizations`, `GET /api/organizations/me`, `PATCH /api/organizations/me` |
| Suppliers | `GET /api/suppliers`, `GET /api/suppliers/:id`, `POST /api/suppliers`, `PATCH /api/suppliers/:id` |
| Spare Parts | `GET /api/parts`, `GET /api/parts/:id`, `POST /api/parts`, `PATCH /api/parts/:id` |
| Inventory | `GET /api/inventory`, `POST /api/inventory`, `PATCH /api/inventory/:id`, `DELETE /api/inventory/:id`, `POST /api/inventory/import` (multipart field `file`), `POST /api/inventory/:id/confirm` |
| Search & AI | `POST /api/search/extract`, `POST /api/search` |
| Emergency SOS | `POST /api/requests`, `GET /api/requests`, `GET /api/requests/:id`, `POST /api/requests/:id/respond`, `POST /api/requests/:id/accept`, `POST /api/requests/:id/cancel`, `PATCH /api/requests/:id/status` |
| Reservations | `GET /api/reservations`, `GET /api/reservations/:id`, `POST /api/reservations`, `POST /api/reservations/:id/cancel`, `POST /api/reservations/:id/fulfill` |
| Resource Sharing | `GET /api/resources`, `POST /api/resources`, `POST /api/resources/:id/request`, `PATCH /api/resources/transfers/:transferId/decide` |
| Notifications | `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all` |
| Analytics | `GET /api/analytics/overview`, `GET /api/analytics/suppliers`, `GET /api/analytics/inventory`, `GET /api/analytics/downtime`, `POST /api/analytics/downtime/calculate` |

> **Idempotency**: Pass an `Idempotency-Key` header (e.g., UUID) on `POST /api/requests`, `POST /api/requests/:id/accept`, `POST /api/reservations`, and `POST /api/resources/:id/request` to safely handle double-clicks or network retries.

## 5. Socket.IO Real-Time Integration

Connect with the user's JWT access token:
```js
import { io } from 'socket.io-client';

const socket = io('http://localhost:5000', {
  auth: { token: accessToken },
  withCredentials: true,
});

// Optional room join for active emergency detail page:
socket.emit('join:request', { requestId }, (ack) => console.log(ack));
```

**Events emitted to authorized organization/user/request rooms:**
- `connected`: Handshake confirmation with joined room IDs.
- `emergency:created`: Notified suppliers receive new matching SOS alerts.
- `emergency:response`: Requester receives new supplier quotation alert.
- `emergency:accepted`: Accepted supplier & requester notified of lock/reservation.
- `emergency:dispatch`: Dispatch tracking details updated.
- `emergency:status`: Status transition (`DELIVERED`, `CLOSED`, `CANCELLED`, etc.).
- `reservation:updated`: Reservation created, cancelled, or fulfilled.
- `inventory:stock_confirmed`: Stock confirmation timestamp updated.
- `resource:transfer`: Shared resource transfer requested or approved/rejected.
- `notification:new`: Full persisted `Notification` object; on reconnect, fetch missed notifications via `GET /api/notifications?unreadOnly=true`.

## 6. Dashboard API Mapping

- **Factory Maintenance Dashboard**:
  - `POST /api/search` (natural-language breakdown search -> `buckets.exactMatches`, `potentialMatches`, `alternativeParts` + `recoveryScore` + `stockConfidence`)
  - `POST /api/analytics/downtime/calculate` (interactive downtime loss estimator)
  - `GET /api/requests?scope=mine`, `GET /api/reservations`, `GET /api/analytics/overview`, `GET /api/resources`
- **Supplier / Warehouse Dashboard**:
  - `GET /api/inventory`, `POST /api/inventory/import`, `POST /api/inventory/:id/confirm`
  - `GET /api/requests` (incoming SOS alerts), `POST /api/requests/:id/respond`, `PATCH /api/requests/:id/status`
  - `GET /api/analytics/suppliers`, `GET /api/analytics/inventory`, `GET /api/notifications`
