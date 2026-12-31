import { useCallback, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import Papa from 'papaparse';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Edit3,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { ImageUploadGallery } from '../../components/common/ImageUploadGallery';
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
import { inventoryApi } from '../../services/api';
import { formatINR } from '../../utils/formatters';
import { StockConfidenceBadge } from '../search/StockConfidenceBadge';

const SAMPLE_CSV_CONTENT = [
  'part_name,part_number,manufacturer,category,machine_models,technical_specs,quantity,low_stock_threshold,unit_price,currency,condition,warehouse_name,city,state,industrial_zone,longitude,latitude,estimated_dispatch_hours',
  'Deep Groove Ball Bearing 6205-2Z,SKF-6205-2Z,SKF,BEARINGS,CNC Lathe L-300;Fanuc VMC-850,boreMm=25;odMm=52;widthMm=15;seal=2Z,18,4,485,INR,NEW,MIDC Hingna Central Depot,Nagpur,Maharashtra,MIDC Hingna,78.9942,21.1165,2',
  '3-Phase Induction Motor 5.5kW,1LE1001-1CB2,Siemens,MOTORS,Hydraulic Press HP-200,powerKw=5.5;voltageV=415;rpm=1450,3,1,24800,INR,NEW,MIHAN Logistics Park Bay 4,Nagpur,Maharashtra,MIHAN,79.0488,21.0537,4',
].join('\n');

export function InventoryPage() {
  const { user } = useSelector((state) => state.auth);
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [filters, setFilters] = useState({
    q: '',
    category: '',
    lowStockOnly: false,
    availableOnly: false,
    sortBy: 'updatedAt',
    sortOrder: 'desc',
    page: 1,
  });

  // Add modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState({
    partName: '',
    partNumber: '',
    manufacturer: '',
    category: 'BEARINGS',
    machineModels: '',
    quantity: 5,
    lowStockThreshold: 2,
    unitPrice: 500,
    condition: PART_CONDITIONS.NEW,
    estimatedDispatchHours: 2,
    warehouseName: '',
    images: [],
  });
  const [savingAdd, setSavingAdd] = useState(false);
  const [uploadingAdd, setUploadingAdd] = useState(false);

  // Edit modal
  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({
    quantity: 0,
    unitPrice: 0,
    lowStockThreshold: 2,
    estimatedDispatchHours: 2,
    isAvailable: true,
    images: [],
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [uploadingEdit, setUploadingEdit] = useState(false);

  // Delete confirm modal
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // CSV Import modal
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvFile, setCsvFile] = useState(null);
  const [csvPreviewRows, setCsvPreviewRows] = useState([]);
  const [csvMode, setCsvMode] = useState('upsert');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);

  const orgId = user?.organizationId?._id || user?.organizationId?.id || user?.organizationId;
  const userRole = user?.role;

  const loadInventory = useCallback(
    async (signal) => {
      await Promise.resolve();
      if (signal?.aborted) return;
      setLoading(true);
      setError(null);
      try {
        const params = {
          page: filters.page,
          limit: 15,
          sortBy: filters.sortBy,
          sortOrder: filters.sortOrder,
          ...(orgId && userRole !== 'ADMINISTRATOR' ? { organizationId: orgId } : {}),
          ...(filters.q.trim() ? { q: filters.q.trim() } : {}),
          ...(filters.category ? { category: filters.category } : {}),
          ...(filters.lowStockOnly ? { lowStockOnly: true } : {}),
          ...(filters.availableOnly ? { availableOnly: true } : {}),
        };
        const { data, meta } = await inventoryApi.listInventory(params, signal);
        setItems(data?.inventory || []);
        setPagination(meta?.pagination || null);
      } catch (err) {
        if (!err.isCanceled) setError(err.message || 'Failed to load inventory');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [filters, orgId, userRole]
  );

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => loadInventory(controller.signal));
    return () => controller.abort();
  }, [loadInventory]);

  const handleAddInventory = async (e) => {
    e.preventDefault();
    setSavingAdd(true);
    try {
      await inventoryApi.createInventory({
        partName: addForm.partName,
        partNumber: addForm.partNumber,
        manufacturer: addForm.manufacturer,
        category: addForm.category,
        machineModels: addForm.machineModels
          .split(',')
          .map((m) => m.trim())
          .filter(Boolean),
        quantity: Number(addForm.quantity),
        lowStockThreshold: Number(addForm.lowStockThreshold),
        unitPrice: Number(addForm.unitPrice),
        condition: addForm.condition,
        estimatedDispatchHours: Number(addForm.estimatedDispatchHours),
        ...(addForm.warehouseName.trim() ? { warehouseName: addForm.warehouseName.trim() } : {}),
        ...(addForm.images?.length > 0 ? { images: addForm.images } : {}),
      });
      toast.success('Inventory record created');
      setShowAddModal(false);
      setAddForm((prev) => ({ ...prev, partName: '', partNumber: '', manufacturer: '', images: [] }));
      await loadInventory();
    } catch (err) {
      toast.error(err.message || 'Failed to add inventory');
    } finally {
      setSavingAdd(false);
    }
  };

  const handleOpenEdit = (item) => {
    setEditTarget(item);
    setEditForm({
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      lowStockThreshold: item.lowStockThreshold ?? 2,
      estimatedDispatchHours: item.estimatedDispatchHours ?? 3,
      isAvailable: item.isAvailable !== false,
      images: item.images || [],
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    if (Number(editForm.quantity) < (editTarget.reservedQuantity || 0)) {
      toast.error(
        `Quantity cannot be below currently reserved quantity (${editTarget.reservedQuantity})`
      );
      return;
    }
    setSavingEdit(true);
    try {
      await inventoryApi.updateInventory(editTarget._id, {
        quantity: Number(editForm.quantity),
        unitPrice: Number(editForm.unitPrice),
        lowStockThreshold: Number(editForm.lowStockThreshold),
        estimatedDispatchHours: Number(editForm.estimatedDispatchHours),
        isAvailable: Boolean(editForm.isAvailable),
        images: editForm.images || [],
      });
      toast.success('Inventory updated');
      setEditTarget(null);
      await loadInventory();
    } catch (err) {
      toast.error(err.message || 'Update failed');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmStock = async (item) => {
    try {
      await inventoryApi.confirmStock(item._id, {
        confirmedQuantity: item.quantity,
      });
      toast.success(`Live stock confirmed for ${item.partNumber}`);
      await loadInventory();
    } catch (err) {
      toast.error(err.message || 'Stock confirmation failed');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await inventoryApi.deleteInventory(deleteTarget._id);
      toast.success('Inventory record deactivated');
      setDeleteTarget(null);
      await loadInventory();
    } catch (err) {
      toast.error(err.message || 'Failed to deactivate inventory');
    } finally {
      setDeleting(false);
    }
  };

  const handleCsvFileSelect = (e) => {
    const file = e.target.files?.[0];
    setImportResult(null);
    if (!file) {
      setCsvFile(null);
      setCsvPreviewRows([]);
      return;
    }
    if (!file.name.toLowerCase().endsWith('.csv')) {
      toast.error('Only .csv files are permitted');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('CSV file exceeds 2 MB limit');
      return;
    }
    setCsvFile(file);
    Papa.parse(file, {
      header: true,
      preview: 5,
      skipEmptyLines: true,
      complete: (res) => setCsvPreviewRows(res.data || []),
    });
  };

  const handleImportCsv = async (e) => {
    e.preventDefault();
    if (!csvFile) {
      toast.error('Select a CSV file first');
      return;
    }
    setImporting(true);
    try {
      const { data } = await inventoryApi.importCsv(csvFile, csvMode);
      setImportResult(data);
      toast.success(
        `Import complete: ${data.summary.insertedCount} inserted, ${data.summary.updatedCount} updated, ${data.summary.rejectedCount} rejected`
      );
      await loadInventory();
    } catch (err) {
      toast.error(err.message || 'CSV import failed');
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_CSV_CONTENT], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'uptimegrid_inventory_sample.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge tone="amber">WAREHOUSE &amp; SUPPLIER STOCK</Badge>
          <h1 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
            Inventory Management &amp; CSV Import
          </h1>
          <p className="mt-1 text-sm text-(--ug-text-muted)">
            Manage stock quantities, confirm live bin availability, track reserved units, and
            bulk-import industrial CSV feeds.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => loadInventory()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setImportResult(null);
              setShowCsvModal(true);
            }}
          >
            <Upload className="h-3.5 w-3.5" />
            CSV Import
          </Button>
          <Button size="sm" onClick={() => setShowAddModal(true)}>
            <Plus className="h-4 w-4" />
            Add Inventory
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Input
          label="Search Part / Number"
          value={filters.q}
          onChange={(e) => setFilters({ ...filters, q: e.target.value, page: 1 })}
          placeholder="SKF-6205, Bearing..."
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
          label="Sort By"
          value={filters.sortBy}
          onChange={(e) => setFilters({ ...filters, sortBy: e.target.value })}
        >
          <option value="updatedAt">Recently Updated</option>
          <option value="quantity">Stock Quantity</option>
          <option value="unitPrice">Unit Price</option>
          <option value="lastStockConfirmedAt">Last Confirmed</option>
        </Select>
        <div className="flex items-end">
          <label className="inline-flex h-10 w-full items-center gap-2 border border-(--ug-border) bg-(--ug-surface-elevated) px-3 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={filters.lowStockOnly}
              onChange={(e) => setFilters({ ...filters, lowStockOnly: e.target.checked, page: 1 })}
              className="accent-(--ug-accent)"
            />
            <span>Low Stock Only</span>
          </label>
        </div>
        <div className="flex items-end">
          <label className="inline-flex h-10 w-full items-center gap-2 border border-(--ug-border) bg-(--ug-surface-elevated) px-3 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={filters.availableOnly}
              onChange={(e) => setFilters({ ...filters, availableOnly: e.target.checked, page: 1 })}
              className="accent-(--ug-accent)"
            />
            <span>Available Only</span>
          </label>
        </div>
      </Card>

      {loading ? (
        <CardListSkeleton count={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => loadInventory()} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No inventory records found"
          description="Add individual spare-part stock or upload a CSV inventory sheet."
          actionLabel="Add Inventory"
          onAction={() => setShowAddModal(true)}
        />
      ) : (
        <>
          <div className="overflow-x-auto border border-(--ug-border) bg-(--ug-surface)">
            <table className="w-full min-w-230 text-left text-xs">
              <thead className="border-b border-(--ug-border) bg-(--ug-surface-elevated) font-mono uppercase text-(--ug-text-muted)">
                <tr>
                  <th className="p-3">Part</th>
                  <th className="p-3">Condition</th>
                  <th className="p-3">On Hand / Reserved / Avail</th>
                  <th className="p-3">Unit Price</th>
                  <th className="p-3">Dispatch</th>
                  <th className="p-3">Stock Confidence</th>
                  <th className="p-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-(--ug-border)">
                {items.map((item) => (
                  <tr key={item._id} className="hover:bg-(--ug-surface-elevated)/40">
                    <td className="p-3">
                      <div className="flex items-center gap-2.5">
                        <PartThumbnail
                          images={item.images}
                          alt={item.partName}
                          className="h-9 w-9"
                          iconClassName="h-4 w-4 text-(--ug-accent)"
                        />
                        <div>
                          <div className="font-mono font-bold text-(--ug-accent)">
                            {item.partNumber}
                          </div>
                          <div className="font-medium text-(--ug-text)">{item.partName}</div>
                          <div className="text-[11px] text-(--ug-text-muted)">
                            {item.manufacturer} • {item.category}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="p-3 font-mono">{item.condition}</td>
                    <td className="p-3 font-mono">
                      <div className="flex items-center gap-2">
                        <span>
                          {item.quantity} / {item.reservedQuantity} /{' '}
                          <strong className="text-(--ug-success)">
                            {item.availableQuantity}
                          </strong>
                        </span>
                        {item.isLowStock && <Badge tone="emergency">LOW</Badge>}
                      </div>
                    </td>
                    <td className="p-3 font-mono">{formatINR(item.unitPrice)}</td>
                    <td className="p-3 font-mono">~{item.estimatedDispatchHours}h</td>
                    <td className="p-3">
                      <StockConfidenceBadge
                        stockConfidence={item.stockConfidence}
                        lastStockConfirmedAt={item.lastStockConfirmedAt}
                      />
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleConfirmStock(item)}
                          title="Confirm live physical stock"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-(--ug-success)" />
                          Confirm
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Edit ${item.partNumber}`}
                          onClick={() => handleOpenEdit(item)}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={`Deactivate ${item.partNumber}`}
                          disabled={item.reservedQuantity > 0}
                          onClick={() => setDeleteTarget(item)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-(--ug-emergency)" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <Pagination
            pagination={pagination}
            onPageChange={(page) => setFilters((prev) => ({ ...prev, page }))}
          />
        </>
      )}

      {/* Add Inventory Modal */}
      <Modal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        title="Add Spare-Part Inventory"
      >
        <form onSubmit={handleAddInventory} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Part Name"
              required
              value={addForm.partName}
              onChange={(e) => setAddForm({ ...addForm, partName: e.target.value })}
            />
            <Input
              label="Part Number"
              required
              mono
              value={addForm.partNumber}
              onChange={(e) => setAddForm({ ...addForm, partNumber: e.target.value })}
            />
            <Input
              label="Manufacturer"
              required
              value={addForm.manufacturer}
              onChange={(e) => setAddForm({ ...addForm, manufacturer: e.target.value })}
            />
            <Select
              label="Category"
              value={addForm.category}
              onChange={(e) => setAddForm({ ...addForm, category: e.target.value })}
            >
              {INDUSTRIAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            <Input
              label="On-Hand Quantity"
              type="number"
              min="0"
              required
              mono
              value={addForm.quantity}
              onChange={(e) => setAddForm({ ...addForm, quantity: e.target.value })}
            />
            <Input
              label="Unit Price (INR)"
              type="number"
              min="0"
              required
              mono
              value={addForm.unitPrice}
              onChange={(e) => setAddForm({ ...addForm, unitPrice: e.target.value })}
            />
            <Select
              label="Condition"
              value={addForm.condition}
              onChange={(e) => setAddForm({ ...addForm, condition: e.target.value })}
              options={Object.values(PART_CONDITIONS).map((c) => ({ value: c, label: c }))}
            />
            <Input
              label="Dispatch Time (Hours)"
              type="number"
              min="0.25"
              step="0.25"
              mono
              value={addForm.estimatedDispatchHours}
              onChange={(e) => setAddForm({ ...addForm, estimatedDispatchHours: e.target.value })}
            />
          </div>
          <Input
            label="Compatible Machine Models (comma-separated)"
            value={addForm.machineModels}
            onChange={(e) => setAddForm({ ...addForm, machineModels: e.target.value })}
            placeholder="CNC Lathe L-300, Fanuc VMC-850"
          />
          <ImageUploadGallery
            images={addForm.images}
            onChange={(nextImages) => setAddForm((prev) => ({ ...prev, images: nextImages }))}
            onUploadingChange={setUploadingAdd}
            category="SUPPLIER_PRODUCT"
            maxImages={4}
            label="Supplier Product Photos (Optional)"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowAddModal(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingAdd} disabled={uploadingAdd}>
              Create Inventory
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Inventory Modal */}
      <Modal
        open={Boolean(editTarget)}
        onClose={() => setEditTarget(null)}
        title={`Edit Inventory: ${editTarget?.partNumber || ''}`}
        subtitle={`Currently reserved: ${editTarget?.reservedQuantity || 0} unit(s)`}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Total Quantity"
              type="number"
              min={editTarget?.reservedQuantity || 0}
              required
              mono
              value={editForm.quantity}
              onChange={(e) => setEditForm({ ...editForm, quantity: e.target.value })}
            />
            <Input
              label="Unit Price (INR)"
              type="number"
              min="0"
              required
              mono
              value={editForm.unitPrice}
              onChange={(e) => setEditForm({ ...editForm, unitPrice: e.target.value })}
            />
            <Input
              label="Low Stock Threshold"
              type="number"
              min="0"
              mono
              value={editForm.lowStockThreshold}
              onChange={(e) => setEditForm({ ...editForm, lowStockThreshold: e.target.value })}
            />
            <Input
              label="Estimated Dispatch (Hours)"
              type="number"
              min="0.25"
              step="0.25"
              mono
              value={editForm.estimatedDispatchHours}
              onChange={(e) => setEditForm({ ...editForm, estimatedDispatchHours: e.target.value })}
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={editForm.isAvailable}
              onChange={(e) => setEditForm({ ...editForm, isAvailable: e.target.checked })}
              className="accent-(--ug-accent)"
            />
            <span>Available for discovery &amp; reservations</span>
          </label>
          <ImageUploadGallery
            images={editForm.images}
            onChange={(nextImages) => {
              setEditForm((prev) => ({ ...prev, images: nextImages }));
              if (editTarget?._id) {
                setItems((prev) =>
                  prev.map((row) =>
                    row._id === editTarget._id ? { ...row, images: nextImages } : row
                  )
                );
              }
            }}
            onUploadingChange={setUploadingEdit}
            category="SUPPLIER_PRODUCT"
            targetType="inventory"
            targetId={editTarget?._id}
            maxImages={4}
            label="Supplier Product Photos"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingEdit} disabled={uploadingEdit}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>

      {/* Deactivate Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Deactivate Inventory Record"
      >
        <div className="space-y-4 text-sm">
          <p className="text-(--ug-text-muted)">
            Deactivate <strong className="font-mono">{deleteTarget?.partNumber}</strong>? It will no
            longer appear in search results.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="emergency" loading={deleting} onClick={handleDelete}>
              Confirm Deactivate
            </Button>
          </div>
        </div>
      </Modal>

      {/* CSV Import Modal */}
      <Modal
        open={showCsvModal}
        onClose={() => setShowCsvModal(false)}
        title="Intelligent CSV Inventory Import"
        subtitle="Max 2 MB, up to 2,000 rows. Validates headers, types, duplicates, and reserved stock constraints."
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleImportCsv} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border border-(--ug-border) bg-(--ug-surface-elevated) p-3 text-xs">
            <span>Need the exact column format?</span>
            <Button size="sm" variant="outline" onClick={handleDownloadSampleCsv}>
              <Download className="h-3.5 w-3.5" />
              Download Sample CSV
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="csv-upload-input"
                className="block text-xs font-medium uppercase tracking-wider text-(--ug-text-muted)"
              >
                Select CSV File
              </label>
              <input
                id="csv-upload-input"
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFileSelect}
                className="mt-1.5 w-full border border-(--ug-border) bg-(--ug-surface-elevated) p-2 text-xs"
              />
            </div>

            <Select
              label="Import Mode"
              value={csvMode}
              onChange={(e) => setCsvMode(e.target.value)}
            >
              <option value="upsert">Upsert (Insert new &amp; update matching)</option>
              <option value="insert_only">Insert Only</option>
              <option value="update_only">Update Existing Only</option>
            </Select>
          </div>

          {csvPreviewRows.length > 0 && (
            <div className="overflow-x-auto border border-(--ug-border)">
              <div className="bg-(--ug-surface-elevated) px-3 py-1.5 font-mono text-[10px] uppercase text-(--ug-text-muted)">
                Client Preview (First {csvPreviewRows.length} rows)
              </div>
              <table className="w-full text-left text-[11px] font-mono">
                <thead className="border-b border-(--ug-border)">
                  <tr>
                    {Object.keys(csvPreviewRows[0])
                      .slice(0, 6)
                      .map((col) => (
                        <th key={col} className="p-2">
                          {col}
                        </th>
                      ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-(--ug-border)">
                  {csvPreviewRows.map((row, idx) => (
                    <tr key={idx}>
                      {Object.values(row)
                        .slice(0, 6)
                        .map((val, cIdx) => (
                          <td key={cIdx} className="p-2 truncate max-w-35">
                            {String(val)}
                          </td>
                        ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {importResult && (
            <Card className="bg-(--ug-surface-elevated) space-y-3">
              <CardHeader title="Import Summary" />
              <div className="grid grid-cols-4 gap-2 text-center font-mono text-xs">
                <div className="border border-(--ug-border) p-2">
                  <div className="text-[10px] text-(--ug-text-muted)">Total</div>
                  <div className="text-base font-bold">{importResult.summary.totalRows}</div>
                </div>
                <div className="border border-(--ug-success)/40 p-2">
                  <div className="text-[10px] text-(--ug-success)">Inserted</div>
                  <div className="text-base font-bold">{importResult.summary.insertedCount}</div>
                </div>
                <div className="border border-(--ug-accent)/40 p-2">
                  <div className="text-[10px] text-(--ug-accent)">Updated</div>
                  <div className="text-base font-bold">{importResult.summary.updatedCount}</div>
                </div>
                <div className="border border-(--ug-emergency)/40 p-2">
                  <div className="text-[10px] text-(--ug-emergency)">Rejected</div>
                  <div className="text-base font-bold">{importResult.summary.rejectedCount}</div>
                </div>
              </div>

              {importResult.rejectedRows?.length > 0 && (
                <div className="max-h-44 overflow-y-auto border border-(--ug-emergency)/40 bg-(--ug-emergency-soft) p-3 text-xs space-y-1.5">
                  <div className="flex items-center gap-1.5 font-mono font-bold text-(--ug-emergency)">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Rejected Rows Report
                  </div>
                  {importResult.rejectedRows.map((rej, idx) => (
                    <div key={idx} className="font-mono text-[11px]">
                      <strong>Row {rej.rowNumber}</strong> ({rej.partNumber || 'N/A'}):{' '}
                      {rej.errors.join('; ')}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowCsvModal(false)}>
              Close
            </Button>
            <Button type="submit" loading={importing} disabled={!csvFile}>
              <Upload className="h-4 w-4" />
              Run CSV Import
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
