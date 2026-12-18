import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AlertCircle, KeyRound, ShieldCheck } from 'lucide-react';
import { PublicNavbar } from '../../components/layout/PublicNavbar';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { clearAuthError, loginUser } from '../../store/authSlice';
import { loginSchema } from '../../validators/auth.validator';

const DEMO_ACCOUNTS = [
  { label: 'Engineer (Demo)', email: 'engineer@demo.uptimegrid.local' },
  { label: 'Supplier (Demo)', email: 'supplier@demo.uptimegrid.local' },
  { label: 'Warehouse (Demo)', email: 'warehouse@demo.uptimegrid.local' },
  { label: 'Admin (Demo)', email: 'admin@demo.uptimegrid.local' },
];

export function LoginPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { loading, error, sessionExpired } = useSelector((state) => state.auth);

  const [form, setForm] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});

  const from = location.state?.from?.pathname || '/app';

  const handleSubmit = async (e) => {
    e.preventDefault();
    dispatch(clearAuthError());

    const parsed = loginSchema.safeParse(form);
    if (!parsed.success) {
      const errs = {};
      for (const issue of parsed.error.issues) {
        errs[issue.path[0]] = issue.message;
      }
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    const action = await dispatch(loginUser(parsed.data));
    if (loginUser.fulfilled.match(action)) {
      toast.success('Signed in to UPTIMEGRID');
      navigate(from, { replace: true });
    } else {
      toast.error(action.payload?.message || 'Sign in failed');
    }
  };

  const applyDemoCredentials = (email) => {
    setForm({ email, password: 'DemoPassword@2027' });
    setFieldErrors({});
  };

  return (
    <div className="min-h-screen bg-[var(--ug-bg)] text-[var(--ug-text)]">
      <PublicNavbar />
      <main className="mx-auto grid max-w-5xl gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <Card className="p-6 sm:p-8">
            <Badge tone="amber">OPERATOR ACCESS</Badge>
            <h1 className="mt-3 font-display text-2xl font-bold">Sign In to Mission Control</h1>
            <p className="mt-1 text-sm text-[var(--ug-text-muted)]">
              Access spare-part recovery, emergency SOS requests, inventory controls, and live
              reservations.
            </p>

            {sessionExpired && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 border border-[var(--ug-warning)]/50 bg-[var(--ug-warning-soft)] p-3 text-xs text-[var(--ug-text)]"
              >
                <AlertCircle className="h-4 w-4 text-[var(--ug-warning)] shrink-0" />
                <span>Your session expired. Please sign in again to continue.</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 border border-[var(--ug-emergency)]/50 bg-[var(--ug-emergency-soft)] p-3 text-xs text-[var(--ug-emergency)]"
              >
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <Input
                label="Work Email"
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                error={fieldErrors.email}
                placeholder="engineer@demo.uptimegrid.local"
              />

              <Input
                label="Password"
                type="password"
                autoComplete="current-password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                error={fieldErrors.password}
                placeholder="Enter your password"
              />

              <Button type="submit" className="w-full" size="lg" loading={loading}>
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                Sign In
              </Button>
            </form>

            <div className="mt-6 border-t border-[var(--ug-border)] pt-4 text-center text-sm text-[var(--ug-text-muted)]">
              New plant or supplier?{' '}
              <Link to="/register" className="font-semibold text-[var(--ug-accent)] hover:underline">
                Create an account
              </Link>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-5">
          <Card className="bg-[var(--ug-surface)] space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[var(--ug-accent)]" />
              <h2 className="font-display text-base font-bold">
                Synthetic Seed Demo Credentials
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-[var(--ug-text-muted)]">
              When the backend database is seeded via <code className="font-mono">npm run seed</code>,
              you can pre-fill these clearly labeled synthetic accounts to test each role against
              the live API.
            </p>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((acct) => (
                <button
                  key={acct.email}
                  type="button"
                  onClick={() => applyDemoCredentials(acct.email)}
                  className="flex w-full items-center justify-between border border-[var(--ug-border)] bg-[var(--ug-bg)] px-3 py-2.5 text-left transition-colors hover:border-[var(--ug-accent)] cursor-pointer"
                >
                  <div>
                    <div className="text-xs font-semibold text-[var(--ug-text)]">{acct.label}</div>
                    <div className="font-mono text-[11px] text-[var(--ug-text-muted)]">
                      {acct.email}
                    </div>
                  </div>
                  <span className="font-mono text-[10px] uppercase text-[var(--ug-accent)]">
                    Fill →
                  </span>
                </button>
              ))}
            </div>
            <p className="font-mono text-[11px] text-[var(--ug-text-muted)]">
              Password recovery is handled by organization administrators.
            </p>
          </Card>
        </div>
      </main>
    </div>
  );
}
