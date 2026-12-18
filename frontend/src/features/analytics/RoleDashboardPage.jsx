import { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Lock,
  RefreshCw,
  Search,
  Share2,
  TrendingDown,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { CardListSkeleton } from '../../components/ui/Skeleton';
import { ROLE_LABELS, ROLES } from '../../constants';
import { analyticsApi, emergencyApi, inventoryApi, reservationApi } from '../../services/api';
import { formatDateTime, formatINR } from '../../utils/formatters';

export function RoleDashboardPage() {
  const navigate = useNavigate();
  const { user } = useSelector((state) => state.auth);
  const { lastEventAt, unreadCount } = useSelector((state) => state.notifications);
  const { history: searchHistory } = useSelector((state) => state.search);

  const [overview, setOverview] = useState(null);
  const [requests, setRequests] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const orgId = user?.organizationId?._id || user?.organizationId?.id || user?.organizationId;
  const userRole = user?.role;
  const isSupplyRole = [ROLES.SUPPLIER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR].includes(
    userRole
  );

  const loadDashboard = useCallback(
    async (signal) => {
      await Promise.resolve();
      if (signal?.aborted) return;
      if (!orgId && userRole !== ROLES.ADMINISTRATOR) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const jobs = [
          analyticsApi.getOverview({}, signal),
          emergencyApi.listRequests({ page: 1, limit: 5 }, signal),
          reservationApi.listReservations({ page: 1, limit: 5 }, signal),
        ];
        if (isSupplyRole) {
          jobs.push(
            inventoryApi.listInventory(
              {
                page: 1,
                limit: 5,
                lowStockOnly: true,
                ...(orgId && userRole !== ROLES.ADMINISTRATOR
                  ? { organizationId: orgId }
                  : {}),
              },
              signal
            )
          );
        }

        const results = await Promise.all(jobs);
        setOverview(results[0]?.data || null);
        setRequests(results[1]?.data?.requests || []);
        setReservations(results[2]?.data?.reservations || []);
        if (results[3]) {
          setLowStockItems(results[3]?.data?.inventory || []);
        }
      } catch (err) {
        if (!err.isCanceled) setError(err.message || 'Failed to load mission control');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [isSupplyRole, orgId, userRole]
  );

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => loadDashboard(controller.signal));
    return () => controller.abort();
  }, [loadDashboard, lastEventAt]);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge tone="amber">{ROLE_LABELS[user?.role] || user?.role} WORKSPACE</Badge>
          <h1 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
            Mission Control — {user?.name}
          </h1>
          <p className="mt-1 text-sm text-(--ug-text-muted)">
            Live operational overview powered by database metrics and Socket.IO alerts.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => loadDashboard()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Sync
          </Button>
          {user?.role === ROLES.MAINTENANCE_ENGINEER && (
            <>
              <Link to="/app/search">
                <Button size="sm" variant="outline">
                  <Search className="h-3.5 w-3.5" />
                  Find Spare Part
                </Button>
              </Link>
              <Link to="/app/emergency/new">
                <Button size="sm" variant="emergency">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Trigger SOS
                </Button>
              </Link>
            </>
          )}
          {isSupplyRole && (
            <Link to="/app/inventory">
              <Button size="sm">
                <Boxes className="h-3.5 w-3.5" />
                Manage Inventory &amp; CSV
              </Button>
            </Link>
          )}
        </div>
      </div>

      {!user?.organizationId && user?.role !== ROLES.ADMINISTRATOR ? (
        <EmptyState
          title="Organization Onboarding Required"
          description="Link your account to a factory, supplier depot, or warehouse before viewing tenant metrics and SOS operations."
          actionLabel="Complete Onboarding"
          onAction={() => navigate('/app/onboarding')}
        />
      ) : loading ? (
        <CardListSkeleton count={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => loadDashboard()} />
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <div className="font-mono text-[11px] uppercase text-(--ug-text-muted)">
                Active Emergency SOS
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-(--ug-accent)">
                {overview?.emergencyRequests?.activeRequests ?? 0}
              </div>
              <div className="mt-1 text-xs text-(--ug-text-muted)">
                {overview?.emergencyRequests?.fulfilledRequests ?? 0} fulfilled total
              </div>
            </Card>
            <Card>
              <div className="font-mono text-[11px] uppercase text-(--ug-text-muted)">
                {isSupplyRole ? 'Available Units (Org)' : 'Network Inventory (Org)'}
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-(--ug-text)">
                {overview?.inventory?.availableUnits ?? 0}
              </div>
              <div className="mt-1 text-xs text-(--ug-text-muted)">
                {overview?.inventory?.lowStockCount ?? 0} low-stock alert(s)
              </div>
            </Card>
            <Card>
              <div className="font-mono text-[11px] uppercase text-(--ug-text-muted)">
                Est. Downtime Avoided
              </div>
              <div className="mt-1 flex items-center gap-2 font-mono text-2xl font-bold text-(--ug-success)">
                <TrendingDown className="h-5 w-5" />
                {overview?.downtimeEstimates?.estimatedDowntimeAvoidedHours ?? 0}h
              </div>
              <div className="mt-1 text-xs text-(--ug-text-muted)">
                Est. {formatINR(overview?.downtimeEstimates?.estimatedFinancialLossAvoided ?? 0)}
              </div>
            </Card>
            <Card>
              <div className="font-mono text-[11px] uppercase text-(--ug-text-muted)">
                Unread Alerts
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-(--ug-text)">
                {unreadCount}
              </div>
              <Link to="/app/notifications" className="mt-1 inline-block text-xs text-(--ug-accent) hover:underline">
                Open Notification Center →
              </Link>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            {/* Active / Recent Emergency Requests */}
            <Card>
              <CardHeader
                title={isSupplyRole ? 'Incoming & Active SOS Feed' : 'My Emergency Requests'}
                action={
                  <Link to="/app/emergency" className="text-xs font-medium text-(--ug-accent) hover:underline">
                    View all →
                  </Link>
                }
              />
              <div className="mt-4 space-y-2.5">
                {requests.length === 0 ? (
                  <EmptyState title="No emergency requests yet" />
                ) : (
                  requests.map((r) => (
                    <Link
                      key={r._id}
                      to={`/app/emergency/${r._id}`}
                      className="flex items-center justify-between gap-3 border border-(--ug-border) bg-(--ug-surface-elevated) p-3 hover:border-(--ug-accent)/50"
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-bold text-(--ug-accent)">
                          {r.requestCode} • {r.status}
                        </div>
                        <div className="truncate text-sm font-medium">{r.title}</div>
                        <div className="text-xs text-(--ug-text-muted)">
                          Qty {r.requiredQuantity} • {formatDateTime(r.deliveryDeadline)}
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-(--ug-text-muted)" />
                    </Link>
                  ))
                )}
              </div>
            </Card>

            {/* Active Reservations */}
            <Card>
              <CardHeader
                title="Stock Reservations"
                action={
                  <Link to="/app/reservations" className="text-xs font-medium text-(--ug-accent) hover:underline">
                    Manage →
                  </Link>
                }
              />
              <div className="mt-4 space-y-2.5">
                {reservations.length === 0 ? (
                  <EmptyState icon={Lock} title="No reservations recorded" />
                ) : (
                  reservations.map((rsv) => (
                    <div
                      key={rsv._id}
                      className="flex items-center justify-between gap-3 border border-(--ug-border) bg-(--ug-surface-elevated) p-3 text-xs"
                    >
                      <div>
                        <div className="font-mono font-bold text-(--ug-accent)">
                          {rsv.reservationCode}
                        </div>
                        <div className="font-medium">
                          {rsv.inventoryId?.partName || 'Spare Part'} × {rsv.quantity}
                        </div>
                      </div>
                      <div className="text-right">
                        <Badge tone={rsv.status === 'ACTIVE' ? 'amber' : 'success'}>
                          {rsv.status}
                        </Badge>
                        <div className="mt-1 font-mono text-(--ug-text-muted)">
                          {formatINR(rsv.totalAmount)}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>

          {/* Role-Specific Bottom Panel */}
          {isSupplyRole ? (
            <Card>
              <CardHeader
                title="Low-Stock Inventory Warnings"
                subtitle="Items at or below configured low-stock threshold"
                action={
                  <Link to="/app/inventory" className="text-xs text-(--ug-accent) hover:underline">
                    Open Inventory →
                  </Link>
                }
              />
              <div className="mt-4 space-y-2">
                {lowStockItems.length === 0 ? (
                  <div className="text-xs text-(--ug-text-muted)">
                    No low-stock listings currently flagged.
                  </div>
                ) : (
                  lowStockItems.map((inv) => (
                    <div
                      key={inv._id}
                      className="flex items-center justify-between border border-(--ug-border) bg-(--ug-surface-elevated) p-3 text-xs"
                    >
                      <div>
                        <span className="font-mono font-bold text-(--ug-accent)">
                          {inv.partNumber}
                        </span>{' '}
                        — {inv.partName}
                      </div>
                      <Badge tone="emergency">
                        {inv.availableQuantity} avail (min {inv.lowStockThreshold})
                      </Badge>
                    </div>
                  ))
                )}
              </div>
            </Card>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader
                  title="Recent Spare-Part Searches"
                  action={
                    <Link to="/app/search" className="text-xs text-(--ug-accent) hover:underline">
                      New Search →
                    </Link>
                  }
                />
                <div className="mt-4 space-y-2">
                  {searchHistory.length === 0 ? (
                    <div className="text-xs text-(--ug-text-muted)">
                      No recent searches in this browser session.
                    </div>
                  ) : (
                    searchHistory.slice(0, 4).map((item) => (
                      <Link
                        key={item.id}
                        to={`/app/search?q=${encodeURIComponent(item.query)}`}
                        className="block border border-(--ug-border) bg-(--ug-surface-elevated) p-2.5 text-xs hover:border-(--ug-accent)/50"
                      >
                        <div className="font-medium">{item.query}</div>
                      </Link>
                    ))
                  )}
                </div>
              </Card>

              <Card>
                <CardHeader
                  title="Inter-Factory Surplus Network"
                  action={
                    <Link to="/app/resources" className="text-xs text-(--ug-accent) hover:underline">
                      Browse Resources →
                    </Link>
                  }
                />
                <div className="mt-4 flex items-center gap-3 text-xs text-(--ug-text-muted)">
                  <Share2 className="h-8 w-8 text-(--ug-accent) shrink-0" />
                  <p>
                    Check peer factories for idle surplus bearings, motors, or sensors when
                    commercial suppliers are out of stock.
                  </p>
                </div>
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
}
