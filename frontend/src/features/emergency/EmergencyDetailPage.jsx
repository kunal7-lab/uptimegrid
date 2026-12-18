import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Lock,
  RefreshCw,
  Send,
  Truck,
} from 'lucide-react';
import { ImageUploadGallery } from '../../components/common/ImageUploadGallery';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Input, Select } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Skeleton } from '../../components/ui/Skeleton';
import { EMERGENCY_STATUS, EMERGENCY_STATUS_ORDER, ROLES } from '../../constants';
import { emergencyApi, inventoryApi } from '../../services/api';
import { getSocket } from '../../services/socketClient';
import { formatDateTime, formatINR } from '../../utils/formatters';

export function EmergencyDetailPage() {
  const { id } = useParams();
  const { user } = useSelector((state) => state.auth);
  const { lastEventAt } = useSelector((state) => state.notifications);

  const [reqData, setReqData] = useState(null);
  const [responses, setResponses] = useState([]);
  const [myInventory, setMyInventory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Supplier quote form
  const [quoteForm, setQuoteForm] = useState({
    inventoryId: '',
    quotedUnitPrice: '',
    availableQuantity: 1,
    estimatedDispatchHours: 2,
    confirmedInStock: true,
    notes: '',
  });
  const [submittingQuote, setSubmittingQuote] = useState(false);

  // Modals
  const [acceptTarget, setAcceptTarget] = useState(null);
  const [accepting, setAccepting] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelReason, setCancelReason] = useState('Requirement resolved internally');
  const [cancelling, setCancelling] = useState(false);
  const [showDispatchModal, setShowDispatchModal] = useState(false);
  const [dispatchForm, setDispatchForm] = useState({
    carrier: 'Express Plant Courier',
    trackingReference: '',
    notes: '',
  });
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const loadDetail = useCallback(
    async (signal) => {
      await Promise.resolve();
      if (signal?.aborted) return;
      setLoading(true);
      setError(null);
      try {
        const { data } = await emergencyApi.getRequest(id, signal);
        setReqData(data?.request || null);
        setResponses(data?.responses || []);
      } catch (err) {
        if (!err.isCanceled) setError(err.message || 'Failed to load emergency request');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => loadDetail(controller.signal));
    return () => controller.abort();
  }, [loadDetail, lastEventAt]);

  useEffect(() => {
    const socket = getSocket();
    if (socket?.connected && id) {
      socket.emit('join:request', { requestId: id });
    }
  }, [id]);

  // Load supplier inventory for linking quotation if user is supplier/warehouse
  useEffect(() => {
    const userOrgId = user?.organizationId?._id || user?.organizationId?.id || user?.organizationId;
    if (!userOrgId) return undefined;
    if (![ROLES.SUPPLIER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR].includes(user.role)) {
      return undefined;
    }
    const controller = new AbortController();
    inventoryApi
      .listInventory({ organizationId: userOrgId, limit: 50 }, controller.signal)
      .then(({ data }) => setMyInventory(data?.inventory || []))
      .catch(() => {});
    return () => controller.abort();
  }, [user?.organizationId, user?.role]);

  const userOrgId = user?.organizationId?._id || user?.organizationId?.id || user?.organizationId;
  const normalizedUserOrgId = userOrgId ? String(userOrgId) : null;
  const requesterOrgId = reqData?.requesterOrgId?._id || reqData?.requesterOrgId;
  const isRequester = Boolean(
    normalizedUserOrgId && requesterOrgId && String(requesterOrgId) === normalizedUserOrgId
  );
  const isAcceptedSupplier = Boolean(
    normalizedUserOrgId &&
      reqData?.acceptedSupplierOrgId &&
      String(reqData.acceptedSupplierOrgId) === normalizedUserOrgId
  );
  const isAdmin = user?.role === ROLES.ADMINISTRATOR;

  const canSubmitQuote =
    !isRequester &&
    [ROLES.SUPPLIER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR].includes(user?.role) &&
    [EMERGENCY_STATUS.OPEN, EMERGENCY_STATUS.QUOTED].includes(reqData?.status) &&
    !responses.some((r) => String(r.supplierOrgId) === normalizedUserOrgId);

  const canAcceptQuote =
    (isRequester || isAdmin) &&
    [EMERGENCY_STATUS.OPEN, EMERGENCY_STATUS.QUOTED].includes(reqData?.status);

  const canCancel =
    (isRequester || isAdmin) &&
    [EMERGENCY_STATUS.OPEN, EMERGENCY_STATUS.QUOTED, EMERGENCY_STATUS.RESERVED].includes(
      reqData?.status
    );

  const canMarkDispatched =
    (isAcceptedSupplier || isAdmin) && reqData?.status === EMERGENCY_STATUS.RESERVED;

  const canConfirmDelivered =
    (isRequester || isAdmin) && reqData?.status === EMERGENCY_STATUS.DISPATCHED;

  const canClose = (isRequester || isAdmin) && reqData?.status === EMERGENCY_STATUS.DELIVERED;

  const estimatedImpact = useMemo(() => {
    if (!reqData) return null;
    const savedHours = Math.max(
      0,
      (reqData.baselineProcurementHours || 0) - (reqData.proposedProcurementHours || 0)
    );
    return {
      savedHours: Number(savedHours.toFixed(2)),
      lossAvoided: Number((savedHours * (reqData.downtimeCostPerHour || 0)).toFixed(2)),
    };
  }, [reqData]);

  const handleSubmitQuote = async (e) => {
    e.preventDefault();
    setSubmittingQuote(true);
    try {
      await emergencyApi.respondToRequest(id, {
        ...(quoteForm.inventoryId ? { inventoryId: quoteForm.inventoryId } : {}),
        quotedUnitPrice: Number(quoteForm.quotedUnitPrice),
        availableQuantity: Number(quoteForm.availableQuantity),
        estimatedDispatchHours: Number(quoteForm.estimatedDispatchHours),
        confirmedInStock: Boolean(quoteForm.confirmedInStock),
        notes: quoteForm.notes || undefined,
      });
      toast.success('Quotation submitted to requesting plant');
      await loadDetail();
    } catch (err) {
      toast.error(err.message || 'Failed to submit quotation');
    } finally {
      setSubmittingQuote(false);
    }
  };

  const handleConfirmAccept = async () => {
    if (!acceptTarget) return;
    setAccepting(true);
    try {
      await emergencyApi.acceptResponse(id, { responseId: acceptTarget._id });
      toast.success('Quotation accepted and stock reserved atomically');
      setAcceptTarget(null);
      await loadDetail();
    } catch (err) {
      toast.error(err.message || 'Failed to accept quotation');
    } finally {
      setAccepting(false);
    }
  };

  const handleCancelRequest = async (e) => {
    e.preventDefault();
    setCancelling(true);
    try {
      await emergencyApi.cancelRequest(id, cancelReason);
      toast.success('Emergency request cancelled and any reserved stock released');
      setShowCancelModal(false);
      await loadDetail();
    } catch (err) {
      toast.error(err.message || 'Failed to cancel request');
    } finally {
      setCancelling(false);
    }
  };

  const handleTransitionStatus = async (nextStatus, extra = {}) => {
    setUpdatingStatus(true);
    try {
      await emergencyApi.updateStatus(id, { status: nextStatus, ...extra });
      toast.success(`Request transitioned to ${nextStatus}`);
      setShowDispatchModal(false);
      await loadDetail();
    } catch (err) {
      toast.error(err.message || 'Status update failed');
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/app/emergency"
          className="inline-flex items-center gap-1.5 font-mono text-xs text-(--ug-text-muted) hover:text-(--ug-text)"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to SOS Board
        </Link>
        <Button size="sm" variant="outline" onClick={() => loadDetail()}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh State
        </Button>
      </div>

      {loading ? (
        <Skeleton className="h-72 w-full" />
      ) : error ? (
        <ErrorState message={error} onRetry={() => loadDetail()} />
      ) : !reqData ? (
        <EmptyState title="Emergency request not found" />
      ) : (
        <>
          {/* Header & Workflow Stepper */}
          <Card className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-(--ug-accent)">
                    {reqData.requestCode}
                  </span>
                  <Badge tone={reqData.urgency === 'CRITICAL' ? 'emergency' : 'warning'}>
                    {reqData.urgency}
                  </Badge>
                  <Badge tone="info">{reqData.status}</Badge>
                </div>
                <h1 className="mt-2 font-display text-2xl font-bold">{reqData.title}</h1>
                <p className="mt-1 text-sm text-(--ug-text-muted)">
                  {reqData.partName} {reqData.partNumber ? `(${reqData.partNumber})` : ''} • Required:{' '}
                  <strong className="font-mono text-(--ug-text)">
                    {reqData.requiredQuantity} unit(s)
                  </strong>{' '}
                  • Deadline: {formatDateTime(reqData.deliveryDeadline)}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {canMarkDispatched && (
                  <Button onClick={() => setShowDispatchModal(true)}>
                    <Truck className="h-4 w-4" />
                    Mark Dispatched
                  </Button>
                )}
                {canConfirmDelivered && (
                  <Button
                    variant="success"
                    loading={updatingStatus}
                    onClick={() =>
                      handleTransitionStatus(EMERGENCY_STATUS.DELIVERED, {
                        reason: 'Delivery verified by plant engineer',
                      })
                    }
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Confirm Delivered
                  </Button>
                )}
                {canClose && (
                  <Button
                    variant="outline"
                    loading={updatingStatus}
                    onClick={() =>
                      handleTransitionStatus(EMERGENCY_STATUS.CLOSED, {
                        reason: 'Incident closed after repair verification',
                      })
                    }
                  >
                    Close Request
                  </Button>
                )}
                {canCancel && (
                  <Button variant="emergency" onClick={() => setShowCancelModal(true)}>
                    Cancel Request
                  </Button>
                )}
              </div>
            </div>

            {/* State Machine Progress Bar */}
            <div className="grid grid-cols-3 gap-2 border-t border-(--ug-border) pt-4 sm:grid-cols-6">
              {EMERGENCY_STATUS_ORDER.map((stepStatus) => {
                const currentIdx = EMERGENCY_STATUS_ORDER.indexOf(reqData.status);
                const stepIdx = EMERGENCY_STATUS_ORDER.indexOf(stepStatus);
                const isDone = currentIdx >= stepIdx && currentIdx !== -1;
                const isCurrent = reqData.status === stepStatus;
                return (
                  <div
                    key={stepStatus}
                    className={`border px-2.5 py-2 font-mono text-[11px] ${
                      isCurrent
                        ? 'border-(--ug-accent) bg-(--ug-accent-soft) font-bold text-(--ug-accent)'
                        : isDone
                          ? 'border-(--ug-success)/40 bg-(--ug-success-soft) text-(--ug-success)'
                          : 'border-(--ug-border) bg-(--ug-surface-elevated) text-(--ug-text-muted)'
                    }`}
                  >
                    {stepStatus}
                  </div>
                );
              })}
            </div>

            {estimatedImpact && reqData.downtimeCostPerHour > 0 && (
              <div className="grid gap-3 border-t border-(--ug-border) pt-4 sm:grid-cols-3 text-xs">
                <div>
                  <span className="text-(--ug-text-muted)">Downtime Rate:</span>{' '}
                  <strong className="font-mono">{formatINR(reqData.downtimeCostPerHour)}/hr</strong>
                </div>
                <div>
                  <span className="text-(--ug-text-muted)">Est. Time Saved:</span>{' '}
                  <strong className="font-mono text-(--ug-success)">
                    {estimatedImpact.savedHours} hrs
                  </strong>
                </div>
                <div>
                  <span className="text-(--ug-text-muted)">Est. Loss Avoided (Heuristic):</span>{' '}
                  <strong className="font-mono text-(--ug-accent)">
                    {formatINR(estimatedImpact.lossAvoided)}
                  </strong>
                </div>
              </div>
            )}

            {((reqData.images || []).length > 0 || isRequester || isAdmin) && (
              <div className="border-t border-(--ug-border) pt-4">
                <ImageUploadGallery
                  images={reqData.images || []}
                  onChange={(nextImages) =>
                    setReqData((prev) => (prev ? { ...prev, images: nextImages } : prev))
                  }
                  category="DAMAGED_MACHINERY"
                  targetType="emergency"
                  targetId={reqData._id}
                  maxImages={4}
                  readOnly={
                    !(isRequester || isAdmin) ||
                    [
                      EMERGENCY_STATUS.CLOSED,
                      EMERGENCY_STATUS.CANCELLED,
                      EMERGENCY_STATUS.EXPIRED,
                    ].includes(reqData.status)
                  }
                  label="Damaged Machinery & SOS Reference Photos"
                />
              </div>
            )}
          </Card>

          {/* Active Reservation & Dispatch Info */}
          {(reqData.activeReservationId || reqData.dispatchDetails?.dispatchedAt) && (
            <div className="grid gap-4 md:grid-cols-2">
              {reqData.activeReservationId && (
                <Card>
                  <CardHeader
                    title="Linked Atomic Reservation"
                    action={<Lock className="h-4 w-4 text-(--ug-accent)" />}
                  />
                  <div className="mt-3 space-y-1 text-xs">
                    <div>
                      Code:{' '}
                      <span className="font-mono font-bold text-(--ug-accent)">
                        {reqData.activeReservationId.reservationCode || reqData.activeReservationId}
                      </span>
                    </div>
                    {reqData.activeReservationId.status && (
                      <div>
                        Status: <Badge tone="info">{reqData.activeReservationId.status}</Badge>
                      </div>
                    )}
                    {reqData.activeReservationId.expiresAt && (
                      <div className="text-(--ug-text-muted)">
                        Hold expires: {formatDateTime(reqData.activeReservationId.expiresAt)}
                      </div>
                    )}
                  </div>
                </Card>
              )}

              {reqData.dispatchDetails?.dispatchedAt && (
                <Card>
                  <CardHeader
                    title="Dispatch Telemetry"
                    action={<Truck className="h-4 w-4 text-(--ug-accent)" />}
                  />
                  <div className="mt-3 space-y-1 text-xs">
                    <div>Carrier: {reqData.dispatchDetails.carrier || '—'}</div>
                    <div className="font-mono">
                      Tracking: {reqData.dispatchDetails.trackingReference || '—'}
                    </div>
                    <div className="text-(--ug-text-muted)">
                      Dispatched: {formatDateTime(reqData.dispatchDetails.dispatchedAt)}
                    </div>
                    {reqData.dispatchDetails.deliveredAt && (
                      <div className="text-(--ug-success)">
                        Delivered: {formatDateTime(reqData.dispatchDetails.deliveredAt)}
                      </div>
                    )}
                  </div>
                </Card>
              )}
            </div>
          )}

          {/* Supplier Quotations Section */}
          <Card>
            <CardHeader
              title="Supplier Quotations & Stock Confirmations"
              subtitle={`${responses.length} quotation(s) visible to your organization`}
            />

            <div className="mt-4 space-y-3">
              {responses.length === 0 ? (
                <EmptyState
                  icon={Clock}
                  title="Awaiting supplier quotations"
                  description="Matched suppliers have been notified. Quotations appear here in real time."
                />
              ) : (
                responses.map((resp) => (
                  <div
                    key={resp._id}
                    className="flex flex-wrap items-center justify-between gap-4 border border-(--ug-border) bg-(--ug-surface-elevated) p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display font-bold">
                          {resp.supplierId?.displayName || 'Participating Supplier'}
                        </span>
                        <Badge
                          tone={
                            resp.status === 'ACCEPTED'
                              ? 'success'
                              : resp.status === 'REJECTED'
                                ? 'emergency'
                                : 'amber'
                          }
                        >
                          {resp.status}
                        </Badge>
                        {resp.confirmedInStock && <Badge tone="success">STOCK CONFIRMED</Badge>}
                      </div>
                      <div className="font-mono text-xs text-(--ug-text-muted)">
                        Available: {resp.availableQuantity} units • Dispatch: ~
                        {resp.estimatedDispatchHours}h
                      </div>
                      {resp.notes && (
                        <p className="text-xs text-(--ug-text-muted)">{resp.notes}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right font-mono">
                        <div className="text-base font-bold text-(--ug-accent)">
                          {formatINR(resp.quotedUnitPrice)} / unit
                        </div>
                        <div className="text-[11px] text-(--ug-text-muted)">
                          Total: {formatINR(resp.quotedUnitPrice * reqData.requiredQuantity)}
                        </div>
                      </div>
                      {canAcceptQuote && resp.status === 'SUBMITTED' && (
                        <Button size="sm" onClick={() => setAcceptTarget(resp)}>
                          Accept &amp; Reserve
                        </Button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </Card>

          {/* Supplier Submit Quotation Form */}
          {canSubmitQuote && (
            <Card className="border-(--ug-accent)/50">
              <CardHeader
                title="Submit Emergency Quotation"
                subtitle="Link an inventory item to enable automatic atomic stock reservation on acceptance."
              />
              <form onSubmit={handleSubmitQuote} className="mt-4 space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Select
                    label="Link Inventory Listing (Optional)"
                    value={quoteForm.inventoryId}
                    onChange={(e) => {
                      const invId = e.target.value;
                      const chosen = myInventory.find((i) => i._id === invId);
                      setQuoteForm((prev) => ({
                        ...prev,
                        inventoryId: invId,
                        ...(chosen
                          ? {
                              quotedUnitPrice: chosen.unitPrice,
                              availableQuantity: chosen.availableQuantity || chosen.quantity,
                              estimatedDispatchHours: chosen.estimatedDispatchHours,
                            }
                          : {}),
                      }));
                    }}
                  >
                    <option value="">Manual quote (no linked inventory ID)</option>
                    {myInventory.map((inv) => (
                      <option key={inv._id} value={inv._id}>
                        {inv.partNumber} — {inv.availableQuantity} avail ({formatINR(inv.unitPrice)})
                      </option>
                    ))}
                  </Select>
                  <Input
                    label="Quoted Unit Price (INR)"
                    type="number"
                    min="0"
                    required
                    mono
                    value={quoteForm.quotedUnitPrice}
                    onChange={(e) =>
                      setQuoteForm({ ...quoteForm, quotedUnitPrice: e.target.value })
                    }
                  />
                  <Input
                    label="Confirmed Available Quantity"
                    type="number"
                    min="1"
                    required
                    mono
                    value={quoteForm.availableQuantity}
                    onChange={(e) =>
                      setQuoteForm({ ...quoteForm, availableQuantity: e.target.value })
                    }
                  />
                  <Input
                    label="Estimated Dispatch Time (Hours)"
                    type="number"
                    min="0.25"
                    step="0.25"
                    required
                    mono
                    value={quoteForm.estimatedDispatchHours}
                    onChange={(e) =>
                      setQuoteForm({ ...quoteForm, estimatedDispatchHours: e.target.value })
                    }
                  />
                </div>
                <Input
                  label="Dispatch / Technical Notes"
                  value={quoteForm.notes}
                  onChange={(e) => setQuoteForm({ ...quoteForm, notes: e.target.value })}
                  placeholder="Ready for immediate dispatch from Hingna MIDC counter"
                />
                <Button type="submit" loading={submittingQuote}>
                  <Send className="h-4 w-4" />
                  Submit Quotation
                </Button>
              </form>
            </Card>
          )}

          {/* Status History Timeline */}
          <Card>
            <CardHeader title="Operational Audit Timeline" />
            <div className="mt-4 space-y-2 text-xs">
              {(reqData.statusHistory || []).map((entry, idx) => (
                <div
                  key={`${entry.to}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 border-l-2 border-(--ug-accent) bg-(--ug-surface-elevated) px-3 py-2"
                >
                  <div>
                    <span className="font-mono font-bold">
                      {entry.from ? `${entry.from} → ${entry.to}` : entry.to}
                    </span>
                    {entry.reason && (
                      <span className="ml-2 text-(--ug-text-muted)">— {entry.reason}</span>
                    )}
                  </div>
                  <span className="font-mono text-[11px] text-(--ug-text-muted)">
                    {formatDateTime(entry.timestamp)}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}

      {/* Accept Quotation Confirmation Modal */}
      <Modal
        open={Boolean(acceptTarget)}
        onClose={() => setAcceptTarget(null)}
        title="Confirm Quotation Acceptance"
        subtitle="Accepting locks inventory atomically and rejects competing quotes."
      >
        {acceptTarget && (
          <div className="space-y-4 text-sm">
            <p className="text-(--ug-text-muted)">
              Accept quotation from{' '}
              <strong className="text-(--ug-text)">
                {acceptTarget.supplierId?.displayName || 'Supplier'}
              </strong>{' '}
              at <strong className="font-mono">{formatINR(acceptTarget.quotedUnitPrice)}</strong>{' '}
              per unit?
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setAcceptTarget(null)}>
                Cancel
              </Button>
              <Button loading={accepting} onClick={handleConfirmAccept}>
                Confirm Acceptance &amp; Reserve
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Cancel Request Confirmation Modal */}
      <Modal
        open={showCancelModal}
        onClose={() => setShowCancelModal(false)}
        title="Cancel Emergency Request"
        subtitle="Any active inventory reservation will be cancelled and stock released."
      >
        <form onSubmit={handleCancelRequest} className="space-y-4">
          <Input
            label="Cancellation Reason"
            required
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowCancelModal(false)}>
              Keep Active
            </Button>
            <Button type="submit" variant="emergency" loading={cancelling}>
              <AlertTriangle className="h-4 w-4" />
              Confirm Cancellation
            </Button>
          </div>
        </form>
      </Modal>

      {/* Dispatch Modal */}
      <Modal
        open={showDispatchModal}
        onClose={() => setShowDispatchModal(false)}
        title="Confirm Spare-Part Dispatch"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleTransitionStatus(EMERGENCY_STATUS.DISPATCHED, {
              dispatchDetails: dispatchForm,
              reason: 'Dispatched by supplier',
            });
          }}
          className="space-y-4"
        >
          <Input
            label="Carrier / Courier"
            value={dispatchForm.carrier}
            onChange={(e) => setDispatchForm({ ...dispatchForm, carrier: e.target.value })}
          />
          <Input
            label="Tracking / Vehicle Reference"
            mono
            value={dispatchForm.trackingReference}
            onChange={(e) =>
              setDispatchForm({ ...dispatchForm, trackingReference: e.target.value })
            }
            placeholder="MH-31-EM-4092"
          />
          <Input
            label="Dispatch Notes"
            value={dispatchForm.notes}
            onChange={(e) => setDispatchForm({ ...dispatchForm, notes: e.target.value })}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowDispatchModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={updatingStatus}>
              Mark Dispatched
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
