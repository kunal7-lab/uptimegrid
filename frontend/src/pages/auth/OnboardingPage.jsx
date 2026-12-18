import { useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Building2, MapPin } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input, Select } from '../../components/ui/Input';
import { NAGPUR_DEFAULT_COORDS, ORG_TYPES, ROLES } from '../../constants';
import { orgApi, supplierApi } from '../../services/api';
import { fetchCurrentUser } from '../../store/authSlice';
import { organizationSchema } from '../../validators/auth.validator';

const ZONE_PRESETS = [
  { label: 'MIDC Hingna', longitude: 78.9942, latitude: 21.1165, city: 'Nagpur' },
  { label: 'MIHAN SEZ', longitude: 79.0488, latitude: 21.0537, city: 'Nagpur' },
  { label: 'Butibori MIDC', longitude: 78.9612, latitude: 20.9278, city: 'Nagpur' },
  { label: 'Kalmeshwar MIDC', longitude: 78.9125, latitude: 21.2314, city: 'Nagpur' },
];

export function OnboardingPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);

  const [form, setForm] = useState({
    name: '',
    type:
      user?.role === ROLES.SUPPLIER
        ? ORG_TYPES.SUPPLIER
        : user?.role === ROLES.WAREHOUSE_MANAGER
          ? ORG_TYPES.WAREHOUSE
          : ORG_TYPES.FACTORY,
    industrySector: 'Industrial Manufacturing',
    contactEmail: user?.email || '',
    contactPhone: user?.phone || '',
    line1: '',
    city: 'Nagpur',
    state: 'Maharashtra',
    postalCode: '440016',
    industrialZone: 'MIDC Hingna',
    longitude: NAGPUR_DEFAULT_COORDS.longitude,
    latitude: NAGPUR_DEFAULT_COORDS.latitude,
  });
  const [createSupplierToo, setCreateSupplierToo] = useState(
    user?.role === ROLES.SUPPLIER || user?.role === ROLES.WAREHOUSE_MANAGER
  );
  const [manufacturers, setManufacturers] = useState('SKF, FAG, Siemens');
  const [categories, setCategories] = useState('BEARINGS, MOTORS, SENSORS');
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const parsed = organizationSchema.safeParse(form);
    if (!parsed.success) {
      const nextErrs = {};
      for (const issue of parsed.error.issues) {
        nextErrs[issue.path[0]] = issue.message;
      }
      setErrors(nextErrs);
      return;
    }

    setErrors({});
    setSubmitting(true);
    try {
      const d = parsed.data;
      if (!user?.organizationId) {
        await orgApi.createOrganization({
          name: d.name,
          type: d.type,
          industrySector: d.industrySector,
          contactEmail: d.contactEmail,
          contactPhone: d.contactPhone,
          address: {
            line1: d.line1,
            city: d.city,
            state: d.state,
            postalCode: d.postalCode,
            country: 'India',
            industrialZone: d.industrialZone,
          },
          coordinates: {
            longitude: d.longitude,
            latitude: d.latitude,
          },
        });
      }

      if (
        createSupplierToo &&
        [ROLES.SUPPLIER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR].includes(user?.role)
      ) {
        await supplierApi.createSupplier({
          displayName: d.name,
          contactName: user?.name || d.name,
          contactEmail: d.contactEmail,
          contactPhone: d.contactPhone,
          address: {
            line1: d.line1,
            city: d.city,
            state: d.state,
            postalCode: d.postalCode,
            country: 'India',
            industrialZone: d.industrialZone,
          },
          coordinates: {
            longitude: d.longitude,
            latitude: d.latitude,
          },
          supportedManufacturers: manufacturers
            .split(',')
            .map((v) => v.trim())
            .filter(Boolean),
          availableCategories: categories
            .split(',')
            .map((v) => v.trim())
            .filter(Boolean),
          serviceAreas: [d.industrialZone || d.city].filter(Boolean),
        });
      }

      await dispatch(fetchCurrentUser());
      toast.success('Organization onboarding complete');
      navigate('/app');
    } catch (err) {
      toast.error(err.message || 'Onboarding failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Card>
        <Badge tone="amber">ORGANIZATION ONBOARDING</Badge>
        <h1 className="mt-3 font-display text-2xl font-bold">Configure Your Facility / Depot</h1>
        <p className="mt-1 text-sm text-[var(--ug-text-muted)]">
          Link your user account to an industrial plant, supplier depot, or warehouse location.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs text-[var(--ug-text-muted)]">Quick Zone Presets:</span>
          {ZONE_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() =>
                setForm((prev) => ({
                  ...prev,
                  industrialZone: preset.label,
                  city: preset.city,
                  longitude: preset.longitude,
                  latitude: preset.latitude,
                }))
              }
              className="inline-flex items-center gap-1 border border-[var(--ug-border)] bg-[var(--ug-bg)] px-2.5 py-1 font-mono text-[11px] hover:border-[var(--ug-accent)] cursor-pointer"
            >
              <MapPin className="h-3 w-3 text-[var(--ug-accent)]" />
              {preset.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Organization Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              error={errors.name}
              placeholder="Apex Bearings MIDC"
            />
            <Select
              label="Organization Type"
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              options={Object.values(ORG_TYPES).map((t) => ({ value: t, label: t }))}
            />
            <Input
              label="Contact Email"
              type="email"
              value={form.contactEmail}
              onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
              error={errors.contactEmail}
            />
            <Input
              label="Contact Phone"
              value={form.contactPhone}
              onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
              error={errors.contactPhone}
            />
            <Input
              label="Address Line 1"
              className="sm:col-span-2"
              value={form.line1}
              onChange={(e) => setForm({ ...form, line1: e.target.value })}
              error={errors.line1}
            />
            <Input
              label="City"
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
              error={errors.city}
            />
            <Input
              label="State"
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
              error={errors.state}
            />
            <Input
              label="Industrial Zone"
              value={form.industrialZone}
              onChange={(e) => setForm({ ...form, industrialZone: e.target.value })}
            />
            <Input
              label="Industry Sector"
              value={form.industrySector}
              onChange={(e) => setForm({ ...form, industrySector: e.target.value })}
            />
            <Input
              label="Longitude"
              type="number"
              step="0.0001"
              mono
              value={form.longitude}
              onChange={(e) => setForm({ ...form, longitude: e.target.value })}
              error={errors.longitude}
            />
            <Input
              label="Latitude"
              type="number"
              step="0.0001"
              mono
              value={form.latitude}
              onChange={(e) => setForm({ ...form, latitude: e.target.value })}
              error={errors.latitude}
            />
          </div>

          {[ROLES.SUPPLIER, ROLES.WAREHOUSE_MANAGER].includes(user?.role) && (
            <div className="border border-[var(--ug-border)] bg-[var(--ug-bg)] p-4 space-y-3">
              <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={createSupplierToo}
                  onChange={(e) => setCreateSupplierToo(e.target.checked)}
                  className="h-4 w-4 accent-[var(--ug-accent)]"
                />
                <span>Also publish Supplier Discovery Profile (starts as UNVERIFIED)</span>
              </label>
              {createSupplierToo && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Input
                    label="Supported Manufacturers (comma-separated)"
                    value={manufacturers}
                    onChange={(e) => setManufacturers(e.target.value)}
                  />
                  <Input
                    label="Available Categories (comma-separated)"
                    value={categories}
                    onChange={(e) => setCategories(e.target.value)}
                  />
                </div>
              )}
            </div>
          )}

          <Button type="submit" loading={submitting}>
            <Building2 className="h-4 w-4" aria-hidden="true" />
            Save Organization &amp; Continue
          </Button>
        </form>
      </Card>
    </div>
  );
}
