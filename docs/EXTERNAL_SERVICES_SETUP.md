# UPTIMEGRID — Beginner-Friendly External Services & Deployment Setup Guide

This guide explains **only** what you need to configure manually for UPTIMEGRID, step by step, starting with the required services for tonight's deployment and finishing with optional future enhancements.

> **Security Rule:** Never paste real passwords, `MONGODB_URI`, `JWT_SECRET`, or `GEMINI_API_KEY` into Git commits, screenshots, chat, or frontend `.env` files.

---

## PART A — MANDATORY FOR TONIGHT'S DEPLOYMENT

### 1. MongoDB Atlas (Required Database — Fix Current Blocker First)

Right now, your backend resolves MongoDB Atlas SRV DNS cleanly (`cluster0.c4okqzx.mongodb.net`), but Atlas is returning **TLS Alert 80** (`Could not connect to any servers in your MongoDB Atlas cluster`) from your current public IPv4 (`27.97.181.131`).

#### Step-by-step fix in MongoDB Atlas:
1. Log in to [https://cloud.mongodb.com/](https://cloud.mongodb.com/) and open your **UPTIMEGRID** project.
2. **Check Cluster Status:**
   - Go to **Database** in the left sidebar.
   - Verify `Cluster0` shows a green **Active** dot. If it says **Paused**, click **Resume**.
3. **Fix Network Access (IP Allowlist):**
   - Go to **Security → Network Access** in the left sidebar.
   - Mobile hotspots rotate your public IPv4 frequently (`27.97.181.131` may differ from when you first created the list).
   - Click **+ ADD IP ADDRESS**:
     - For local laptop testing right now: click **ADD CURRENT IP ADDRESS** (or enter `27.97.181.131/32`).
     - For cloud deployment tonight (Render / Railway / Fly, whose outbound IPs can vary) OR temporary hackathon demo stability: add `0.0.0.0/0` with comment `Temporary Hackathon Demo Access` (**remember to restrict it again after the event**).
   - Wait 1–2 minutes until the entry status turns **Active**.
4. **Verify your `MONGODB_URI` format in `backend/.env`:**
   - Go to **Database → Connect → Drivers (Node.js)** to check your string if unsure.
   - Ensure the database name `uptimegrid` appears right after `.mongodb.net/`:
     ```env
     MONGODB_URI=mongodb+srv://<username>:<url_encoded_password>@cluster0.c4okqzx.mongodb.net/uptimegrid?retryWrites=true&w=majority&appName=Cluster0
     MONGO_SUPPORTS_TRANSACTIONS=true
     ```
   - *(Note: If your password has special characters like `@`, `:`, `/`, `?`, `#`, `[`, `]`, `%`, URL-encode them using `encodeURIComponent('yourPassword')`.)*
5. **Verify the database connection locally (without starting the whole app):**
   ```powershell
   cd backend
   node -e "import('./src/config/database.js').then(async ({ connectDatabase, disconnectDatabase }) => { console.log(await connectDatabase()); await disconnectDatabase(); })"
   ```
   You should see `{ connected: true, transactionsSupported: true }`.
6. **Optional synthetic demo data (development/demo DB only):**
   ```powershell
   cd backend
   npm run seed
   ```
   *(Refuses to run automatically if `NODE_ENV=production`.)*

---

### 2. Backend Hosting & Production Secrets (Required)

When deploying the `backend/` folder to a Node.js host (e.g., Render, Railway, or Fly.io):

1. **Generate fresh production JWT secrets** (never reuse dev placeholders):
   Run this locally twice to get two separate 64-byte hex secrets:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
   ```
2. **Set these Environment Variables on your backend host:**
   ```env
   NODE_ENV=production
   PORT=5000
   API_VERSION=v1
   LOG_LEVEL=info
   MONGODB_URI=<your Atlas URI with /uptimegrid>
   MONGO_SUPPORTS_TRANSACTIONS=true
   JWT_SECRET=<first generated 128-char secret>
   JWT_REFRESH_SECRET=<second generated 128-char secret>
   JWT_ACCESS_EXPIRES_IN=15m
   JWT_REFRESH_EXPIRES_IN=7d
   COOKIE_SECURE=true
   COOKIE_SAME_SITE=none
   CLIENT_URL=https://<your-deployed-frontend-domain>
   RATE_LIMIT_WINDOW_MS=900000
   RATE_LIMIT_MAX=300
   AUTH_RATE_LIMIT_MAX=20
   ```
   > **Why `COOKIE_SAME_SITE=none` and `COOKIE_SECURE=true`?**  
   > If your frontend (`vercel.app`) and backend (`onrender.com`) are on different domains, browsers only send `httpOnly` refresh cookies over HTTPS when `COOKIE_SECURE=true` and `COOKIE_SAME_SITE=none`. For local `http://localhost`, keep `COOKIE_SECURE=false` and `COOKIE_SAME_SITE=lax`.

3. **Start command on backend host:** `npm start` (root directory: `backend`).
4. **Health check path:** `/api/health` and readiness path `/api/ready`.

---

### 3. Frontend Hosting Environment Variables (Required)

When deploying `frontend/` to Vercel, Netlify, or Cloudflare Pages:

1. **Set Root Directory** to `frontend`.
2. **Build Command:** `npm run build` | **Output Directory:** `dist`.
3. **Add SPA Rewrite Rule** on your static host so direct links like `/search`, `/login`, `/app/emergency` do not 404 on refresh (e.g., rewrite all paths to `/index.html`).
4. **Set Frontend Environment Variables (used during `vite build`):**
   ```env
   VITE_API_BASE_URL=https://<your-deployed-backend-domain>/api
   VITE_SOCKET_URL=https://<your-deployed-backend-domain>
   VITE_APP_NAME=UPTIMEGRID
   ```
   *(For local development, create `frontend/.env` copied from `frontend/.env.example`.)*

---

## PART B — OPTIONAL ENHANCEMENT (ALREADY CODED IN BACKEND)

### 4. Google Gemini API (Optional — Enhances Natural-Language Search)

UPTIMEGRID already has a **deterministic fallback parser**, so spare-part search works even without a Gemini key. Adding `GEMINI_API_KEY` upgrades extraction to Google Gemini structured output.

1. Visit Google AI Studio: [https://aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Click **Create API key** in a Google Cloud project.
3. Add to `backend/.env` (and your backend hosting env vars):
   ```env
   GEMINI_API_KEY=<your_google_ai_studio_key>
   GEMINI_MODEL=gemini-2.5-flash
   GEMINI_TIMEOUT_MS=8000
   ```
4. Verify by checking `GET /api/ready` (`"aiConfigured": true`).

---

## PART C — NOT IMPLEMENTED IN CURRENT CODEBASE (NO SETUP NEEDED TONIGHT)

The following services were audited and **do not exist in the current UPTIMEGRID codebase**. You do **not** need accounts or API keys for any of them to deploy tonight:

| Service | Why No Setup Is Needed Right Now |
|---|---|
| **Google Sign-In (OAuth)** | App uses email/password + JWT authentication (`auth.routes.js`). |
| **Firebase Cloud Messaging (FCM)** | Real-time alerts use **Socket.IO** + MongoDB `Notification` records. |
| **Cloudinary** | CSV uploads process in-memory (`multer.memoryStorage()`); no external media bucket is used. |
| **Geoapify** | Interactive maps already use **Leaflet + OpenStreetMap** tiles (`SupplierMap.jsx`) without requiring an API key. |
| **Resend** | No transactional email or password-reset email service is wired yet. |
| **Upstash Redis** | Rate limiting runs in-memory via `express-rate-limit` (suitable for single-instance deployment). |
| **Cloudflare Turnstile** | Auth endpoints use `authRateLimiter` brute-force protection instead of CAPTCHA. |
| **Sentry** | Backend logs structured redacted JSON (`logger.js`); frontend uses React `ErrorBoundary`. |
