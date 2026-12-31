import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  Cpu,
  Filter,
  LayoutGrid,
  List,
  Lock,
  MapPin,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { PublicNavbar } from '../../components/layout/PublicNavbar';
import { PartThumbnail } from '../../components/common/PartThumbnail';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Input, Select } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { CardListSkeleton } from '../../components/ui/Skeleton';
import { INDUSTRIAL_CATEGORIES, NAGPUR_DEFAULT_COORDS, URGENCY_LEVELS } from '../../constants';
import { reservationApi, searchApi } from '../../services/api';
import {
  addSearchHistory,
  clearComparison,
  clearSearchHistory,
  setLastSearchResult,
  toggleComparisonItem,
} from '../../store/searchSlice';
import { formatINR } from '../../utils/formatters';
import { ComparisonMatrix, RecoveryScorePanel } from './RecoveryScorePanel';
import { StockConfidenceBadge } from './StockConfidenceBadge';

function ResultCard({
  item,
  inWorkspace,
  compared,
  onToggleCompare,
  onReserveClick,
  onTriggerSos,
}) {
  const [showBreakdown, setShowBreakdown] = useState(false);

  return (
    <Card className="flex flex-col justify-between gap-4 border-(--ug-border-strong)">
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-3">
            <PartThumbnail images={item.images} alt={item.partName} className="h-12 w-12" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-(--ug-accent)">
                {item.partNumber}
              </span>
              <Badge
                tone={
                  item.matchTier === 'EXACT'
                    ? 'success'
                    : item.matchTier === 'POTENTIAL'
                      ? 'warning'
                      : 'emergency'
                }
              >
                {item.matchTier}
              </Badge>
              {item.isSharedResource && <Badge tone="info">SHARED SURPLUS</Badge>}
            </div>
            <h3 className="mt-1 font-display text-base font-bold text-(--ug-text)">
              {item.partName}
            </h3>
            <p className="text-xs text-(--ug-text-muted)">
              {item.manufacturer} • {item.category} • {item.condition}
            </p>
            </div>
          </div>

          <div className="text-right">
            <div className="font-mono text-[10px] uppercase text-(--ug-text-muted)">
              Recovery Score
            </div>
            <div className="font-mono text-xl font-bold text-(--ug-accent)">
              {item.recoveryScore}
            </div>
          </div>
        </div>

        {item.requiresTechnicalVerification && (
          <div className="flex items-start gap-2 border border-(--ug-warning)/40 bg-(--ug-warning-soft) p-2.5 text-xs text-(--ug-text)">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-(--ug-warning)" />
            <span>
              Requires technical verification before procurement — not guaranteed drop-in
              compatibility.
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 border-y border-(--ug-border) py-2.5 text-xs sm:grid-cols-4">
          <div>
            <div className="text-[10px] uppercase text-(--ug-text-muted)">Supplier</div>
            <div className="truncate font-medium">{item.supplierName}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-(--ug-text-muted)">Available</div>
            <div className="font-mono font-semibold text-(--ug-success)">
              {item.availableQuantity} / {item.totalQuantity}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-(--ug-text-muted)">Unit Price</div>
            <div className="font-mono font-semibold">{formatINR(item.unitPrice)}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-(--ug-text-muted)">
              Dispatch / Dist
            </div>
            <div className="font-mono">
              ~{item.estimatedDispatchHours}h
              {item.straightLineDistanceKm !== null ? ` • ${item.straightLineDistanceKm} km` : ''}
            </div>
          </div>
        </div>

        <StockConfidenceBadge
          stockConfidence={item.stockConfidence}
          showDetails={false}
        />

        {showBreakdown && <RecoveryScorePanel item={item} />}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setShowBreakdown((prev) => !prev)}
          >
            {showBreakdown ? 'Hide Score Breakdown' : 'Explain Score'}
          </Button>
          {item.sparePartId && (
            <Link to={`${inWorkspace ? '/app' : ''}/parts/${item.sparePartId}`}>
              <Button size="sm" variant="ghost">
                Part Specs
              </Button>
            </Link>
          )}
          <Button
            size="sm"
            variant={compared ? 'primary' : 'outline'}
            onClick={() => onToggleCompare(item.inventoryId)}
          >
            {compared ? 'Comparing' : 'Compare'}
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => onTriggerSos(item)}
          >
            SOS
          </Button>
          <Button
            size="sm"
            disabled={!item.availableQuantity || item.availableQuantity <= 0}
            onClick={() => onReserveClick(item)}
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            Reserve
          </Button>
        </div>
      </div>
    </Card>
  );
}

export function SearchPage({ inWorkspace = false }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { isAuthenticated } = useSelector((state) => state.auth);
  const { history, lastResult, comparisonIds } = useSelector((state) => state.search);

  const [nlText, setNlText] = useState(searchParams.get('q') || '');
  const [filters, setFilters] = useState({
    partNumber: searchParams.get('partNumber') || '',
    partName: '',
    manufacturer: searchParams.get('manufacturer') || '',
    category: searchParams.get('category') || '',
    machineModel: '',
    quantity: Number(searchParams.get('quantity') || 1),
    urgency: URGENCY_LEVELS.HIGH,
    maxDeliveryHours: '',
    radiusKm: 150,
    longitude: NAGPUR_DEFAULT_COORDS.longitude,
    latitude: NAGPUR_DEFAULT_COORDS.latitude,
    useCoordinates: true,
    includeOutOfStock: false,
    maxPrice: '',
    verifiedOnly: false,
  });

  const [extractionInfo, setExtractionInfo] = useState(null);
  const [result, setResult] = useState(lastResult);
  const [loading, setLoading] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [error, setError] = useState(null);
  const [viewMode, setViewMode] = useState('cards');
  const [sortBy, setSortBy] = useState('recoveryScore');
  const [showCompareModal, setShowCompareModal] = useState(false);

  // Reservation modal state
  const [reserveTarget, setReserveTarget] = useState(null);
  const [reserveQty, setReserveQty] = useState(1);
  const [reserving, setReserving] = useState(false);

  const runSearch = useCallback(
    async (overrideParams = null) => {
      await Promise.resolve();
      const activeFilters = overrideParams?.filters || filters;
      const activeText = overrideParams?.text ?? nlText;

      const payload = {
        ...(activeText?.trim() ? { text: activeText.trim() } : {}),
        ...(activeFilters.partNumber.trim() ? { partNumber: activeFilters.partNumber.trim() } : {}),
        ...(activeFilters.partName.trim() ? { partName: activeFilters.partName.trim() } : {}),
        ...(activeFilters.manufacturer.trim()
          ? { manufacturer: activeFilters.manufacturer.trim() }
          : {}),
        ...(activeFilters.category ? { category: activeFilters.category } : {}),
        ...(activeFilters.machineModel.trim()
          ? { machineModel: activeFilters.machineModel.trim() }
          : {}),
        quantity: Math.max(1, Number(activeFilters.quantity) || 1),
        urgency: activeFilters.urgency,
        ...(activeFilters.maxDeliveryHours
          ? { maxDeliveryHours: Number(activeFilters.maxDeliveryHours) }
          : {}),
        includeOutOfStock: Boolean(activeFilters.includeOutOfStock),
        ...(activeFilters.useCoordinates
          ? {
              coordinates: {
                longitude: Number(activeFilters.longitude),
                latitude: Number(activeFilters.latitude),
              },
              radiusKm: Number(activeFilters.radiusKm) || 150,
            }
          : {}),
      };

      if (
        !payload.text &&
        !payload.partNumber &&
        !payload.partName &&
        !payload.manufacturer &&
        !payload.category &&
        !payload.machineModel
      ) {
        setError('Enter a natural-language breakdown description or at least one part filter.');
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const { data } = await searchApi.searchParts(payload);
        setResult(data);
        dispatch(setLastSearchResult(data));
        dispatch(
          addSearchHistory({
            query:
              payload.text ||
              [payload.manufacturer, payload.partNumber, payload.category]
                .filter(Boolean)
                .join(' '),
            params: payload,
          })
        );
        if (data?.extractedRequirements) {
          const ext = data.extractedRequirements;
          setExtractionInfo(ext);
          if (ext.extractionSource) {
            setFilters((prev) => ({
              ...prev,
              partNumber: prev.partNumber || ext.partNumber || '',
              partName: prev.partName || ext.partName || '',
              manufacturer: prev.manufacturer || ext.manufacturer || '',
              category: prev.category || ext.category || '',
              machineModel: prev.machineModel || ext.machineModel || '',
              quantity: prev.quantity || ext.quantity || 1,
              urgency: ext.urgency || prev.urgency,
              maxDeliveryHours: prev.maxDeliveryHours || ext.maxDeliveryHours || '',
            }));
          }
        }
      } catch (err) {
        setError(err.message || 'Search failed');
      } finally {
        setLoading(false);
      }
    },
    [dispatch, filters, nlText]
  );

  const didInitialSearchRef = useRef(false);

  useEffect(() => {
    if (didInitialSearchRef.current) return;
    didInitialSearchRef.current = true;
    const initialQ = searchParams.get('q');
    const initialCat = searchParams.get('category');
    if (initialQ || initialCat) {
      Promise.resolve().then(() =>
        runSearch({
          text: initialQ || '',
          filters: { ...filters, category: initialCat || filters.category },
        })
      );
    }
  }, [filters, runSearch, searchParams]);

  const handleExtractOnly = async () => {
    if (!nlText.trim()) return;
    setExtracting(true);
    setError(null);
    try {
      const { data } = await searchApi.extractRequirement(nlText.trim());
      const ext = data?.extracted || {};
      setExtractionInfo({
        ...ext,
        extractionSource: data.source,
        fallbackUsed: data.fallbackUsed,
        warnings: data.warnings,
      });
      setFilters((prev) => ({
        ...prev,
        partNumber: ext.partNumber || prev.partNumber,
        partName: ext.partName || prev.partName,
        manufacturer: ext.manufacturer || prev.manufacturer,
        category: ext.category || prev.category,
        machineModel: ext.machineModel || prev.machineModel,
        quantity: ext.quantity || prev.quantity,
        urgency: ext.urgency || prev.urgency,
        maxDeliveryHours: ext.maxDeliveryHours || prev.maxDeliveryHours,
      }));
      toast.success(
        data.fallbackUsed
          ? 'Parameters extracted via deterministic parser'
          : 'Parameters extracted via Gemini AI'
      );
    } catch (err) {
      toast.error(err.message || 'Extraction failed');
    } finally {
      setExtracting(false);
    }
  };

  const handleClearFilters = () => {
    setNlText('');
    setExtractionInfo(null);
    setFilters({
      partNumber: '',
      partName: '',
      manufacturer: '',
      category: '',
      machineModel: '',
      quantity: 1,
      urgency: URGENCY_LEVELS.HIGH,
      maxDeliveryHours: '',
      radiusKm: 150,
      longitude: NAGPUR_DEFAULT_COORDS.longitude,
      latitude: NAGPUR_DEFAULT_COORDS.latitude,
      useCoordinates: true,
      includeOutOfStock: false,
      maxPrice: '',
      verifiedOnly: false,
    });
  };

  const applyClientPostFiltersAndSort = useCallback(
    (list = []) => {
      let filtered = [...list];
      if (filters.verifiedOnly) {
        filtered = filtered.filter((item) => item.supplierVerificationStatus === 'VERIFIED');
      }
      if (filters.maxPrice !== '' && Number.isFinite(Number(filters.maxPrice))) {
        filtered = filtered.filter((item) => Number(item.unitPrice) <= Number(filters.maxPrice));
      }
      filtered.sort((a, b) => {
        if (sortBy === 'unitPrice') return (a.unitPrice ?? 0) - (b.unitPrice ?? 0);
        if (sortBy === 'estimatedDispatchHours') {
          return (a.estimatedDispatchHours ?? 999) - (b.estimatedDispatchHours ?? 999);
        }
        if (sortBy === 'straightLineDistanceKm') {
          return (a.straightLineDistanceKm ?? 99999) - (b.straightLineDistanceKm ?? 99999);
        }
        return (b.recoveryScore ?? 0) - (a.recoveryScore ?? 0);
      });
      return filtered;
    },
    [filters.maxPrice, filters.verifiedOnly, sortBy]
  );

  const buckets = useMemo(() => {
    const raw = result?.buckets || {
      exactMatches: [],
      potentialMatches: [],
      alternativeParts: [],
    };
    return {
      exactMatches: applyClientPostFiltersAndSort(raw.exactMatches),
      potentialMatches: applyClientPostFiltersAndSort(raw.potentialMatches),
      alternativeParts: applyClientPostFiltersAndSort(raw.alternativeParts),
    };
  }, [applyClientPostFiltersAndSort, result]);

  const allItems = useMemo(
    () => [...buckets.exactMatches, ...buckets.potentialMatches, ...buckets.alternativeParts],
    [buckets]
  );

  const comparedItems = useMemo(
    () => allItems.filter((item) => comparisonIds.includes(item.inventoryId)),
    [allItems, comparisonIds]
  );

  const handleOpenReserve = (item) => {
    if (!isAuthenticated) {
      toast.error('Please sign in to reserve spare-part stock');
      navigate('/login');
      return;
    }
    setReserveTarget(item);
    setReserveQty(Math.min(Number(filters.quantity) || 1, item.availableQuantity || 1));
  };

  const handleConfirmReserve = async (e) => {
    e.preventDefault();
    if (!reserveTarget) return;
    setReserving(true);
    try {
      const { data } = await reservationApi.createReservation({
        inventoryId: reserveTarget.inventoryId,
        quantity: Number(reserveQty),
        expiresInHours: 6,
        notes: `Reserved from spare-part search (${reserveTarget.partNumber})`,
      });
      toast.success(`Stock reserved (${data.reservation?.reservationCode})`);
      setReserveTarget(null);
      runSearch();
    } catch (err) {
      toast.error(err.message || 'Reservation failed');
    } finally {
      setReserving(false);
    }
  };

  const handleTriggerSos = (item) => {
    const qs = new URLSearchParams({
      partName: item.partName || '',
      partNumber: item.partNumber || '',
      manufacturer: item.manufacturer || '',
      category: item.category || '',
      quantity: String(filters.quantity || 1),
    });
    navigate(`/app/emergency/new?${qs.toString()}`);
  };

  const content = (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge tone="amber">HYBRID SPARE-PART DISCOVERY</Badge>
          <h1 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
            Intelligent Spare-Part Search &amp; Recovery Ranking
          </h1>
          <p className="mt-1 text-sm text-(--ug-text-muted)">
            Combine AI requirement extraction, exact part-number lookup, Fuse.js typo tolerance,
            and explainable supplier recovery scoring.
          </p>
        </div>

        {comparisonIds.length > 0 && (
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => setShowCompareModal(true)}>
              Compare Selected ({comparisonIds.length})
            </Button>
            <Button size="sm" variant="ghost" onClick={() => dispatch(clearComparison())}>
              Clear
            </Button>
          </div>
        )}
      </div>

      {/* Natural Language + Structured Filter Form */}
      <Card className="space-y-5">
        <div className="space-y-2">
          <label
            htmlFor="search-nl-input"
            className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-(--ug-text-muted)"
          >
            <Sparkles className="h-3.5 w-3.5 text-(--ug-accent)" />
            Natural-Language Maintenance Requirement
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="search-nl-input"
              type="text"
              value={nlText}
              onChange={(e) => setNlText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  runSearch();
                }
              }}
              placeholder="e.g., Need two SKF 6205 bearings within three hours near Nagpur MIDC"
              className="flex-1 border border-(--ug-border) bg-(--ug-bg) px-3.5 py-2.5 text-sm text-(--ug-text) focus:border-(--ug-accent) focus:outline-none"
            />
            <Button variant="outline" onClick={handleExtractOnly} loading={extracting}>
              <Cpu className="h-4 w-4" aria-hidden="true" />
              Extract Parameters
            </Button>
            <Button onClick={() => runSearch()} loading={loading}>
              <Search className="h-4 w-4" aria-hidden="true" />
              Search &amp; Rank
            </Button>
          </div>
        </div>

        {/* Editable Extracted Parameters Banner */}
        {extractionInfo?.extractionSource && (
          <div className="border border-(--ug-accent)/40 bg-(--ug-accent-soft) p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono font-semibold text-(--ug-accent)">
                Extracted via:{' '}
                {extractionInfo.extractionSource === 'gemini'
                  ? 'Google Gemini Structured Output'
                  : 'Deterministic Fallback Parser'}
              </span>
              <span className="text-(--ug-text-muted)">
                You may adjust any extracted field below before re-running search.
              </span>
            </div>
            {extractionInfo.warnings?.length > 0 && (
              <p className="mt-1 text-[11px] text-(--ug-text-muted)">
                {extractionInfo.warnings[0]}
              </p>
            )}
          </div>
        )}

        {/* Structured Filters */}
        <div className="grid gap-3 border-t border-(--ug-border) pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="Part Number"
            mono
            value={filters.partNumber}
            onChange={(e) => setFilters({ ...filters, partNumber: e.target.value })}
            placeholder="SKF-6205-2Z"
          />
          <Input
            label="Manufacturer"
            value={filters.manufacturer}
            onChange={(e) => setFilters({ ...filters, manufacturer: e.target.value })}
            placeholder="SKF, Siemens, FAG"
          />
          <Select
            label="Category"
            value={filters.category}
            onChange={(e) => setFilters({ ...filters, category: e.target.value })}
          >
            <option value="">All Categories</option>
            {INDUSTRIAL_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </Select>
          <Input
            label="Machine Model"
            value={filters.machineModel}
            onChange={(e) => setFilters({ ...filters, machineModel: e.target.value })}
            placeholder="CNC Lathe L-300"
          />
          <Input
            label="Required Quantity"
            type="number"
            min="1"
            mono
            value={filters.quantity}
            onChange={(e) => setFilters({ ...filters, quantity: e.target.value })}
          />
          <Input
            label="Max Delivery (Hours)"
            type="number"
            min="0.5"
            step="0.5"
            mono
            value={filters.maxDeliveryHours}
            onChange={(e) => setFilters({ ...filters, maxDeliveryHours: e.target.value })}
            placeholder="e.g., 3"
          />
          <Input
            label="Search Radius (km)"
            type="number"
            min="5"
            max="2000"
            mono
            value={filters.radiusKm}
            onChange={(e) => setFilters({ ...filters, radiusKm: e.target.value })}
          />
          <Input
            label="Max Unit Price (INR)"
            type="number"
            min="0"
            mono
            value={filters.maxPrice}
            onChange={(e) => setFilters({ ...filters, maxPrice: e.target.value })}
            placeholder="Optional cap"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-(--ug-border) pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.useCoordinates}
                onChange={(e) => setFilters({ ...filters, useCoordinates: e.target.checked })}
                className="accent-(--ug-accent)"
              />
              <MapPin className="h-3.5 w-3.5 text-(--ug-accent)" />
              <span>Geo-center ({filters.latitude}, {filters.longitude})</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.verifiedOnly}
                onChange={(e) => setFilters({ ...filters, verifiedOnly: e.target.checked })}
                className="accent-(--ug-accent)"
              />
              <span>Verified Suppliers Only</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={filters.includeOutOfStock}
                onChange={(e) => setFilters({ ...filters, includeOutOfStock: e.target.checked })}
                className="accent-(--ug-accent)"
              />
              <span>Include Out-of-Stock</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={handleClearFilters}>
              <X className="h-3.5 w-3.5" />
              Clear Filters
            </Button>
          </div>
        </div>

        {/* Search History Pills */}
        {history.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 border-t border-(--ug-border) pt-3">
            <span className="font-mono text-[11px] uppercase text-(--ug-text-muted)">
              Recent:
            </span>
            {history.map((h) => (
              <button
                key={h.id}
                type="button"
                onClick={() => {
                  setNlText(h.query);
                  runSearch({ text: h.query, filters });
                }}
                className="border border-(--ug-border) bg-(--ug-bg) px-2.5 py-1 text-xs text-(--ug-text-muted) hover:border-(--ug-accent) hover:text-(--ug-text) cursor-pointer"
              >
                {h.query}
              </button>
            ))}
            <button
              type="button"
              onClick={() => dispatch(clearSearchHistory())}
              className="text-[11px] text-(--ug-text-muted) underline hover:text-(--ug-emergency) cursor-pointer"
            >
              Clear history
            </button>
          </div>
        )}
      </Card>

      {/* Toolbar: Sort & View Mode */}
      {result && (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-(--ug-border) bg-(--ug-surface) px-4 py-3">
          <div className="flex items-center gap-3 text-xs">
            <Filter className="h-4 w-4 text-(--ug-accent)" />
            <span className="font-mono">
              Exact: <strong>{buckets.exactMatches.length}</strong> • Potential:{' '}
              <strong>{buckets.potentialMatches.length}</strong> • Alternatives:{' '}
              <strong>{buckets.alternativeParts.length}</strong>
            </span>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-3.5 w-3.5 text-(--ug-text-muted)" />
              <select
                aria-label="Sort results"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="border border-(--ug-border) bg-(--ug-bg) px-2.5 py-1.5 text-xs"
              >
                <option value="recoveryScore">Sort: Recovery Score</option>
                <option value="unitPrice">Sort: Lowest Unit Price</option>
                <option value="estimatedDispatchHours">Sort: Fastest Dispatch</option>
                <option value="straightLineDistanceKm">Sort: Nearest Distance</option>
              </select>
            </div>

            <div className="inline-flex border border-(--ug-border)">
              <button
                type="button"
                aria-label="Card view"
                aria-pressed={viewMode === 'cards'}
                onClick={() => setViewMode('cards')}
                className={`p-1.5 cursor-pointer ${
                  viewMode === 'cards' ? 'bg-(--ug-accent) text-(--ug-accent-ink)' : ''
                }`}
              >
                <LayoutGrid className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Table view"
                aria-pressed={viewMode === 'table'}
                onClick={() => setViewMode('table')}
                className={`p-1.5 cursor-pointer ${
                  viewMode === 'table' ? 'bg-(--ug-accent) text-(--ug-accent-ink)' : ''
                }`}
              >
                <List className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {loading && <CardListSkeleton count={3} />}
      {!loading && error && <ErrorState message={error} onRetry={() => runSearch()} />}

      {!loading && !error && result && allItems.length === 0 && (
        <EmptyState
          title="No matching inventory found"
          description="Try widening your search radius, allowing out-of-stock listings, or broadcasting an Emergency SOS request."
          actionLabel="Trigger Emergency SOS"
          onAction={() => navigate('/app/emergency/new')}
        />
      )}

      {!loading && !error && result && allItems.length > 0 && viewMode === 'table' && (
        <div className="overflow-x-auto border border-(--ug-border) bg-(--ug-surface)">
          <table className="w-full min-w-205 text-left text-xs">
            <thead className="border-b border-(--ug-border) bg-(--ug-surface-elevated) font-mono uppercase text-(--ug-text-muted)">
              <tr>
                <th className="p-3">Part / Brand</th>
                <th className="p-3">Tier</th>
                <th className="p-3">Supplier</th>
                <th className="p-3">Stock</th>
                <th className="p-3">Price</th>
                <th className="p-3">Dispatch</th>
                <th className="p-3">Recovery</th>
                <th className="p-3">Confidence</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-(--ug-border)">
              {allItems.map((item) => (
                <tr key={item.inventoryId} className="hover:bg-(--ug-surface-elevated)/40">
                  <td className="p-3">
                    <div className="flex items-center gap-2.5">
                      <PartThumbnail images={item.images} alt={item.partName} className="h-9 w-9" iconClassName="h-4 w-4 text-(--ug-accent)" />
                      <div>
                        <div className="font-mono font-bold text-(--ug-accent)">
                          {item.partNumber}
                        </div>
                        <div className="font-medium">{item.partName}</div>
                      </div>
                    </div>
                  </td>
                  <td className="p-3 font-mono">{item.matchTier}</td>
                  <td className="p-3">{item.supplierName}</td>
                  <td className="p-3 font-mono">{item.availableQuantity}</td>
                  <td className="p-3 font-mono">{formatINR(item.unitPrice)}</td>
                  <td className="p-3 font-mono">~{item.estimatedDispatchHours}h</td>
                  <td className="p-3 font-mono font-bold text-(--ug-accent)">
                    {item.recoveryScore}
                  </td>
                  <td className="p-3">
                    <StockConfidenceBadge stockConfidence={item.stockConfidence} />
                  </td>
                  <td className="p-3">
                    <Button
                      size="sm"
                      disabled={!item.availableQuantity}
                      onClick={() => handleOpenReserve(item)}
                    >
                      Reserve
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && !error && result && allItems.length > 0 && viewMode === 'cards' && (
        <div className="space-y-8">
          {buckets.exactMatches.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Badge tone="success">EXACT MATCHES ({buckets.exactMatches.length})</Badge>
                <span className="text-xs text-(--ug-text-muted)">
                  Verified part numbers with sufficient unreserved stock
                </span>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                {buckets.exactMatches.map((item) => (
                  <ResultCard
                    key={item.inventoryId}
                    item={item}
                    inWorkspace={inWorkspace}
                    compared={comparisonIds.includes(item.inventoryId)}
                    onToggleCompare={(id) => dispatch(toggleComparisonItem(id))}
                    onReserveClick={handleOpenReserve}
                    onTriggerSos={handleTriggerSos}
                  />
                ))}
              </div>
            </section>
          )}

          {buckets.potentialMatches.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center gap-2">
                <Badge tone="warning">
                  POTENTIAL MATCHES REQUIRING CONFIRMATION ({buckets.potentialMatches.length})
                </Badge>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                {buckets.potentialMatches.map((item) => (
                  <ResultCard
                    key={item.inventoryId}
                    item={item}
                    inWorkspace={inWorkspace}
                    compared={comparisonIds.includes(item.inventoryId)}
                    onToggleCompare={(id) => dispatch(toggleComparisonItem(id))}
                    onReserveClick={handleOpenReserve}
                    onTriggerSos={handleTriggerSos}
                  />
                ))}
              </div>
            </section>
          )}

          {buckets.alternativeParts.length > 0 && (
            <section className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="emergency">
                  ALTERNATIVE PARTS — VERIFY COMPATIBILITY ({buckets.alternativeParts.length})
                </Badge>
                <span className="text-xs text-(--ug-text-muted)">
                  {result.summary?.alternativeNotice}
                </span>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                {buckets.alternativeParts.map((item) => (
                  <ResultCard
                    key={item.inventoryId}
                    item={item}
                    inWorkspace={inWorkspace}
                    compared={comparisonIds.includes(item.inventoryId)}
                    onToggleCompare={(id) => dispatch(toggleComparisonItem(id))}
                    onReserveClick={handleOpenReserve}
                    onTriggerSos={handleTriggerSos}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Reserve Confirmation Modal */}
      <Modal
        open={Boolean(reserveTarget)}
        onClose={() => setReserveTarget(null)}
        title="Confirm Atomic Stock Reservation"
        subtitle={
          reserveTarget
            ? `${reserveTarget.partNumber} • ${reserveTarget.supplierName}`
            : ''
        }
      >
        {reserveTarget && (
          <form onSubmit={handleConfirmReserve} className="space-y-4">
            <div className="border border-(--ug-border) bg-(--ug-bg) p-3 text-xs space-y-1">
              <div>
                Available unreserved stock:{' '}
                <strong className="font-mono">{reserveTarget.availableQuantity}</strong>
              </div>
              <div>
                Unit Price: <strong className="font-mono">{formatINR(reserveTarget.unitPrice)}</strong>
              </div>
              <div>
                Total Hold Value:{' '}
                <strong className="font-mono text-(--ug-accent)">
                  {formatINR(reserveTarget.unitPrice * Number(reserveQty || 0))}
                </strong>
              </div>
            </div>

            <Input
              label="Quantity to Reserve"
              type="number"
              min="1"
              max={reserveTarget.availableQuantity}
              mono
              value={reserveQty}
              onChange={(e) => setReserveQty(e.target.value)}
            />

            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setReserveTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={reserving}>
                Confirm Reservation (6h Hold)
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Comparison Modal */}
      <Modal
        open={showCompareModal}
        onClose={() => setShowCompareModal(false)}
        title="Supplier Recovery Comparison"
        maxWidth="max-w-4xl"
      >
        <ComparisonMatrix
          items={comparedItems}
          onRemove={(id) => dispatch(toggleComparisonItem(id))}
        />
      </Modal>
    </div>
  );

  if (inWorkspace) return content;

  return (
    <div className="min-h-screen bg-(--ug-bg) text-(--ug-text)">
      <PublicNavbar />
      <main className="px-4 py-8 sm:px-6">{content}</main>
    </div>
  );
}
