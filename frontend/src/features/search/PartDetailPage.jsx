import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AlertTriangle, ArrowLeft, Cpu, Lock, MapPin } from 'lucide-react';
import { ImageUploadGallery } from '../../components/common/ImageUploadGallery';
import { PublicNavbar } from '../../components/layout/PublicNavbar';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Skeleton } from '../../components/ui/Skeleton';
import { inventoryApi, partsApi, reservationApi } from '../../services/api';
import { formatINR } from '../../utils/formatters';
import { StockConfidenceBadge } from './StockConfidenceBadge';

export function PartDetailPage({ inWorkspace = false }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useSelector((state) => state.auth);

  const [part, setPart] = useState(null);
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reservingId, setReservingId] = useState(null);
  const [failedHeroUrls, setFailedHeroUrls] = useState({});

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => {
      if (controller.signal.aborted) return;
      setLoading(true);
      setError(null);
      partsApi
        .getPart(id, controller.signal)
        .then(async ({ data }) => {
          const fetchedPart = data?.part;
          setPart(fetchedPart);
          if (fetchedPart?.partNumber) {
            const invRes = await inventoryApi.listInventory(
              { partNumber: fetchedPart.partNumber, limit: 30 },
              controller.signal
            );
            setListings(invRes.data?.inventory || []);
          }
        })
        .catch((err) => {
          if (!err.isCanceled) setError(err.message || 'Failed to load spare part details');
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    });
    return () => controller.abort();
  }, [id]);

  const handleQuickReserve = async (listing) => {
    if (!isAuthenticated) {
      toast.error('Sign in to reserve inventory');
      navigate('/login');
      return;
    }
    setReservingId(listing._id);
    try {
      const { data } = await reservationApi.createReservation({
        inventoryId: listing._id,
        quantity: 1,
        expiresInHours: 6,
      });
      toast.success(`Reserved 1 unit (${data.reservation?.reservationCode})`);
      const invRes = await inventoryApi.listInventory({ partNumber: part.partNumber, limit: 30 });
      setListings(invRes.data?.inventory || []);
    } catch (err) {
      toast.error(err.message || 'Reservation failed');
    } finally {
      setReservingId(null);
    }
  };

  const inner = (
    <div className="mx-auto max-w-6xl space-y-6">
      <Link
        to={inWorkspace ? '/app/search' : '/search'}
        className="inline-flex items-center gap-1.5 font-mono text-xs text-(--ug-text-muted) hover:text-(--ug-accent)"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Spare-Part Search
      </Link>

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-10 w-1/2" />
          <Skeleton className="h-60 w-full" />
        </div>
      ) : error ? (
        <ErrorState message={error} />
      ) : !part ? (
        <EmptyState title="Spare part not found" />
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="space-y-4 lg:col-span-5">
              {(() => {
                const candidateImages =
                  part.images?.length > 0
                    ? part.images
                    : listings.flatMap((l) => l.images || []);
                const heroImage = candidateImages.find(
                  (img) => img?.url && !failedHeroUrls[img.url]
                );
                return (
                  <div className="flex h-52 items-center justify-center overflow-hidden border border-(--ug-border) bg-(--ug-bg) ug-blueprint-grid">
                    {heroImage ? (
                      <img
                        src={heroImage.url}
                        alt={part.partName}
                        onError={() =>
                          setFailedHeroUrls((prev) => ({
                            ...prev,
                            [heroImage.url]: true,
                          }))
                        }
                        className="h-full w-full object-contain p-2"
                      />
                    ) : (
                      <div className="text-center space-y-2">
                        <Cpu className="mx-auto h-12 w-12 text-(--ug-accent)" />
                        <div className="font-mono text-sm font-bold text-(--ug-accent)">
                          {part.partNumber}
                        </div>
                        <div className="font-mono text-[11px] uppercase text-(--ug-text-muted)">
                          {part.category} • {part.unitOfMeasure}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {(part.images?.length > 0 || listings.some((l) => l.images?.length > 0)) && (
                <ImageUploadGallery
                  readOnly
                  label="Spare-Part & Supplier Photos"
                  images={
                    part.images?.length > 0
                      ? part.images
                      : listings.flatMap((l) => l.images || []).slice(0, 4)
                  }
                />
              )}

              <div>
                <Badge tone="amber">{part.manufacturer}</Badge>
                <h1 className="mt-2 font-display text-2xl font-bold">{part.partName}</h1>
                {part.description && (
                  <p className="mt-2 text-sm text-(--ug-text-muted)">{part.description}</p>
                )}
              </div>

              <Button
                variant="emergency"
                className="w-full"
                onClick={() =>
                  navigate(
                    `/app/emergency/new?partName=${encodeURIComponent(part.partName)}&partNumber=${encodeURIComponent(part.partNumber)}&manufacturer=${encodeURIComponent(part.manufacturer)}&category=${encodeURIComponent(part.category)}`
                  )
                }
              >
                <AlertTriangle className="h-4 w-4" />
                Trigger Emergency SOS for Part
              </Button>
            </Card>

            <Card className="space-y-5 lg:col-span-7">
              <CardHeader title="Technical Specifications & Compatibility" />
              <div className="overflow-x-auto border border-(--ug-border)">
                <table className="w-full text-left text-xs">
                  <tbody className="divide-y divide-(--ug-border)">
                    {Object.entries(part.technicalSpecs || {}).length === 0 ? (
                      <tr>
                        <td className="p-3 text-(--ug-text-muted)">
                          No detailed technical specification attributes recorded.
                        </td>
                      </tr>
                    ) : (
                      Object.entries(part.technicalSpecs || {}).map(([k, v]) => (
                        <tr key={k}>
                          <td className="w-1/2 bg-(--ug-bg) p-3 font-mono text-(--ug-text-muted)">
                            {k}
                          </td>
                          <td className="p-3 font-mono font-semibold">{String(v)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div>
                <h3 className="font-mono text-xs uppercase text-(--ug-text-muted)">
                  Compatible Machine Models
                </h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(part.machineModels || []).length === 0 ? (
                    <span className="text-xs text-(--ug-text-muted)">None listed</span>
                  ) : (
                    part.machineModels.map((model) => (
                      <Badge key={model} tone="neutral">
                        {model}
                      </Badge>
                    ))
                  )}
                </div>
              </div>

              <div>
                <h3 className="font-mono text-xs uppercase text-(--ug-text-muted)">
                  Referenced Alternatives (Requires Technical Verification)
                </h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(part.alternativePartNumbers || []).length === 0 ? (
                    <span className="text-xs text-(--ug-text-muted)">
                      No alternative part numbers recorded
                    </span>
                  ) : (
                    part.alternativePartNumbers.map((alt) => (
                      <Badge key={alt} tone="warning">
                        {alt}
                      </Badge>
                    ))
                  )}
                </div>
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader
              title="Live Supplier Inventory Listings"
              subtitle={`${listings.length} warehouse/supplier record(s) found`}
            />
            <div className="mt-4 space-y-3">
              {listings.length === 0 ? (
                <EmptyState
                  title="No active stock listings"
                  description="Broadcast an Emergency SOS request to check supplier standby availability."
                />
              ) : (
                listings.map((inv) => (
                  <div
                    key={inv._id}
                    className="flex flex-wrap items-center justify-between gap-4 border border-(--ug-border) bg-(--ug-bg) p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display font-bold">
                          {inv.supplierId?.displayName || inv.warehouseName}
                        </span>
                        <Badge tone={inv.supplierId?.verificationStatus === 'VERIFIED' ? 'success' : 'neutral'}>
                          {inv.supplierId?.verificationStatus || 'PARTICIPANT'}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-(--ug-text-muted)">
                        <MapPin className="h-3.5 w-3.5 text-(--ug-accent)" />
                        <span>
                          {inv.address?.industrialZone || inv.address?.city || 'Location recorded'} •
                          Dispatch ~{inv.estimatedDispatchHours}h
                        </span>
                      </div>
                      <StockConfidenceBadge
                        stockConfidence={inv.stockConfidence}
                        lastStockConfirmedAt={inv.lastStockConfirmedAt}
                        showDetails
                      />
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <div className="font-mono text-sm font-bold">{formatINR(inv.unitPrice)}</div>
                        <div className="font-mono text-xs text-(--ug-success)">
                          {inv.availableQuantity} available
                        </div>
                      </div>
                      <Button
                        size="sm"
                        disabled={!inv.availableQuantity || inv.availableQuantity <= 0}
                        loading={reservingId === inv._id}
                        onClick={() => handleQuickReserve(inv)}
                      >
                        <Lock className="h-3.5 w-3.5" />
                        Reserve 1
                      </Button>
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
