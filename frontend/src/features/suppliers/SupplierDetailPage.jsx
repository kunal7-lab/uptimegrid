import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Clock, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { ImageUploadGallery } from '../../components/common/ImageUploadGallery';
import { PartThumbnail } from '../../components/common/PartThumbnail';
import { PublicNavbar } from '../../components/layout/PublicNavbar';
import { Badge } from '../../components/ui/Badge';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Skeleton } from '../../components/ui/Skeleton';
import { inventoryApi, supplierApi } from '../../services/api';
import { formatINR } from '../../utils/formatters';
import { StockConfidenceBadge } from '../search/StockConfidenceBadge';

export function SupplierDetailPage({ inWorkspace = false }) {
  const { id } = useParams();
  const [supplier, setSupplier] = useState(null);
  const [inventory, setInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (controller.signal.aborted) return;
      setLoading(true);
      supplierApi
        .getSupplier(id, controller.signal)
        .then(async ({ data }) => {
          const sup = data?.supplier;
          setSupplier(sup);
          const orgId = sup?.organizationId?._id || sup?.organizationId;
          if (orgId) {
            const invRes = await inventoryApi.listInventory(
              { organizationId: orgId, limit: 30 },
              controller.signal
            );
            setInventory(invRes.data?.inventory || []);
          }
        })
        .catch((err) => {
          if (!err.isCanceled) setError(err.message || 'Failed to load supplier profile');
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    });
    return () => controller.abort();
  }, [id]);

  const inner = (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link
        to={inWorkspace ? '/app/suppliers' : '/suppliers'}
        className="inline-flex items-center gap-1.5 font-mono text-xs text-(--ug-text-muted) hover:text-(--ug-accent)"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Supplier Network
      </Link>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : error ? (
        <ErrorState message={error} />
      ) : !supplier ? (
        <EmptyState title="Supplier not found" />
      ) : (
        <>
          <Card className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={supplier.verificationStatus === 'VERIFIED' ? 'success' : 'warning'}>
                    {supplier.verificationStatus}
                  </Badge>
                  {supplier.operatingHours?.is24x7Emergency && (
                    <Badge tone="emergency">24x7 EMERGENCY DISPATCH</Badge>
                  )}
                </div>
                <h1 className="mt-2 font-display text-2xl font-bold">{supplier.displayName}</h1>
                <p className="mt-1 text-sm text-(--ug-text-muted)">{supplier.description}</p>
              </div>

              <div className="border border-(--ug-border) bg-(--ug-bg) p-3 text-right font-mono text-xs">
                <div className="text-(--ug-text-muted)">Avg Dispatch Readiness</div>
                <div className="text-lg font-bold text-(--ug-accent)">
                  ~{supplier.averageDispatchHours} hours
                </div>
              </div>
            </div>

            <div className="grid gap-4 border-t border-(--ug-border) pt-4 sm:grid-cols-3 text-xs">
              <div className="space-y-1">
                <div className="font-mono uppercase text-(--ug-text-muted)">Location</div>
                <div className="flex items-start gap-1.5">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 text-(--ug-accent) shrink-0" />
                  <span>
                    {supplier.address?.line1}, {supplier.address?.industrialZone},{' '}
                    {supplier.address?.city}, {supplier.address?.state}
                  </span>
                </div>
              </div>
              <div className="space-y-1">
                <div className="font-mono uppercase text-(--ug-text-muted)">Contact</div>
                <div className="flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-(--ug-accent)" />
                  <span>{supplier.contactPhone}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-(--ug-accent)" />
                  <span>{supplier.contactEmail}</span>
                </div>
              </div>
              <div className="space-y-1">
                <div className="font-mono uppercase text-(--ug-text-muted)">Operating Hours</div>
                <div className="flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-(--ug-accent)" />
                  <span>Weekdays: {supplier.operatingHours?.weekdays || '08:00-20:00'}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-(--ug-success)" />
                  <span>Service Radius: {supplier.maxDispatchRadiusKm} km</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-(--ug-border) pt-3">
              {(supplier.supportedManufacturers || []).map((m) => (
                <Badge key={m} tone="amber">
                  {m}
                </Badge>
              ))}
              {(supplier.availableCategories || []).map((c) => (
                <Badge key={c} tone="neutral">
                  {c}
                </Badge>
              ))}
            </div>

            {supplier.images?.length > 0 && (
              <div className="border-t border-(--ug-border) pt-4">
                <ImageUploadGallery
                  readOnly
                  images={supplier.images}
                  label="Supplier Facility & Product Showcase"
                />
              </div>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Available Spare-Part Stock"
              subtitle={`${inventory.length} active listing(s)`}
            />
            <div className="mt-4 space-y-3">
              {inventory.length === 0 ? (
                <EmptyState title="No active inventory listed for this supplier" />
              ) : (
                inventory.map((item) => (
                  <div
                    key={item._id}
                    className="flex flex-wrap items-center justify-between gap-3 border border-(--ug-border) bg-(--ug-bg) p-3.5 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <PartThumbnail images={item.images} alt={item.partName} className="h-10 w-10" />
                      <div>
                        <Link
                          to={`${inWorkspace ? '/app' : ''}/parts/${item.sparePartId}`}
                          className="font-mono font-bold text-(--ug-accent) hover:underline"
                        >
                          {item.partNumber}
                        </Link>
                        <div className="font-display text-sm font-semibold">{item.partName}</div>
                        <div className="text-(--ug-text-muted)">
                          {item.manufacturer} • {item.category} • {item.condition}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                      <StockConfidenceBadge stockConfidence={item.stockConfidence} />
                      <div className="text-right font-mono">
                        <div className="font-bold">{formatINR(item.unitPrice)}</div>
                        <div className="text-(--ug-success)">
                          {item.availableQuantity} available
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>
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
