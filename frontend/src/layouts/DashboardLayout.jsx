import { useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import {
  AlertTriangle,
  BarChart3,
  Boxes,
  ChevronLeft,
  ChevronRight,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  Menu,
  Search,
  Settings,
  Share2,
  ShieldAlert,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/ui/BrandLogo';
import { Button } from '../components/ui/Button';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { ROLE_LABELS, ROLES } from '../constants';
import { NotificationCenter } from '../features/notifications/NotificationCenter';
import { logoutUser } from '../store/authSlice';
import { disconnectSocket } from '../services/socketClient';
import { resetNotifications } from '../store/notificationsSlice';

const BASE_NAV = [
  { label: 'Mission Control', to: '/app', icon: LayoutDashboard, end: true },
  { label: 'Spare-Part Search', to: '/app/search', icon: Search },
  { label: 'Supplier Network', to: '/app/suppliers', icon: MapPin },
  { label: 'Emergency SOS', to: '/app/emergency', icon: AlertTriangle },
  { label: 'Reservations', to: '/app/reservations', icon: Lock },
  { label: 'Resource Sharing', to: '/app/resources', icon: Share2 },
  {
    label: 'Inventory & CSV',
    to: '/app/inventory',
    icon: Boxes,
    roles: [ROLES.SUPPLIER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR],
  },
  { label: 'Analytics & Downtime', to: '/app/analytics', icon: BarChart3 },
  {
    label: 'Admin Operations',
    to: '/app/admin',
    icon: ShieldAlert,
    roles: [ROLES.ADMINISTRATOR],
  },
  { label: 'Settings & Org', to: '/app/settings', icon: Settings },
];

export function DashboardLayout() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useSelector((state) => state.auth);

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');

  const navItems = useMemo(
    () => BASE_NAV.filter((item) => !item.roles || item.roles.includes(user?.role)),
    [user?.role]
  );

  const breadcrumbs = useMemo(() => {
    const parts = location.pathname.split('/').filter(Boolean);
    return parts.map((segment, idx) => ({
      label: segment.toUpperCase(),
      path: `/${parts.slice(0, idx + 1).join('/')}`,
    }));
  }, [location.pathname]);

  const handleGlobalSearch = (e) => {
    e.preventDefault();
    if (!globalSearch.trim()) return;
    navigate(`/app/search?q=${encodeURIComponent(globalSearch.trim())}`);
    setMobileOpen(false);
  };

  const handleLogout = async () => {
    disconnectSocket();
    dispatch(resetNotifications());
    await dispatch(logoutUser());
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen bg-[var(--ug-bg)] text-[var(--ug-text)]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex flex-col border-r border-[var(--ug-border)] bg-[var(--ug-surface)] transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-[var(--ug-border)] px-3.5">
          <Link to="/" aria-label="UPTIMEGRID Home">
            <BrandLogo compact={collapsed} />
          </Link>
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1 text-[var(--ug-text-muted)] hover:text-[var(--ug-accent)] cursor-pointer"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 space-y-1 p-2.5" aria-label="Workspace navigation">
          {navItems.map(({ label, to, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              title={collapsed ? label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'border-l-2 border-[var(--ug-accent)] bg-[var(--ug-accent-soft)] text-[var(--ug-accent)]'
                    : 'text-[var(--ug-text-muted)] hover:bg-[var(--ug-surface-elevated)] hover:text-[var(--ug-text)]'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!collapsed && <span className="truncate">{label}</span>}
            </NavLink>
          ))}
        </nav>

        <div className="border-t border-[var(--ug-border)] p-3">
          {!collapsed && (
            <div className="mb-3 border border-[var(--ug-border)] bg-[var(--ug-bg)] p-2.5">
              <div className="truncate text-xs font-semibold text-[var(--ug-text)]">{user?.name}</div>
              <div className="font-mono text-[10px] uppercase text-[var(--ug-accent)]">
                {ROLE_LABELS[user?.role] || user?.role}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center justify-center gap-2 border border-[var(--ug-border)] px-3 py-2 text-xs font-medium text-[var(--ug-text-muted)] hover:border-[var(--ug-emergency)] hover:text-[var(--ug-emergency)] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            {!collapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile workspace menu"
        >
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 flex w-72 flex-col border-r border-[var(--ug-border)] bg-[var(--ug-surface)]">
            <div className="flex h-16 items-center justify-between border-b border-[var(--ug-border)] px-4">
              <BrandLogo />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation"
                className="p-1 text-[var(--ug-text-muted)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {navItems.map(({ label, to, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 text-sm font-medium ${
                      isActive
                        ? 'border-l-2 border-[var(--ug-accent)] bg-[var(--ug-accent-soft)] text-[var(--ug-accent)]'
                        : 'text-[var(--ug-text-muted)] hover:bg-[var(--ug-surface-elevated)]'
                    }`
                  }
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{label}</span>
                </NavLink>
              ))}
            </nav>
            <div className="border-t border-[var(--ug-border)] p-3">
              <Button variant="outline" className="w-full" onClick={handleLogout}>
                <LogOut className="h-4 w-4" />
                Sign Out
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[var(--ug-border)] bg-[var(--ug-bg)]/95 px-4 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open workspace navigation"
              className="inline-flex h-9 w-9 items-center justify-center border border-[var(--ug-border)] bg-[var(--ug-surface)] md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <form onSubmit={handleGlobalSearch} className="hidden sm:flex items-center">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ug-text-muted)]" />
                <input
                  type="search"
                  value={globalSearch}
                  onChange={(e) => setGlobalSearch(e.target.value)}
                  placeholder="Quick part / breakdown search..."
                  aria-label="Global spare part search"
                  className="h-9 w-56 lg:w-72 border border-[var(--ug-border)] bg-[var(--ug-surface)] pl-8 pr-3 text-xs text-[var(--ug-text)] focus:border-[var(--ug-accent)] focus:outline-none"
                />
              </div>
            </form>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <NotificationCenter />
            <Link to="/app/emergency/new">
              <Button size="sm" variant="emergency">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Emergency SOS</span>
              </Button>
            </Link>
          </div>
        </header>

        {/* Organization onboarding warning banner if user has no org yet */}
        {user && !user.organizationId && !location.pathname.includes('/onboarding') && (
          <div className="border-b border-[var(--ug-accent)]/40 bg-[var(--ug-accent-soft)] px-4 py-2.5 text-xs sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium text-[var(--ug-text)]">
                Your account is not linked to an industrial organization yet. Complete onboarding
                to unlock SOS requests, inventory, and reservations.
              </span>
              <Link
                to="/app/onboarding"
                className="font-mono font-bold uppercase text-[var(--ug-accent)] underline"
              >
                Complete Onboarding →
              </Link>
            </div>
          </div>
        )}

        {/* Breadcrumbs */}
        <div className="border-b border-[var(--ug-border)] bg-[var(--ug-surface)]/40 px-4 py-2 sm:px-6">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 font-mono text-[11px] text-[var(--ug-text-muted)]">
            {breadcrumbs.map((crumb, idx) => (
              <span key={crumb.path} className="inline-flex items-center gap-1.5">
                {idx > 0 && <span>/</span>}
                <Link to={crumb.path} className="hover:text-[var(--ug-accent)]">
                  {crumb.label}
                </Link>
              </span>
            ))}
          </nav>
        </div>

        <main className="flex-1 p-4 sm:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
