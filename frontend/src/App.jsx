import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Provider, useDispatch, useSelector } from 'react-redux';
import { Toaster } from 'react-hot-toast';
import toast from 'react-hot-toast';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { Skeleton } from './components/ui/Skeleton';
import { ROLES } from './constants';
import { ThemeProvider } from './context/ThemeContext';
import { DashboardLayout } from './layouts/DashboardLayout';
import { LandingPage } from './pages/LandingPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { UnauthorizedPage } from './pages/UnauthorizedPage';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { onSessionExpired, tokenStorage } from './services/apiClient';
import { connectSocket, disconnectSocket } from './services/socketClient';
import { store } from './store';
import { fetchCurrentUser, markSessionExpired } from './store/authSlice';
import {
  bumpRealtimeActivity,
  fetchNotifications,
  pushRealtimeNotification,
  setSocketConnected,
} from './store/notificationsSlice';

// Route-based code splitting so landing page stays fast and lean
const LoginPage = lazy(() =>
  import('./pages/auth/LoginPage').then((m) => ({ default: m.LoginPage }))
);
const RegisterPage = lazy(() =>
  import('./pages/auth/RegisterPage').then((m) => ({ default: m.RegisterPage }))
);
const OnboardingPage = lazy(() =>
  import('./pages/auth/OnboardingPage').then((m) => ({ default: m.OnboardingPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/auth/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const SearchPage = lazy(() =>
  import('./features/search/SearchPage').then((m) => ({ default: m.SearchPage }))
);
const PartDetailPage = lazy(() =>
  import('./features/search/PartDetailPage').then((m) => ({ default: m.PartDetailPage }))
);
const SuppliersPage = lazy(() =>
  import('./features/suppliers/SuppliersPage').then((m) => ({ default: m.SuppliersPage }))
);
const SupplierDetailPage = lazy(() =>
  import('./features/suppliers/SupplierDetailPage').then((m) => ({ default: m.SupplierDetailPage }))
);
const EmergencyListPage = lazy(() =>
  import('./features/emergency/EmergencyListPage').then((m) => ({ default: m.EmergencyListPage }))
);
const CreateEmergencyPage = lazy(() =>
  import('./features/emergency/CreateEmergencyPage').then((m) => ({ default: m.CreateEmergencyPage }))
);
const EmergencyDetailPage = lazy(() =>
  import('./features/emergency/EmergencyDetailPage').then((m) => ({ default: m.EmergencyDetailPage }))
);
const ReservationsPage = lazy(() =>
  import('./features/reservations/ReservationsPage').then((m) => ({ default: m.ReservationsPage }))
);
const ResourceSharingPage = lazy(() =>
  import('./features/resources/ResourceSharingPage').then((m) => ({ default: m.ResourceSharingPage }))
);
const InventoryPage = lazy(() =>
  import('./features/inventory/InventoryPage').then((m) => ({ default: m.InventoryPage }))
);
const AnalyticsPage = lazy(() =>
  import('./features/analytics/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage }))
);
const RoleDashboardPage = lazy(() =>
  import('./features/analytics/RoleDashboardPage').then((m) => ({ default: m.RoleDashboardPage }))
);
const AdminDashboardPage = lazy(() =>
  import('./features/administration/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }))
);
const NotificationsPage = lazy(() =>
  import('./features/notifications/NotificationsPage').then((m) => ({ default: m.NotificationsPage }))
);

function PageFallback() {
  return (
    <div className="mx-auto max-w-5xl space-y-4 p-8">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

function AppLifecycle() {
  const dispatch = useDispatch();
  const { isAuthenticated, accessToken, user } = useSelector((state) => state.auth);

  useEffect(() => {
    if (tokenStorage.getAccessToken()) {
      dispatch(fetchCurrentUser());
    }
    const unsub = onSessionExpired(() => {
      disconnectSocket();
      dispatch(markSessionExpired());
    });
    return unsub;
  }, [dispatch]);

  useEffect(() => {
    if (!isAuthenticated || !accessToken) {
      disconnectSocket();
      dispatch(setSocketConnected(false));
      return undefined;
    }

    if (user?.organizationId) {
      dispatch(fetchNotifications({ page: 1, limit: 25 }));
    }

    const socket = connectSocket(accessToken);
    if (!socket) return undefined;

    const handleConnect = () => {
      dispatch(setSocketConnected(true));
      if (user?.organizationId) {
        dispatch(fetchNotifications({ page: 1, limit: 25 }));
      }
    };
    const handleDisconnect = () => {
      dispatch(setSocketConnected(false));
    };
    const handleNewNotification = (notif) => {
      dispatch(pushRealtimeNotification(notif));
      if (notif?.title) {
        toast(notif.title, { icon: '⚡' });
      }
    };
    const handleDomainRefresh = () => {
      dispatch(bumpRealtimeActivity());
    };

    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);
    socket.on('notification:new', handleNewNotification);
    socket.on('emergency:created', handleDomainRefresh);
    socket.on('emergency:response', handleDomainRefresh);
    socket.on('emergency:accepted', handleDomainRefresh);
    socket.on('emergency:dispatch', handleDomainRefresh);
    socket.on('emergency:status', handleDomainRefresh);
    socket.on('reservation:updated', handleDomainRefresh);
    socket.on('inventory:stock_confirmed', handleDomainRefresh);
    socket.on('resource:transfer', handleDomainRefresh);

    let unsubscribeFcm = () => {};
    let fcmCancelled = false;
    import('./services/firebaseMessaging')
      .then(({ subscribeForegroundFcmMessages }) =>
        subscribeForegroundFcmMessages((payload) => {
          const title = payload?.notification?.title || 'UPTIMEGRID Push Alert';
          toast(title, { icon: '🔔' });
          dispatch(bumpRealtimeActivity());
          if (user?.organizationId) {
            dispatch(fetchNotifications({ page: 1, limit: 25 }));
          }
        })
      )
      .then((unsub) => {
        if (fcmCancelled) unsub?.();
        else unsubscribeFcm = unsub;
      })
      .catch(() => {});

    return () => {
      fcmCancelled = true;
      unsubscribeFcm?.();
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
      socket.off('notification:new', handleNewNotification);
      socket.off('emergency:created', handleDomainRefresh);
      socket.off('emergency:response', handleDomainRefresh);
      socket.off('emergency:accepted', handleDomainRefresh);
      socket.off('emergency:dispatch', handleDomainRefresh);
      socket.off('emergency:status', handleDomainRefresh);
      socket.off('reservation:updated', handleDomainRefresh);
      socket.off('inventory:stock_confirmed', handleDomainRefresh);
      socket.off('resource:transfer', handleDomainRefresh);
    };
  }, [accessToken, dispatch, isAuthenticated, user?.organizationId]);

  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/parts/:id" element={<PartDetailPage />} />
        <Route path="/suppliers" element={<SuppliersPage />} />
        <Route path="/suppliers/:id" element={<SupplierDetailPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />

        {/* Protected Workspace Routes */}
        <Route element={<ProtectedRoute />}>
          <Route path="/app" element={<DashboardLayout />}>
            <Route index element={<RoleDashboardPage />} />
            <Route path="onboarding" element={<OnboardingPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="search" element={<SearchPage inWorkspace />} />
            <Route path="parts/:id" element={<PartDetailPage inWorkspace />} />
            <Route path="suppliers" element={<SuppliersPage inWorkspace />} />
            <Route path="suppliers/:id" element={<SupplierDetailPage inWorkspace />} />
            <Route path="emergency" element={<EmergencyListPage />} />
            <Route path="emergency/new" element={<CreateEmergencyPage />} />
            <Route path="emergency/:id" element={<EmergencyDetailPage />} />
            <Route path="reservations" element={<ReservationsPage />} />
            <Route path="resources" element={<ResourceSharingPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="notifications" element={<NotificationsPage />} />

            {/* Supplier / Warehouse / Admin Inventory Route */}
            <Route
              element={
                <ProtectedRoute
                  allowedRoles={[ROLES.SUPPLIER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR]}
                />
              }
            >
              <Route path="inventory" element={<InventoryPage />} />
            </Route>

            {/* Admin Only Route */}
            <Route element={<ProtectedRoute allowedRoles={[ROLES.ADMINISTRATOR]} />}>
              <Route path="admin" element={<AdminDashboardPage />} />
            </Route>
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <Provider store={store}>
      <ThemeProvider>
        <ErrorBoundary>
          <BrowserRouter>
            <AppLifecycle />
            <Toaster
              position="bottom-right"
              toastOptions={{
                style: {
                  background: 'var(--ug-surface)',
                  color: 'var(--ug-text)',
                  border: '1px solid var(--ug-border-strong)',
                  borderRadius: '0px',
                  fontSize: '13px',
                },
              }}
            />
          </BrowserRouter>
        </ErrorBoundary>
      </ThemeProvider>
    </Provider>
  );
}
