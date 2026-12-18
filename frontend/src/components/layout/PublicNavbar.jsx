import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { AlertTriangle, Menu, X } from 'lucide-react';
import { BrandLogo } from '../ui/BrandLogo';
import { Button } from '../ui/Button';
import { ThemeToggle } from '../ui/ThemeToggle';

const NAV_LINKS = [
  { label: 'Search Parts', to: '/search' },
  { label: 'Supplier Network', to: '/suppliers' },
  { label: 'Operations', to: '/#how-it-works' },
  { label: 'Calculator', to: '/#calculator' },
  { label: 'FAQ', to: '/#faq' },
];

export function PublicNavbar() {
  const [openForRoute, setOpenForRoute] = useState(null);
  const { isAuthenticated, user } = useSelector((state) => state.auth);
  const location = useLocation();
  const navigate = useNavigate();

  const routeKey = `${location.pathname}${location.hash}`;
  const mobileOpen = openForRoute === routeKey;
  const setMobileOpen = (next) => setOpenForRoute(next ? routeKey : null);

  const handleNavClick = (to) => {
    if (to.startsWith('/#')) {
      const targetId = to.slice(2);
      if (location.pathname === '/') {
        document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth' });
      } else {
        navigate(`/#${targetId}`);
      }
      setMobileOpen(false);
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-(--ug-border) bg-(--ug-bg)/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link to="/" aria-label="UPTIMEGRID Home">
          <BrandLogo />
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-6 lg:flex" aria-label="Primary navigation">
          {NAV_LINKS.map((item) =>
            item.to.startsWith('/#') ? (
              <button
                key={item.to}
                type="button"
                onClick={() => handleNavClick(item.to)}
                className="text-sm font-medium text-(--ug-text-muted) transition-colors hover:text-(--ug-accent) cursor-pointer"
              >
                {item.label}
              </button>
            ) : (
              <Link
                key={item.to}
                to={item.to}
                className={`text-sm font-medium transition-colors hover:text-(--ug-accent) ${
                  location.pathname === item.to
                    ? 'text-(--ug-accent)'
                    : 'text-(--ug-text-muted)'
                }`}
              >
                {item.label}
              </Link>
            )
          )}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden items-center gap-2.5 md:flex">
          <ThemeToggle />
          {isAuthenticated ? (
            <Link to="/app">
              <Button size="sm" variant="outline">
                Workspace ({user?.name?.split(' ')[0] || 'Ops'})
              </Button>
            </Link>
          ) : (
            <>
              <Link to="/login">
                <Button size="sm" variant="ghost">
                  Login
                </Button>
              </Link>
              <Link to="/register">
                <Button size="sm" variant="outline">
                  Register
                </Button>
              </Link>
            </>
          )}
          <Link to={isAuthenticated ? '/app/emergency/new' : '/register?intent=sos'}>
            <Button size="sm" variant="emergency">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Emergency SOS
            </Button>
          </Link>
        </div>

        {/* Mobile Menu Trigger */}
        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-9 w-9 items-center justify-center border border-(--ug-border) bg-(--ug-surface) text-(--ug-text)"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="border-t border-(--ug-border) bg-(--ug-surface) px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-3" aria-label="Mobile navigation">
            {NAV_LINKS.map((item) =>
              item.to.startsWith('/#') ? (
                <button
                  key={item.to}
                  type="button"
                  onClick={() => handleNavClick(item.to)}
                  className="py-1.5 text-left text-sm font-medium text-(--ug-text) hover:text-(--ug-accent)"
                >
                  {item.label}
                </button>
              ) : (
                <Link
                  key={item.to}
                  to={item.to}
                  className="py-1.5 text-sm font-medium text-(--ug-text) hover:text-(--ug-accent)"
                >
                  {item.label}
                </Link>
              )
            )}
            <div className="mt-2 flex flex-col gap-2 border-t border-(--ug-border) pt-3">
              {isAuthenticated ? (
                <Link to="/app">
                  <Button className="w-full" variant="outline">
                    Open Workspace
                  </Button>
                </Link>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link to="/login">
                    <Button className="w-full" variant="outline">
                      Login
                    </Button>
                  </Link>
                  <Link to="/register">
                    <Button className="w-full" variant="secondary">
                      Register
                    </Button>
                  </Link>
                </div>
              )}
              <Link to={isAuthenticated ? '/app/emergency/new' : '/register?intent=sos'}>
                <Button className="w-full" variant="emergency">
                  <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                  Trigger Emergency SOS
                </Button>
              </Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
