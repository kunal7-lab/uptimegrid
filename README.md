# UptimeGrid

An intelligent spare parts discovery and emergency 
procurement platform for industries.

Built by Team Apex Squad.

## Why UptimeGrid?

While exploring the problem of industrial downtime, 
we noticed that a machine breakdown is not always 
the biggest challenge. Sometimes, finding a single 
replacement part takes longer than repairing the 
machine itself.

Factories often rely on phone calls, local suppliers 
and manual inventory checks to find spare parts. 
This becomes particularly difficult when the required 
part is uncommon or urgently needed.

We decided to build UptimeGrid to simplify this 
process and help industries find the right spare 
part with minimum delay.

## What are we building?

UptimeGrid connects industrial maintenance teams 
with spare part suppliers through a common platform.

Our focus is not just on finding a spare part, but 
on finding a suitable part from a supplier who can 
provide it within the required time.

The system considers part specifications, stock 
availability, supplier location and estimated 
delivery time before recommending an option.

## Key Features

- AI-assisted spare part requirement extraction.
- Intelligent search using exact and fuzzy matching.
- Supplier ranking based on availability and urgency.
- Emergency spare part requests.
- Supplier inventory management with CSV import.
- Location-based supplier discovery.
- Real-time request and reservation updates.
- Estimated downtime and production loss calculation.
- Separate dashboards for factories and suppliers.

These features are currently under development.

## How it works

```mermaid
flowchart TD
    A[Machine Breakdown] --> B[Enter Required Part]
    B --> C[Extract Part Specifications]
    C --> D[Search Supplier Inventory]
    D --> E[Rank Available Suppliers]
    E --> F[Confirm Availability]
    F --> G[Reserve Spare Part]
    G --> H[Track Delivery]
```

## Our Approach

We are using AI where it provides practical value, 
particularly in understanding unstructured spare 
part requirements.

Supplier ranking will be handled through structured 
logic rather than relying entirely on AI-generated 
recommendations.

This allows us to explain why a particular supplier 
is recommended and reduces the risk of incorrect 
part suggestions.

Final part compatibility and availability will 
require confirmation before reservation.

## Tech Stack

### Frontend

- React.js
- Vite
- Tailwind CSS
- Redux Toolkit
- React Router
- Axios
- Recharts
- Leaflet

### Backend

- Node.js
- Express.js
- Neon PostgreSQL
- Prisma ORM
- Socket.IO
- JWT Authentication + Google Identity Services
- Cloudinary + Firebase Cloud Messaging

### Intelligence and Utilities

- Google Gemini API
- Fuse.js
- Papa Parse
- Zod

### Development and Testing

- Git and GitHub
- Nodemon
- Concurrently
- Vitest
- Supertest

## Project Structure

```text
uptimegrid/
├── backend/
│   ├── prisma/
│   │   ├── migrations/
│   │   └── schema.prisma
│   ├── scripts/
│   ├── src/
│   ├── tests/
│   ├── .env.example
│   ├── package.json
│   └── package-lock.json
├── frontend/
│   ├── public/
│   ├── src/
│   ├── tests/
│   ├── .env.example
│   ├── vercel.json
│   ├── index.html
│   ├── vite.config.js
│   └── package.json
├── render.yaml
├── .gitignore
├── package.json
└── README.md
```

We will update the directory structure as the 
application modules are implemented.

## Getting Started

Install the project dependencies from the root directory:

```bash
npm install
npm install --prefix frontend
npm install --prefix backend
```

### Environment Setup

Copy the example environment templates and configure your own values locally (never commit `.env` files):

- `backend/.env.example` -> `backend/.env` (set `DATABASE_URL` to your Neon PostgreSQL `-pooler` URL with `sslmode=require`, plus `JWT_SECRET` and `JWT_REFRESH_SECRET`)
- `frontend/.env.example` -> `frontend/.env` (set `VITE_API_BASE_URL` and `VITE_SOCKET_URL`)

### Database Setup (Neon PostgreSQL + Prisma)

```bash
cd backend
npx prisma generate
npx prisma migrate deploy
npm run seed
```

### Running Locally

Start the backend API and frontend dev server:

```bash
cd backend
npm run dev
```

```bash
cd frontend
npm run dev
```

## Production Deployment

- **Backend (Render):** Defined in `render.yaml` (`rootDir: backend`, `buildCommand: npm install && npx prisma generate`, `startCommand: npx prisma migrate deploy && npm start`, `healthCheckPath: /api/health`). Set `CLIENT_URL` to your deployed Vercel origin (e.g., `https://your-app.vercel.app`), `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=none`, and required secret env vars in the Render dashboard.
- **Frontend (Vercel):** Configured via `frontend/vercel.json` with Vite build output (`dist`) and SPA fallback rewrites. Set Root Directory to `frontend` and configure `VITE_API_BASE_URL` (ending in `/api`) and `VITE_SOCKET_URL` (backend base URL without `/api`) in Vercel environment variables.

## Development Progress

- [x] Project initialization
- [x] Frontend setup
- [x] Backend & Prisma dependency setup
- [x] Git configuration
- [x] Neon PostgreSQL + Prisma database connection & migrations
- [x] Authentication & Google Sign-In
- [x] Factory, Supplier, Warehouse & Admin dashboards
- [x] Inventory management & CSV import
- [x] Hybrid spare part matching & Gemini AI extraction
- [x] Explainable supplier ranking & stock confidence
- [x] Emergency SOS workflow & atomic reservations
- [x] Real-time Socket.IO & Firebase notifications
- [x] Automated tests & deployment configs

## Future Improvements

- Predictive spare part demand.
- Alternative part compatibility suggestions.
- Integration with industrial ERP systems.
- Historical supplier performance analysis.
- Inter-factory spare part sharing.

## Team

Team Apex Squad

We are building UptimeGrid as a hackathon project 
to explore how technology can reduce delays in 
industrial maintenance and spare part procurement.

---

A missing spare part should not stop an entire 
production line.