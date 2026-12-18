import { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import { CheckCircle2, Clock, Lock, RefreshCw, XCircle } from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Input, Select } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Pagination } from '../../components/ui/Pagination';
import { CardListSkeleton } from '../../components/ui/Skeleton';
import { RESERVATION_STATUS } from '../../constants';
import { reservationApi } from '../../services/api';
import { formatCountdown, formatDateTime, formatINR } from '../../utils/formatters';

function statusTone(status) {
  if (status === RESERVATION_STATUS.FULFILLED) return 'success';
  if (status === RESERVATION_STATUS.ACTIVE) return 'amber';
  if (status === RESERVATION_STATUS.CANCELLED) return 'emergency';
  return 'neutral';
}

export function ReservationsPage() {
  const { lastEventAt } = useSelector((state) => state.notifications);
  const [reservations, setReservations] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('No longer required');
  const [fulfillTarget, setFulfillTarget] = useState(null);
  const [processing, setProcessing] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadReservations = useCallback(
    async (signal) => {
      await Promise.resolve();
      if (signal?.aborted) return;
      setLoading(true);
      setError(null);
      try {
        const params = {
          page,
          limit: 12,
          ...(statusFilter ? { status: statusFilter } : {}),
        };
        const { data, meta } = await reservationApi.listReservations(params, signal);
        setReservations(data?.reservations || []);
        setPagination(meta?.pagination || null);
      } catch (err) {
        if (!err.isCanceled) setError(err.message || 'Failed to load reservations');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [page, statusFilter]
  );

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => loadReservations(controller.signal));
    return () => controller.abort();
  }, [loadReservations, lastEventAt]);

  const handleCancel = async (e) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setProcessing(true);
    try {
      await reservationApi.cancelReservation(cancelTarget._id, cancelReason);
      toast.success('Reservation cancelled and stock released');
      setCancelTarget(null);
      await loadReservations();
    } catch (err) {
      toast.error(err.message || 'Failed to cancel reservation');
    } finally {
      setProcessing(false);
    }
  };

  const handleFulfill = async () => {
    if (!fulfillTarget) return;
    setProcessing(true);
    try {
      await reservationApi.fulfillReservation(fulfillTarget._id);
      toast.success('Reservation fulfilled and inventory deducted');
      setFulfillTarget(null);
      await loadReservations();
    } catch (err) {
      toast.error(err.message || 'Failed to fulfill reservation');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge tone="amber">ATOMIC INVENTORY HOLDS</Badge>
          <h1 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
            Stock Reservations &amp; Release Control
          </h1>
          <p className="mt-1 text-sm text-(--ug-text-muted)">
            Track active concurrency-safe stock holds, live expiry countdowns, cancellations, and
            fulfillment confirmations.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => loadReservations()}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      </div>

      <Card className="max-w-xs">
        <Select
          label="Filter by Status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All Statuses</option>
          {Object.values(RESERVATION_STATUS).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </Select>
      </Card>

      {loading ? (
        <CardListSkeleton count={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => loadReservations()} />
      ) : reservations.length === 0 ? (
        <EmptyState
          icon={Lock}
          title="No reservations found"
          description="Reserve spare parts from Search or by accepting an Emergency SOS quotation."
        />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {reservations.map((rsv) => (
              <Card key={rsv._id} className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs font-bold text-(--ug-accent)">
                      {rsv.reservationCode}
                    </div>
                    <h2 className="mt-1 font-display text-base font-bold">
                      {rsv.inventoryId?.partName || 'Reserved Spare Part'}
                    </h2>
                    <div className="font-mono text-xs text-(--ug-text-muted)">
                      {rsv.inventoryId?.partNumber || ''} • {rsv.inventoryId?.manufacturer || ''}
                    </div>
                  </div>
                  <Badge tone={statusTone(rsv.status)}>{rsv.status}</Badge>
                </div>

                <div className="grid grid-cols-3 gap-2 border-y border-(--ug-border) py-2.5 text-xs">
                  <div>
                    <div className="text-[10px] uppercase text-(--ug-text-muted)">Quantity</div>
                    <div className="font-mono font-bold">{rsv.quantity} units</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-(--ug-text-muted)">Total</div>
                    <div className="font-mono font-bold">{formatINR(rsv.totalAmount)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-(--ug-text-muted)">
                      {rsv.status === RESERVATION_STATUS.ACTIVE ? 'Hold Countdown' : 'Updated'}
                    </div>
                    <div className="flex items-center gap-1 font-mono font-semibold text-(--ug-accent)">
                      <Clock className="h-3 w-3" />
                      {rsv.status === RESERVATION_STATUS.ACTIVE
                        ? formatCountdown(rsv.expiresAt, nowMs)
                        : formatDateTime(rsv.fulfilledAt || rsv.cancelledAt || rsv.updatedAt)}
                    </div>
                  </div>
                </div>

                {rsv.status === RESERVATION_STATUS.ACTIVE && (
                  <div className="flex flex-wrap justify-end gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setCancelTarget(rsv)}
                    >
                      <XCircle className="h-3.5 w-3.5 text-(--ug-emergency)" />
                      Cancel &amp; Release
                    </Button>
                    <Button size="sm" variant="success" onClick={() => setFulfillTarget(rsv)}>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Fulfill
                    </Button>
                  </div>
                )}
              </Card>
            ))}
          </div>
          <Pagination pagination={pagination} onPageChange={setPage} />
        </>
      )}

      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel Reservation & Release Stock"
      >
        <form onSubmit={handleCancel} className="space-y-4">
          <p className="text-xs text-(--ug-text-muted)">
            Cancelling <strong className="font-mono">{cancelTarget?.reservationCode}</strong> will
            atomically release {cancelTarget?.quantity} reserved unit(s) back into available stock.
          </p>
          <Input
            label="Cancellation Reason"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCancelTarget(null)}>
              Keep Hold
            </Button>
            <Button type="submit" variant="emergency" loading={processing}>
              Confirm Release
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(fulfillTarget)}
        onClose={() => setFulfillTarget(null)}
        title="Confirm Reservation Fulfillment"
      >
        <div className="space-y-4 text-sm">
          <p className="text-(--ug-text-muted)">
            Mark <strong className="font-mono">{fulfillTarget?.reservationCode}</strong> as
            fulfilled? This permanently deducts {fulfillTarget?.quantity} unit(s) from on-hand
            inventory.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setFulfillTarget(null)}>
              Cancel
            </Button>
            <Button variant="success" loading={processing} onClick={handleFulfill}>
              Confirm Fulfillment
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
