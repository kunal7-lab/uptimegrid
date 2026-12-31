import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, List, Map as MapIcon, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { PublicNavbar } from '../../components/layout/PublicNavbar';
import { PartThumbnail } from '../../components/common/PartThumbnail';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorBoundary } from '../../components/ui/ErrorBoundary';
import { ErrorState } from '../../components/ui/ErrorState';
import { Input, Select } from '../../components/ui/Input';
import { Pagination } from '../../components/ui/Pagination';
import { CardListSkeleton, Skeleton } from '../../components/ui/Skeleton';
import { INDUSTRIAL_CATEGORIES, NAGPUR_DEFAULT_COORDS, VERIFICATION_STATUS } from '../../constants';
import { supplierApi } from '../../services/api';

const SupplierMap = lazy(() =>
  import('./SupplierMap').then((mod) => ({ default: mod.SupplierMap }))
);

export function SuppliersPage({ inWorkspace = false }) {
  const [suppliers, setSuppliers] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showMap, setShowMap] = useState(true);

  const [filters, setFilters] = useState({
    q: '',
    manufacturer: '',
    category: '',
    verificationStatus: '',
    industrialZone: '',
    useGeo: true,
    lng: NAGPUR_DEFAULT_COORDS.longitude,
    lat: NAGPUR_DEFAULT_COORDS.latitude,
    radiusKm: 150,
    page: 1,
  });

  const loadSuppliers = useCallback(
    async (signal) => {
      await Promise.resolve();
      if (signal?.aborted) return;
      setLoading(true);
      setError(null);
      try {
        const params = {
          page: filters.page,
          limit: 12,
          ...(filters.q.trim() ? { q: filters.q.trim() } : {}),
          ...(filters.manufacturer.trim() ? { manufacturer: filters.manufacturer.trim() } : {}),
          ...(filters.category ? { category: filters.category } : {}),
          ...(filters.verificationStatus ? { verificationStatus: filters.verificationStatus } : {}),
          ...(filters.industrialZone.trim() ? { industrialZone: filters.industrialZone.trim() } : {}),
          ...(filters.useGeo
            ? { lng: filters.lng, lat: filters.lat, radiusKm: filters.radiusKm }
            : {}),
        };
        const { data, meta } = await supplierApi.listSuppliers(params, signal);
        setSuppliers(data?.suppliers || []);
        setPagination(meta?.pagination || null);
      } catch (err) {
        if (!err.isCanceled) setError(err.message || 'Failed to load supplier directory');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [filters]
  );

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => loadSuppliers(controller.signal));
    return () => controller.abort();
  }, [loadSuppliers]);

  const inner = (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge tone="amber">SUPPLIER NETWORK DISCOVERY</Badge>
          <h1 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
            Industrial Supplier Directory &amp; Geographic Map
          </h1>
          <p className="mt-1 text-sm text-(--ug-text-muted)">
            Filter participating depots by manufacturer, category, verification status, and
            Haversine proximity.
          </p>
        </div>

        <div className="inline-flex border border-(--ug-border) bg-(--ug-surface)">
          <button
            type="button"
            onClick={() => setShowMap(true)}
            aria-pressed={showMap}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium cursor-pointer ${
              showMap ? 'bg-(--ug-accent) text-(--ug-accent-ink)' : ''
            }`}
          >
            <MapIcon className="h-3.5 w-3.5" />
            Map + List
          </button>
          <button
            type="button"
            onClick={() => setShowMap(false)}
            aria-pressed={!showMap}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium cursor-pointer ${
              !showMap ? 'bg-(--ug-accent) text-(--ug-accent-ink)' : ''
            }`}
          >
            <List className="h-3.5 w-3.5" />
            List Only
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <Card className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <Input
          label="Keyword / Area"
          value={filters.q}
          onChange={(e) => setFilters({ ...filters, q: e.target.value, page: 1 })}
          placeholder="Hingna, MIHAN, Bearing"
        />
        <Input
          label="Manufacturer"
          value={filters.manufacturer}
          onChange={(e) => setFilters({ ...filters, manufacturer: e.target.value, page: 1 })}
          placeholder="SKF, Siemens"
        />
        <Select
          label="Category"
          value={filters.category}
          onChange={(e) => setFilters({ ...filters, category: e.target.value, page: 1 })}
        >
          <option value="">All Categories</option>
          {INDUSTRIAL_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
        <Select
          label="Verification"
          value={filters.verificationStatus}
          onChange={(e) => setFilters({ ...filters, verificationStatus: e.target.value, page: 1 })}
        >
          <option value="">All Statuses</option>
          {Object.values(VERIFICATION_STATUS).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
        <Input
          label="Radius (km)"
          type="number"
          min="5"
          max="2000"
          mono
          value={filters.radiusKm}
          onChange={(e) => setFilters({ ...filters, radiusKm: e.target.value, page: 1 })}
        />
        <div className="flex items-end">
          <label className="inline-flex h-10 items-center gap-2 border border-(--ug-border) bg-(--ug-bg) px-3 text-xs cursor-pointer w-full">
            <input
              type="checkbox"
              checked={filters.useGeo}
              onChange={(e) => setFilters({ ...filters, useGeo: e.target.checked, page: 1 })}
              className="accent-(--ug-accent)"
            />
            <span>Geo Filter (Nagpur)</span>
          </label>
        </div>
      </Card>

      {showMap && (
        <ErrorBoundary>
          <Suspense fallback={<Skeleton className="h-95 w-full" />}>
            <SupplierMap
              suppliers={suppliers}
              centerCoords={{ longitude: Number(filters.lng), latitude: Number(filters.lat) }}
            />
          </Suspense>
        </ErrorBoundary>
      )}

      {loading ? (
        <CardListSkeleton count={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => loadSuppliers()} />
      ) : suppliers.length === 0 ? (
        <EmptyState
          title="No suppliers matched your filters"
          description="Try widening the geographic radius or clearing manufacturer/category filters."
        />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {suppliers.map((sup) => (
              <Card key={sup._id} className="flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <PartThumbnail
                        images={sup.images}
                        alt={sup.displayName}
                        className="h-10 w-10"
                        hideWhenEmpty
                      />
                      <div>
                        <h2 className="font-display text-base font-bold">{sup.displayName}</h2>
                        <div className="mt-1 flex items-center gap-1.5 text-xs text-(--ug-text-muted)">
                          <MapPin className="h-3.5 w-3.5 text-(--ug-accent)" />
                          <span>
                            {sup.address?.industrialZone || sup.address?.city}, {sup.address?.state}
                          </span>
                        </div>
                      </div>
                    </div>
                    <Badge tone={sup.verificationStatus === 'VERIFIED' ? 'success' : 'warning'}>
                      {sup.verificationStatus}
                    </Badge>
                  </div>

                  {sup.description && (
                    <p className="text-xs text-(--ug-text-muted) line-clamp-2">
                      {sup.description}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-1.5">
                    {(sup.supportedManufacturers || []).slice(0, 5).map((m) => (
                      <Badge key={m} tone="neutral">
                        {m}
                      </Badge>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2 border-t border-(--ug-border) pt-2.5 font-mono text-[11px]">
                    <div className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-(--ug-accent)" />
                      <span>~{sup.averageDispatchHours}h dispatch</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-(--ug-success)" />
                      <span>
                        {sup.straightLineDistanceKm !== undefined &&
                        sup.straightLineDistanceKm !== null
                          ? `${sup.straightLineDistanceKm} km`
                          : `Radius ${sup.maxDispatchRadiusKm} km`}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-(--ug-border) pt-3">
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-(--ug-text-muted)">
                    <Phone className="h-3 w-3" />
                    {sup.contactPhone}
                  </span>
                  <Link to={`${inWorkspace ? '/app' : ''}/suppliers/${sup._id}`}>
                    <Button size="sm" variant="outline">
                      View Profile
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>
          <Pagination
            pagination={pagination}
            onPageChange={(nextPage) => setFilters((prev) => ({ ...prev, page: nextPage }))}
          />
        </>
      )}
    </div>
  );

  if (inWorkspace) return inner;

  return (
    <div className="min-h-screen bg-(--ug-bg) text-(--ug-text)">
      <PublicNavbar />
      <main className="px-4 py-8 sm:px-6">{inner}</main>
    </div>
  );
}
