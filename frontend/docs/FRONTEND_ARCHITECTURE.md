# UPTIMEGRID Frontend Architecture

## 1. Stack & Build Configuration
- **Framework**: React 19 + Vite 8 (ES Modules) + Tailwind CSS v4 (`@tailwindcss/vite`).
- **State**: Redux Toolkit (`authSlice`, `notificationsSlice`, `searchSlice`) + `ThemeContext` (`dark | light | system`).
- **Routing**: React Router v7 with route-based `React.lazy()` code splitting so the landing page never loads Recharts or Leaflet bundles upfront.
- **Mapping & Charts**: `leaflet` + `react-leaflet` (OpenStreetMap tiles with attribution and list-view fallback), `recharts` for operational analytics.
- **Real-Time**: `socket.io-client` authenticated via JWT access token (`auth: { token }`) with REST resynchronization on reconnect.

## 2. Folder Structure
- `src/components/ui/`: Reusable industrial primitives (`BrandLogo`, `ThemeToggle`, `Button`, `Badge`, `Card`, `Input`, `Select`, `Modal`, `Skeleton`, `EmptyState`, `ErrorState`, `ErrorBoundary`, `Pagination`).
- `src/components/motion/`: `ExplodedBearingVisual` (layered metallic SVG bearing assembly with Framer Motion spring transitions, scroll-driven assembly/disassembly, and `prefers-reduced-motion` fallback).
- `src/components/layout/`: `PublicNavbar`, `Footer`.
- `src/layouts/`: `DashboardLayout` (collapsible sidebar, global quick search, notification center, role-filtered nav, breadcrumbs).
- `src/features/`: Domain modules (`search`, `suppliers`, `emergency`, `reservations`, `resources`, `inventory`, `analytics`, `notifications`, `administration`).
- `src/pages/`: `LandingPage`, `auth/*` (`LoginPage`, `RegisterPage`, `OnboardingPage`, `SettingsPage`), `UnauthorizedPage`, `NotFoundPage`.
- `src/services/`: `apiClient.js` (single-flight refresh token coordination + error normalization), `api.js` (domain endpoint wrappers), `socketClient.js`.
- `src/validators/`: Zod schemas matching backend contracts.

## 3. Theme System
- Default mode is `dark` (`#080A0C` background, `#111418` surface, `#FFC400` primary amber).
- Light mode (`#F5F6F8` background, `#FFFFFF` surface, `#D97706` accessible amber).
- Anti-flash inline script in `index.html` resolves `ug_theme_mode` (`dark | light | system`) before React mounts.

## 4. Application Routes
- Public: `/`, `/search`, `/parts/:id`, `/suppliers`, `/suppliers/:id`, `/login`, `/register`, `/unauthorized`
- Protected (`/app` via `ProtectedRoute`):
  - `/app` (Role-tailored Mission Control)
  - `/app/onboarding`, `/app/settings`, `/app/search`, `/app/parts/:id`, `/app/suppliers`, `/app/suppliers/:id`
  - `/app/emergency`, `/app/emergency/new`, `/app/emergency/:id`
  - `/app/reservations`, `/app/resources`, `/app/analytics`, `/app/notifications`
  - `/app/inventory` (`SUPPLIER`, `WAREHOUSE_MANAGER`, `ADMINISTRATOR` only)
  - `/app/admin` (`ADMINISTRATOR` only)

## 5. Git Branch & Workflow
- Developed on `feature/frontend` pushed to `origin/feature/frontend` without modifying `backend/` source files or merging to `main`.
