import { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import { Plus, Share2 } from 'lucide-react';
import { PartThumbnail } from '../../components/common/PartThumbnail';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Input, Select } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Pagination } from '../../components/ui/Pagination';
import { CardListSkeleton } from '../../components/ui/Skeleton';
import { INDUSTRIAL_CATEGORIES, PART_CONDITIONS } from '../../constants';
import { resourceApi } from '../../services/api';
import { formatINR } from '../../utils/formatters';
import { StockConfidenceBadge } from '../search/StockConfidenceBadge';

export function ResourceSharingPage() {
  const { user } = useSelector((state) => state.auth);
  const [resources, setResources] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [showListModal, setShowListModal] = useState(false);
  const [newResource, setNewResource] = useState({
    partName: '',
    partNumber: '',
    manufacturer: '',
    category: 'BEARINGS',
    quantity: 1,
    unitPrice: 0,
    condition: PART_CONDITIONS.SURPLUS_UNUSED,
    terms: 'Return replacement spare within 14 days or settle at cost',
    returnRequired: true,
    maxBorrowDays: 14,
    approvalRequired: true,
  });
  const [creating, setCreating] = useState(false);

  const [requestTarget, setRequestTarget] = useState(null);
  const [requestForm, setRequestForm] = useState({
    quantity: 1,
    purpose: '',
    expectedReturnDate: '',
  });
  const [requesting, setRequesting] = useState(false);

  // Recent transfers initiated in this session + manual Transfer ID decision tool
  const [sessionTransfers, setSessionTransfers] = useState([]);
  const [decisionTransferId, setDecisionTransferId] = useState('');
  const [decisionAction, setDecisionAction] = useState('APPROVE');
  const [decisionNotes, setDecisionNotes] = useState('');
  const [deciding, setDeciding] = useState(false);

  const loadResources = useCallback(
    async (signal) => {
      await Promise.resolve();
      if (signal?.aborted) return;
      setLoading(true);
      setError(null);
      try {
        const { data, meta } = await resourceApi.listResources({ page, limit: 12 }, signal);
        setResources(data?.resources || []);
        setPagination(meta?.pagination || null);
      } catch (err) {
        if (!err.isCanceled) setError(err.message || 'Failed to load shared industrial resources');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [page]
  );

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => loadResources(controller.signal));
    return () => controller.abort();
  }, [loadResources]);

  const handleCreateResource = async (e) => {
    e.preventDefault();
    setCreating(true);
    try {
      await resourceApi.createResource({
        partName: newResource.partName,
        partNumber: newResource.partNumber,
        manufacturer: newResource.manufacturer,
        category: newResource.category,
        quantity: Number(newResource.quantity),
        unitPrice: Number(newResource.unitPrice),
        condition: newResource.condition,
        isSharedResource: true,
        sharingConditions: {
          terms: newResource.terms,
          returnRequired: Boolean(newResource.returnRequired),
          maxBorrowDays: Number(newResource.maxBorrowDays),
          approvalRequired: Boolean(newResource.approvalRequired),
        },
      });
      toast.success('Surplus spare part listed for inter-factory sharing');
      setShowListModal(false);
      await loadResources();
    } catch (err) {
      toast.error(err.message || 'Failed to list shared resource');
    } finally {
      setCreating(false);
    }
  };

  const handleRequestTransfer = async (e) => {
    e.preventDefault();
    if (!requestTarget) return;
    setRequesting(true);
    try {
      const { data } = await resourceApi.requestTransfer(requestTarget._id, {
        quantity: Number(requestForm.quantity),
        purpose: requestForm.purpose,
        ...(requestForm.expectedReturnDate
          ? { expectedReturnDate: new Date(requestForm.expectedReturnDate).toISOString() }
          : {}),
      });
      if (data?.transfer) {
        setSessionTransfers((prev) => [data.transfer, ...prev]);
      }
      toast.success(`Transfer requested (${data?.transfer?.transferCode})`);
      setRequestTarget(null);
      await loadResources();
    } catch (err) {
      toast.error(err.message || 'Transfer request failed');
    } finally {
      setRequesting(false);
    }
  };

  const handleDecideTransfer = async (e) => {
    e.preventDefault();
    if (!decisionTransferId.trim()) return;
    setDeciding(true);
    try {
      const { data } = await resourceApi.decideTransfer(decisionTransferId.trim(), {
        action: decisionAction,
        decisionNotes: decisionNotes || undefined,
      });
      toast.success(`Transfer ${data?.transfer?.transferCode || ''} ${data?.transfer?.status}`);
      setDecisionTransferId('');
      setDecisionNotes('');
      await loadResources();
    } catch (err) {
      toast.error(err.message || 'Transfer decision failed');
    } finally {
      setDeciding(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge tone="info">INTER-FACTORY SURPLUS SHARING</Badge>
          <h1 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
            Industrial Resource Sharing Network
          </h1>
          <p className="mt-1 text-sm text-(--ug-text-muted)">
            Share idle plant maintenance spares with peer factories under explicit return or
            cost-settlement terms. Separated from commercial supplier stock.
          </p>
        </div>

        <Button onClick={() => setShowListModal(true)}>
          <Plus className="h-4 w-4" />
          List Surplus Spare
        </Button>
      </div>

      {loading ? (
        <CardListSkeleton count={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => loadResources()} />
      ) : resources.length === 0 ? (
        <EmptyState
          icon={Share2}
          title="No shared surplus resources available"
          description="List surplus spares from your plant maintenance crib to support nearby factories."
          actionLabel="List Surplus Spare"
          onAction={() => setShowListModal(true)}
        />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {resources.map((resItem) => {
              const userOrgId =
                user?.organizationId?._id || user?.organizationId?.id || user?.organizationId;
              const isOwn =
                userOrgId &&
                String(resItem.organizationId) === String(userOrgId);
              return (
                <Card key={resItem._id} className="flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-3">
                        <PartThumbnail
                          images={resItem.images}
                          alt={resItem.partName}
                          className="h-11 w-11"
                        />
                        <div>
                          <span className="font-mono text-xs font-bold text-(--ug-accent)">
                            {resItem.partNumber}
                          </span>
                          <h2 className="mt-1 font-display text-base font-bold">
                            {resItem.partName}
                          </h2>
                          <div className="text-xs text-(--ug-text-muted)">
                            {resItem.manufacturer} • {resItem.warehouseName}
                          </div>
                        </div>
                      </div>
                      <Badge tone="info">SHARED</Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-2 border-y border-(--ug-border) py-2 text-xs">
                      <div>
                        <span className="text-(--ug-text-muted)">Available:</span>{' '}
                        <strong className="font-mono text-(--ug-success)">
                          {resItem.availableQuantity}
                        </strong>
                      </div>
                      <div>
                        <span className="text-(--ug-text-muted)">Ref Value:</span>{' '}
                        <strong className="font-mono">{formatINR(resItem.unitPrice)}</strong>
                      </div>
                    </div>

                    <div className="border border-(--ug-border) bg-(--ug-bg) p-2.5 text-xs space-y-1">
                      <div className="font-mono text-[10px] uppercase text-(--ug-text-muted)">
                        Sharing Conditions
                      </div>
                      <p>{resItem.sharingConditions?.terms || 'Standard peer-factory loan terms'}</p>
                      <div className="font-mono text-[10px] text-(--ug-text-muted)">
                        {resItem.sharingConditions?.returnRequired ? 'Return Required' : 'Purchase/Settle'}{' '}
                        • {resItem.sharingConditions?.approvalRequired !== false ? 'Owner Approval' : 'Instant Reserve'}
                      </div>
                    </div>

                    <StockConfidenceBadge stockConfidence={resItem.stockConfidence} />
                  </div>

                  <Button
                    size="sm"
                    disabled={isOwn || !resItem.availableQuantity}
                    onClick={() => {
                      setRequestTarget(resItem);
                      setRequestForm({
                        quantity: 1,
                        purpose: '',
                        expectedReturnDate: '',
                      });
                    }}
                  >
                    {isOwn ? 'Listed by Your Organization' : 'Request Transfer'}
                  </Button>
                </Card>
              );
            })}
          </div>
          <Pagination pagination={pagination} onPageChange={setPage} />
        </>
      )}

      {/* Owner Transfer Decision Panel */}
      <Card>
        <CardHeader
          title="Approve or Reject Resource Transfer"
          subtitle="Owner organizations can process pending transfer IDs via PATCH /api/resources/transfers/:transferId/decide (backend does not expose a global GET /resources/transfers history endpoint)."
        />
        <form onSubmit={handleDecideTransfer} className="mt-4 grid gap-3 sm:grid-cols-4">
          <Input
            label="Transfer ID"
            mono
            value={decisionTransferId}
            onChange={(e) => setDecisionTransferId(e.target.value)}
            placeholder="Enter Transfer UUID"
          />
          <Select
            label="Decision"
            value={decisionAction}
            onChange={(e) => setDecisionAction(e.target.value)}
          >
            <option value="APPROVE">APPROVE &amp; RESERVE</option>
            <option value="REJECT">REJECT</option>
          </Select>
          <Input
            label="Decision Notes"
            value={decisionNotes}
            onChange={(e) => setDecisionNotes(e.target.value)}
            placeholder="Gate pass ready"
          />
          <div className="flex items-end">
            <Button type="submit" className="w-full" loading={deciding}>
              Submit Decision
            </Button>
          </div>
        </form>

        {sessionTransfers.length > 0 && (
          <div className="mt-4 space-y-2 border-t border-(--ug-border) pt-3 text-xs">
            <div className="font-mono text-[11px] uppercase text-(--ug-text-muted)">
              Transfers Created This Session
            </div>
            {sessionTransfers.map((tr) => (
              <div
                key={tr._id}
                className="flex flex-wrap items-center justify-between gap-2 border border-(--ug-border) bg-(--ug-bg) p-2.5 font-mono"
              >
                <span>
                  {tr.transferCode} • ID: {tr._id}
                </span>
                <Badge tone="amber">{tr.status}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* List Surplus Resource Modal */}
      <Modal
        open={showListModal}
        onClose={() => setShowListModal(false)}
        title="List Surplus Spare Part for Sharing"
      >
        <form onSubmit={handleCreateResource} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Part Name"
              required
              value={newResource.partName}
              onChange={(e) => setNewResource({ ...newResource, partName: e.target.value })}
            />
            <Input
              label="Part Number"
              required
              mono
              value={newResource.partNumber}
              onChange={(e) => setNewResource({ ...newResource, partNumber: e.target.value })}
            />
            <Input
              label="Manufacturer"
              required
              value={newResource.manufacturer}
              onChange={(e) => setNewResource({ ...newResource, manufacturer: e.target.value })}
            />
            <Select
              label="Category"
              value={newResource.category}
              onChange={(e) => setNewResource({ ...newResource, category: e.target.value })}
            >
              {INDUSTRIAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            <Input
              label="Available Quantity"
              type="number"
              min="1"
              required
              mono
              value={newResource.quantity}
              onChange={(e) => setNewResource({ ...newResource, quantity: e.target.value })}
            />
            <Input
              label="Reference Unit Value (INR)"
              type="number"
              min="0"
              required
              mono
              value={newResource.unitPrice}
              onChange={(e) => setNewResource({ ...newResource, unitPrice: e.target.value })}
            />
          </div>
          <Input
            label="Sharing Terms"
            value={newResource.terms}
            onChange={(e) => setNewResource({ ...newResource, terms: e.target.value })}
          />
          <div className="flex flex-wrap gap-4 text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={newResource.returnRequired}
                onChange={(e) =>
                  setNewResource({ ...newResource, returnRequired: e.target.checked })
                }
                className="accent-(--ug-accent)"
              />
              <span>Replacement return required</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={newResource.approvalRequired}
                onChange={(e) =>
                  setNewResource({ ...newResource, approvalRequired: e.target.checked })
                }
                className="accent-(--ug-accent)"
              />
              <span>Require owner approval before reservation</span>
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowListModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={creating}>
              Publish Shared Resource
            </Button>
          </div>
        </form>
      </Modal>

      {/* Request Transfer Modal */}
      <Modal
        open={Boolean(requestTarget)}
        onClose={() => setRequestTarget(null)}
        title="Request Surplus Resource Transfer"
        subtitle={requestTarget ? `${requestTarget.partNumber} • ${requestTarget.partName}` : ''}
      >
        <form onSubmit={handleRequestTransfer} className="space-y-4">
          <Input
            label="Requested Quantity"
            type="number"
            min="1"
            max={requestTarget?.availableQuantity || 1}
            required
            mono
            value={requestForm.quantity}
            onChange={(e) => setRequestForm({ ...requestForm, quantity: e.target.value })}
          />
          <Input
            label="Operational Purpose"
            required
            value={requestForm.purpose}
            onChange={(e) => setRequestForm({ ...requestForm, purpose: e.target.value })}
            placeholder="Urgent CNC spindle recovery at Line 2"
          />
          <Input
            label="Expected Return Date (Optional)"
            type="date"
            value={requestForm.expectedReturnDate}
            onChange={(e) =>
              setRequestForm({ ...requestForm, expectedReturnDate: e.target.value })
            }
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setRequestTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={requesting}>
              Submit Transfer Request
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
