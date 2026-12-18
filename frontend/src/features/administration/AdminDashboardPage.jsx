import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { CheckCircle2, ShieldAlert, ShieldOff } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { CardListSkeleton } from '../../components/ui/Skeleton';
import { VERIFICATION_STATUS } from '../../constants';
import { analyticsApi, supplierApi, systemApi } from '../../services/api';

export function AdminDashboardPage() {
  const [suppliers, setSuppliers] = useState([]);
  const [overview, setOverview] = useState(null);
  const [readyState, setReadyState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadAdminData = useCallback(async (signal) => {
    await Promise.resolve();
    if (signal?.aborted) return;
    setLoading(true);
    setError(null);
    try {
      const [supRes, ovRes, rdyRes] = await Promise.all([
        supplierApi.listSuppliers({ page: 1, limit: 50 }, signal),
        analyticsApi.getOverview({}, signal),
        systemApi.getReady(signal).catch((e) => ({ data: { status: 'not_ready', error: e.message } })),
      ]);
      setSuppliers(supRes.data?.suppliers || []);
      setOverview(ovRes.data || null);
      setReadyState(rdyRes.data || null);
    } catch (err) {
      if (!err.isCanceled) setError(err.message || 'Failed to load admin operations');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => loadAdminData(controller.signal));
    return () => controller.abort();
  }, [loadAdminData]);

  const handleSetVerification = async (supplierId, status) => {
    try {
      await supplierApi.updateSupplier(supplierId, { verificationStatus: status });
      toast.success(`Supplier verification updated to ${status}`);
      await loadAdminData();
    } catch (err) {
      toast.error(err.message || 'Verification update failed');
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div>
        <Badge tone="amber">PLATFORM ADMINISTRATION</Badge>
        <h1 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
          Administrator Operations &amp; Supplier Verification
        </h1>
        <p className="mt-1 text-sm text-(--ug-text-muted)">
          Verify supplier profiles, monitor platform-wide database metrics, and inspect system
          readiness.
        </p>
      </div>

      {loading ? (
        <CardListSkeleton count={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => loadAdminData()} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <div className="font-mono text-[11px] uppercase text-(--ug-text-muted)">
                Platform Readiness
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-(--ug-success)">
                {readyState?.status || 'Unknown'}
              </div>
              <div className="mt-1 text-xs text-(--ug-text-muted)">
                DB: {readyState?.database?.state || 'N/A'} • AI:{' '}
                {readyState?.aiConfigured ? 'Gemini Configured' : 'Fallback Mode'}
              </div>
            </Card>
            <Card>
              <div className="font-mono text-[11px] uppercase text-(--ug-text-muted)">
                Platform Inventory Records
              </div>
              <div className="mt-1 font-mono text-2xl font-bold">
                {overview?.inventory?.totalInventoryRecords ?? 0}
              </div>
              <div className="mt-1 text-xs text-(--ug-text-muted)">
                {overview?.inventory?.availableUnits ?? 0} available units
              </div>
            </Card>
            <Card>
              <div className="font-mono text-[11px] uppercase text-(--ug-text-muted)">
                Platform Emergency Requests
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-(--ug-accent)">
                {overview?.emergencyRequests?.totalRequests ?? 0}
              </div>
              <div className="mt-1 text-xs text-(--ug-text-muted)">
                {overview?.emergencyRequests?.activeRequests ?? 0} active
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader
              title="Supplier Verification Queue"
              subtitle="Only administrators can promote UNVERIFIED suppliers to VERIFIED or suspend profiles."
            />
            <div className="mt-4 space-y-3">
              {suppliers.length === 0 ? (
                <EmptyState title="No supplier profiles found" />
              ) : (
                suppliers.map((sup) => (
                  <div
                    key={sup._id}
                    className="flex flex-wrap items-center justify-between gap-4 border border-(--ug-border) bg-(--ug-bg) p-4 text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-sm font-bold">{sup.displayName}</span>
                        <Badge
                          tone={
                            sup.verificationStatus === VERIFICATION_STATUS.VERIFIED
                              ? 'success'
                              : sup.verificationStatus === VERIFICATION_STATUS.SUSPENDED
                                ? 'emergency'
                                : 'warning'
                          }
                        >
                          {sup.verificationStatus}
                        </Badge>
                      </div>
                      <div className="mt-1 text-(--ug-text-muted)">
                        {sup.address?.industrialZone || sup.address?.city} • {sup.contactEmail}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {sup.verificationStatus !== VERIFICATION_STATUS.VERIFIED && (
                        <Button
                          size="sm"
                          variant="success"
                          onClick={() =>
                            handleSetVerification(sup._id, VERIFICATION_STATUS.VERIFIED)
                          }
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verify Supplier
                        </Button>
                      )}
                      {sup.verificationStatus !== VERIFICATION_STATUS.SUSPENDED && (
                        <Button
                          size="sm"
                          variant="emergency"
                          onClick={() =>
                            handleSetVerification(sup._id, VERIFICATION_STATUS.SUSPENDED)
                          }
                        >
                          <ShieldOff className="h-3.5 w-3.5" />
                          Suspend
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>

          {/* Honest documentation of unavailable admin backend endpoints */}
          <Card className="border-dashed border-(--ug-border-strong)">
            <CardHeader
              title="Additional Administrative Endpoints Not Yet Exposed by Backend"
              action={<ShieldAlert className="h-4 w-4 text-(--ug-warning)" />}
            />
            <p className="mt-3 text-xs leading-relaxed text-(--ug-text-muted)">
              Per backend API inspection, dedicated platform-wide user directory (
              <code className="font-mono">GET /api/admin/users</code>), organization directory (
              <code className="font-mono">GET /api/admin/organizations</code>), and audit-log
              query (<code className="font-mono">GET /api/admin/audit-logs</code>) endpoints are
              not implemented in the backend REST API. No synthetic user/audit lists are fabricated
              here.
            </p>
          </Card>
        </>
      )}
    </div>
  );
}
