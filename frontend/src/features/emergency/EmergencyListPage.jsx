import { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, Clock, Plus, RefreshCw } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Select } from '../../components/ui/Input';
import { Pagination } from '../../components/ui/Pagination';
import { CardListSkeleton } from '../../components/ui/Skeleton';
import { EMERGENCY_STATUS, URGENCY_LEVELS } from '../../constants';
import { emergencyApi } from '../../services/api';
import { formatDateTime, formatINR } from '../../utils/formatters';

function statusTone(status) {
  if ([EMERGENCY_STATUS.DELIVERED, EMERGENCY_STATUS.CLOSED].includes(status)) return 'success';
  if ([EMERGENCY_STATUS.CANCELLED, EMERGENCY_STATUS.EXPIRED].includes(status)) return 'emergency';
  if ([EMERGENCY_STATUS.RESERVED, EMERGENCY_STATUS.DISPATCHED].includes(status)) return 'info';
  if (status === EMERGENCY_STATUS.QUOTED) return 'amber';
  return 'warning';
}

export function EmergencyListPage() {
  const navigate = useNavigate();
  const { lastEventAt } = useSelector((state) => state.notifications);
  const [requests, setRequests] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filters, setFilters] = useState({
    status: '',
    urgency: '',
    scope: 'all',
    page: 1,
  });

  const loadRequests = useCallback(
    async (signal) => {
      await Promise.resolve();
      if (signal?.aborted) return;
      setLoading(true);
      setError(null);
      try {
        const params = {
          page: filters.page,
          limit: 12,
          scope: filters.scope,
          ...(filters.status ? { status: filters.status } : {}),
          ...(filters.urgency ? { urgency: filters.urgency } : {}),
        };
        const { data, meta } = await emergencyApi.listRequests(params, signal);
        setRequests(data?.requests || []);
        setPagination(meta?.pagination || null);
      } catch (err) {
        if (!err.isCanceled) setError(err.message || 'Failed to load emergency requests');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [filters]
  );

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => loadRequests(controller.signal));
    return () => controller.abort();
  }, [loadRequests, lastEventAt]);

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge tone="emergency">EMERGENCY SOS NETWORK</Badge>
          <h1 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
            Emergency Procurement &amp; Dispatch Board
          </h1>
          <p className="mt-1 text-sm text-(--ug-text-muted)">
            Track breakdown requests from initial SOS broadcast through supplier quotation, atomic
            reservation, and delivery confirmation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => loadRequests()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          <Link to="/app/emergency/new">
            <Button size="sm" variant="emergency">
              <Plus className="h-4 w-4" />
              Trigger SOS
            </Button>
          </Link>
        </div>
      </div>

      <Card className="grid gap-3 sm:grid-cols-3">
        <Select
          label="Status"
          value={filters.status}
          onChange={(e) => setFilters({ ...filters, status: e.target.value, page: 1 })}
        >
          <option value="">All Statuses</option>
          {Object.values(EMERGENCY_STATUS).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
        <Select
          label="Urgency"
          value={filters.urgency}
          onChange={(e) => setFilters({ ...filters, urgency: e.target.value, page: 1 })}
        >
          <option value="">All Urgencies</option>
          {Object.values(URGENCY_LEVELS).map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </Select>
        <Select
          label="Visibility Scope"
          value={filters.scope}
          onChange={(e) => setFilters({ ...filters, scope: e.target.value, page: 1 })}
        >
          <option value="all">All Authorized Network Requests</option>
          <option value="mine">My Organization Only</option>
        </Select>
      </Card>

      {loading ? (
        <CardListSkeleton count={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => loadRequests()} />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="No emergency requests found"
          description="Create a new Emergency SOS request when a machine breakdown requires urgent spare parts."
          actionLabel="Trigger Emergency SOS"
          onAction={() => navigate('/app/emergency/new')}
        />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {requests.map((reqItem) => (
              <Card key={reqItem._id} className="flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-(--ug-accent)">
                          {reqItem.requestCode}
                        </span>
                        <Badge tone={reqItem.urgency === 'CRITICAL' ? 'emergency' : 'warning'}>
                          {reqItem.urgency}
                        </Badge>
                      </div>
                      <h2 className="mt-1 font-display text-base font-bold">{reqItem.title}</h2>
                    </div>
                    <Badge tone={statusTone(reqItem.status)}>{reqItem.status}</Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 border-y border-(--ug-border) py-2.5 text-xs">
                    <div>
                      <div className="text-[10px] uppercase text-(--ug-text-muted)">
                        Part / Qty
                      </div>
                      <div className="font-mono font-semibold">
                        {reqItem.partNumber || reqItem.partName} × {reqItem.requiredQuantity}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] uppercase text-(--ug-text-muted)">
                        Downtime Rate
                      </div>
                      <div className="font-mono font-semibold text-(--ug-emergency)">
                        {reqItem.downtimeCostPerHour
                          ? `${formatINR(reqItem.downtimeCostPerHour)}/hr`
                          : 'Not specified'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-(--ug-text-muted)">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-(--ug-accent)" />
                      Deadline: {formatDateTime(reqItem.deliveryDeadline)}
                    </span>
                    <span className="font-mono text-[11px]">
                      {reqItem.address?.industrialZone || reqItem.address?.city || ''}
                    </span>
                  </div>
                </div>

                <div className="flex justify-end">
                  <Link to={`/app/emergency/${reqItem._id}`}>
                    <Button size="sm" variant="outline">
                      Open Operations Room →
                    </Button>
                  </Link>
                </div>
              </Card>
            ))}
          </div>

          <Pagination
            pagination={pagination}
            onPageChange={(page) => setFilters((prev) => ({ ...prev, page }))}
          />
        </>
      )}
    </div>
  );
}
