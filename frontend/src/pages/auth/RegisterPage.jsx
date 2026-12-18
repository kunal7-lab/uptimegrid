import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AlertCircle, UserPlus } from 'lucide-react';
import { GoogleSignInButton } from '../../components/auth/GoogleSignInButton';
import { PublicNavbar } from '../../components/layout/PublicNavbar';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input, Select } from '../../components/ui/Input';
import { NAGPUR_DEFAULT_COORDS, ORG_TYPES, PUBLIC_ROLES, ROLE_LABELS, ROLES } from '../../constants';
import { clearAuthError, googleLoginUser, registerUser } from '../../store/authSlice';
import { organizationSchema, registerSchema } from '../../validators/auth.validator';

export function RegisterPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { loading, error } = useSelector((state) => state.auth);

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: ROLES.MAINTENANCE_ENGINEER,
    phone: '',
    jobTitle: '',
  });
  const [includeOrg, setIncludeOrg] = useState(true);
  const [orgForm, setOrgForm] = useState({
    name: '',
    type: ORG_TYPES.FACTORY,
    industrySector: 'Precision Manufacturing',
    contactEmail: '',
    contactPhone: '',
    line1: '',
    city: 'Nagpur',
    state: 'Maharashtra',
    industrialZone: 'MIDC Hingna',
    longitude: NAGPUR_DEFAULT_COORDS.longitude,
    latitude: NAGPUR_DEFAULT_COORDS.latitude,
  });
  const [fieldErrors, setFieldErrors] = useState({});

  const handleSubmit = async (e) => {
    e.preventDefault();
    dispatch(clearAuthError());

    const userParsed = registerSchema.safeParse(form);
    const errs = {};
    if (!userParsed.success) {
      for (const issue of userParsed.error.issues) {
        errs[issue.path[0]] = issue.message;
      }
    }

    let orgPayload;
    if (includeOrg) {
      const orgParsed = organizationSchema.safeParse({
        ...orgForm,
        contactEmail: orgForm.contactEmail || form.email,
      });
      if (!orgParsed.success) {
        for (const issue of orgParsed.error.issues) {
          errs[`org_${issue.path[0]}`] = issue.message;
        }
      } else {
        const d = orgParsed.data;
        orgPayload = {
          name: d.name,
          type: d.type,
          industrySector: d.industrySector,
          contactEmail: d.contactEmail,
          contactPhone: d.contactPhone,
          address: {
            line1: d.line1,
            city: d.city,
            state: d.state,
            country: 'India',
            industrialZone: d.industrialZone,
          },
          coordinates: {
            longitude: d.longitude,
            latitude: d.latitude,
          },
        };
      }
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setFieldErrors({});
    const action = await dispatch(
      registerUser({
        ...userParsed.data,
        ...(orgPayload ? { organization: orgPayload } : {}),
      })
    );

    if (registerUser.fulfilled.match(action)) {
      toast.success('Account registered successfully');
      navigate(includeOrg ? '/app' : '/app/onboarding', { replace: true });
    } else {
      toast.error(action.payload?.message || 'Registration failed');
    }
  };

  const handleGoogleCredential = async (credential) => {
    dispatch(clearAuthError());
    const action = await dispatch(googleLoginUser({ credential, role: form.role }));
    if (googleLoginUser.fulfilled.match(action)) {
      toast.success('Signed in with Google');
      const target = action.payload?.user?.organizationId ? '/app' : '/app/onboarding';
      navigate(target, { replace: true });
    } else {
      toast.error(action.payload?.message || 'Google sign in failed');
    }
  };

  return (
    <div className="min-h-screen bg-(--ug-bg) text-(--ug-text)">
      <PublicNavbar />
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <Card className="p-6 sm:p-8">
          <Badge tone="amber">NEW OPERATOR &amp; ORGANIZATION REGISTRATION</Badge>
          <h1 className="mt-3 font-display text-2xl font-bold">Join the UPTIMEGRID Network</h1>
          <p className="mt-1 text-sm text-(--ug-text-muted)">
            Select your operational role. Administrator privileges cannot be self-assigned during
            public registration.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 flex items-center gap-2 border border-(--ug-emergency)/50 bg-(--ug-emergency-soft) p-3 text-xs text-(--ug-emergency)"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-6" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Full Name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                error={fieldErrors.name}
                placeholder="Aarav Deshmukh"
              />
              <Input
                label="Work Email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                error={fieldErrors.email}
                placeholder="engineer@plant.in"
              />
              <Input
                label="Password"
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                error={fieldErrors.password}
                hint="Minimum 8 characters"
              />
              <Select
                label="Operational Role"
                value={form.role}
                onChange={(e) => {
                  const nextRole = e.target.value;
                  setForm({ ...form, role: nextRole });
                  setOrgForm((prev) => ({
                    ...prev,
                    type:
                      nextRole === ROLES.SUPPLIER
                        ? ORG_TYPES.SUPPLIER
                        : nextRole === ROLES.WAREHOUSE_MANAGER
                          ? ORG_TYPES.WAREHOUSE
                          : ORG_TYPES.FACTORY,
                  }));
                }}
                error={fieldErrors.role}
                options={PUBLIC_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
              />
              <Input
                label="Job Title (Optional)"
                value={form.jobTitle}
                onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
                placeholder="Lead Maintenance Engineer"
              />
              <Input
                label="Phone (Optional)"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98XXXXXXXX"
              />
            </div>

            <div className="border-t border-(--ug-border) pt-5">
              <label className="inline-flex items-center gap-2.5 text-sm font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeOrg}
                  onChange={(e) => setIncludeOrg(e.target.checked)}
                  className="h-4 w-4 accent-(--ug-accent)"
                />
                <span>Register my organization now (recommended)</span>
              </label>

              {includeOrg && (
                <div className="mt-4 grid gap-4 border border-(--ug-border) bg-(--ug-bg) p-4 sm:grid-cols-2">
                  <Input
                    label="Organization Name"
                    value={orgForm.name}
                    onChange={(e) => setOrgForm({ ...orgForm, name: e.target.value })}
                    error={fieldErrors.org_name}
                    placeholder="Vidarbha Precision CNC Works"
                  />
                  <Select
                    label="Organization Type"
                    value={orgForm.type}
                    onChange={(e) => setOrgForm({ ...orgForm, type: e.target.value })}
                    options={Object.values(ORG_TYPES).map((t) => ({ value: t, label: t }))}
                  />
                  <Input
                    label="Organization Phone"
                    value={orgForm.contactPhone}
                    onChange={(e) => setOrgForm({ ...orgForm, contactPhone: e.target.value })}
                    error={fieldErrors.org_contactPhone}
                    placeholder="+91 712-200100"
                  />
                  <Input
                    label="Industrial Zone"
                    value={orgForm.industrialZone}
                    onChange={(e) => setOrgForm({ ...orgForm, industrialZone: e.target.value })}
                    placeholder="MIDC Hingna"
                  />
                  <Input
                    label="Street / Plot Address"
                    className="sm:col-span-2"
                    value={orgForm.line1}
                    onChange={(e) => setOrgForm({ ...orgForm, line1: e.target.value })}
                    error={fieldErrors.org_line1}
                    placeholder="Plot E-42, MIDC Hingna Industrial Estate"
                  />
                  <Input
                    label="City"
                    value={orgForm.city}
                    onChange={(e) => setOrgForm({ ...orgForm, city: e.target.value })}
                    error={fieldErrors.org_city}
                  />
                  <Input
                    label="State"
                    value={orgForm.state}
                    onChange={(e) => setOrgForm({ ...orgForm, state: e.target.value })}
                    error={fieldErrors.org_state}
                  />
                  <Input
                    label="Longitude"
                    type="number"
                    step="0.0001"
                    mono
                    value={orgForm.longitude}
                    onChange={(e) => setOrgForm({ ...orgForm, longitude: e.target.value })}
                    error={fieldErrors.org_longitude}
                  />
                  <Input
                    label="Latitude"
                    type="number"
                    step="0.0001"
                    mono
                    value={orgForm.latitude}
                    onChange={(e) => setOrgForm({ ...orgForm, latitude: e.target.value })}
                    error={fieldErrors.org_latitude}
                  />
                </div>
              )}
            </div>

            <Button type="submit" size="lg" className="w-full" loading={loading}>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Complete Registration
            </Button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-(--ug-border)" />
            <span className="font-mono text-[11px] uppercase tracking-wider text-(--ug-text-muted)">
              OR CONTINUE WITH GOOGLE AS {ROLE_LABELS[form.role]}
            </span>
            <div className="h-px flex-1 bg-(--ug-border)" />
          </div>

          <GoogleSignInButton loading={loading} onCredential={handleGoogleCredential} />

          <p className="mt-5 text-center text-sm text-(--ug-text-muted)">
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-(--ug-accent) hover:underline">
              Sign in here
            </Link>
          </p>
        </Card>
      </main>
    </div>
  );
}
