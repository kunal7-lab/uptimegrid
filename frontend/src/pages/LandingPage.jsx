import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cpu,
  Factory,
  Gauge,
  Layers,
  MapPin,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import { DowntimeCalculatorWidget } from '../components/common/DowntimeCalculatorWidget';
import { Footer } from '../components/layout/Footer';
import { PublicNavbar } from '../components/layout/PublicNavbar';
import { ExplodedBearingVisual } from '../components/motion/ExplodedBearingVisual';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { INDUSTRIAL_CATEGORIES, RANKING_WEIGHTS } from '../constants';
import { searchApi, systemApi } from '../services/api';

const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Extract Part Requirements',
    description:
      'Enter free-text breakdown descriptions or exact part numbers. Gemini AI with deterministic fallback extracts part codes, specs, urgency, and deadlines.',
    icon: Sparkles,
  },
  {
    step: '02',
    title: 'Hybrid Catalog & Fuzzy Match',
    description:
      'Database pre-filtering combined with Fuse.js separates exact matches, potential matches requiring confirmation, and unverified alternatives.',
    icon: Search,
  },
  {
    step: '03',
    title: 'Explainable Recovery Ranking',
    description:
      'Every supplier listing is scored deterministically across technical fit (40%), stock (25%), dispatch speed (20%), proximity (10%), and verification (5%).',
    icon: Gauge,
  },
  {
    step: '04',
    title: 'Atomic Reservation & SOS Dispatch',
    description:
      'Broadcast Emergency SOS alerts, compare live supplier quotes, lock stock atomically without overselling, and track dispatch to delivery.',
    icon: ShieldCheck,
  },
];

const FAQ_ITEMS = [
  {
    q: 'How is UPTIMEGRID different from a regular industrial e-commerce site?',
    a: 'UPTIMEGRID is built around operational machine recovery rather than catalog shopping. It evaluates technical compatibility, stock freshness confidence, dispatch deadlines, and straight-line distance to minimize production downtime.',
  },
  {
    q: 'Does the AI ever invent suppliers, prices, or compatibility guarantees?',
    a: 'No. AI is isolated strictly to parsing unstructured maintenance text into structured search filters. All recommendations, prices, stock quantities, and compatibility flags originate from database records and deterministic logic.',
  },
  {
    q: 'What happens if the Gemini AI API key is unavailable or rate-limited?',
    a: 'The backend automatically runs a deterministic requirement parser so part numbers, manufacturers, quantities, urgency, and deadlines still extract reliably without external AI dependency.',
  },
  {
    q: 'How does UPTIMEGRID prevent two factories from reserving the last spare part simultaneously?',
    a: 'Stock reservations execute atomic conditional updates checking available unreserved quantity plus Idempotency-Key deduplication, rejecting conflicting concurrent requests with HTTP 409.',
  },
  {
    q: 'What is the difference between supplier inventory and industrial resource sharing?',
    a: 'Participating factories and warehouses can list surplus maintenance spares with return/loan conditions under Industrial Resource Sharing, clearly separated from commercial supplier inventory.',
  },
];

export function LandingPage() {
  const navigate = useNavigate();
  const [quickQuery, setQuickQuery] = useState(
    'Need two SKF 6205 bearings within three hours near Nagpur MIDC'
  );
  const [extractedPreview, setExtractedPreview] = useState(null);
  const [extracting, setExtracting] = useState(false);
  const [systemStatus, setSystemStatus] = useState({
    apiOnline: null,
    dbReady: null,
    aiConfigured: null,
  });
  const [openFaqIdx, setOpenFaqIdx] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    Promise.allSettled([
      systemApi.getHealth(controller.signal),
      systemApi.getReady(controller.signal),
    ]).then(([healthRes, readyRes]) => {
      if (controller.signal.aborted) return;
      setSystemStatus({
        apiOnline: healthRes.status === 'fulfilled',
        dbReady: readyRes.status === 'fulfilled',
        aiConfigured:
          readyRes.status === 'fulfilled'
            ? Boolean(readyRes.value?.data?.aiConfigured)
            : null,
      });
    });
    return () => controller.abort();
  }, []);

  const handleQuickExtract = async (e) => {
    e.preventDefault();
    if (!quickQuery.trim()) return;
    setExtracting(true);
    try {
      const { data } = await searchApi.extractRequirement(quickQuery.trim());
      setExtractedPreview(data);
    } catch {
      navigate(`/search?q=${encodeURIComponent(quickQuery.trim())}`);
    } finally {
      setExtracting(false);
    }
  };

  const handleLaunchFullSearch = () => {
    navigate(`/search?q=${encodeURIComponent(quickQuery.trim())}`);
  };

  return (
    <div className="min-h-screen bg-[var(--ug-bg)] text-[var(--ug-text)]">
      <PublicNavbar />

      <main>
        {/* 1. Hero Section */}
        <section className="relative border-b border-[var(--ug-border)] ug-blueprint-grid">
          <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:py-20">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="space-y-6 lg:col-span-6"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="amber">EVERY MINUTE MATTERS</Badge>
                <Badge tone="neutral">JUNCTION 2027 • NAGPUR MIDC</Badge>
              </div>

              <h1 className="font-display text-4xl font-bold leading-[1.02] tracking-tight text-[var(--ug-text)] sm:text-5xl lg:text-6xl">
                DOWNTIME <br />
                <span className="text-[var(--ug-accent)]">ENDS HERE.</span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-[var(--ug-text-muted)] sm:text-lg">
                Industrial Emergency Response &amp; Resource Sharing Network. Discover verified
                spare parts, compare explainable recovery options, reserve stock atomically, and
                coordinate urgent dispatch across Nagpur MIDC, MIHAN, and Butibori.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <Link to="/search">
                  <Button size="lg" variant="primary">
                    <Search className="h-4 w-4" aria-hidden="true" />
                    Find a Part
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
                <Link to="/app/emergency/new">
                  <Button size="lg" variant="emergency">
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    Trigger SOS
                  </Button>
                </Link>
                <Link to="/suppliers">
                  <Button size="lg" variant="outline">
                    <MapPin className="h-4 w-4" aria-hidden="true" />
                    Supplier Map
                  </Button>
                </Link>
              </div>

              {/* Real Backend Telemetry Strip */}
              <div className="grid grid-cols-3 gap-3 border-t border-[var(--ug-border)] pt-5">
                <div>
                  <div className="font-mono text-[11px] uppercase text-[var(--ug-text-muted)]">
                    API Gateway
                  </div>
                  <div className="mt-1 flex items-center gap-1.5 font-mono text-xs font-semibold">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        systemStatus.apiOnline === true
                          ? 'bg-[var(--ug-success)]'
                          : systemStatus.apiOnline === false
                            ? 'bg-[var(--ug-emergency)]'
                            : 'bg-[var(--ug-warning)]'
                      }`}
                    />
                    {systemStatus.apiOnline === true
                      ? 'Online'
                      : systemStatus.apiOnline === false
                        ? 'Offline'
                        : 'Checking...'}
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[11px] uppercase text-[var(--ug-text-muted)]">
                    Database State
                  </div>
                  <div className="mt-1 font-mono text-xs font-semibold">
                    {systemStatus.dbReady === true
                      ? 'Ready (MongoDB)'
                      : systemStatus.dbReady === false
                        ? 'Disconnected'
                        : 'Probing...'}
                  </div>
                </div>
                <div>
                  <div className="font-mono text-[11px] uppercase text-[var(--ug-text-muted)]">
                    Parser Mode
                  </div>
                  <div className="mt-1 font-mono text-xs font-semibold">
                    {systemStatus.aiConfigured ? 'Gemini + Fallback' : 'Deterministic Active'}
                  </div>
                </div>
              </div>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="lg:col-span-6"
            >
              <ExplodedBearingVisual />
            </motion.div>
          </div>
        </section>

        {/* 2. Network Status & Intelligent Quick Search */}
        <section className="border-b border-[var(--ug-border)] bg-[var(--ug-surface)] py-12">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-5">
                <Badge tone="amber">INTELLIGENT REQUIREMENT PARSER</Badge>
                <h2 className="mt-3 font-display text-2xl font-bold text-[var(--ug-text)] sm:text-3xl">
                  Describe the Machine Breakdown in Plain Language
                </h2>
                <p className="mt-2 text-sm text-[var(--ug-text-muted)]">
                  UPTIMEGRID extracts part numbers, manufacturers, quantities, urgency, and
                  delivery deadlines, then searches verified supplier inventory.
                </p>
              </div>

              <div className="lg:col-span-7">
                <Card className="border-[var(--ug-border-strong)] bg-[var(--ug-bg)]">
                  <form onSubmit={handleQuickExtract} className="space-y-3">
                    <label
                      htmlFor="landing-nl-search"
                      className="block font-mono text-[11px] uppercase tracking-wider text-[var(--ug-text-muted)]"
                    >
                      Natural-Language Spare Requirement
                    </label>
                    <textarea
                      id="landing-nl-search"
                      rows={2}
                      value={quickQuery}
                      onChange={(e) => setQuickQuery(e.target.value)}
                      className="w-full border border-[var(--ug-border)] bg-[var(--ug-surface)] p-3 font-mono text-sm text-[var(--ug-text)] focus:border-[var(--ug-accent)] focus:outline-none"
                      placeholder="e.g., Need two SKF 6205 bearings within three hours near Nagpur MIDC"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <span className="font-mono text-[11px] text-[var(--ug-text-muted)]">
                        Calls POST /api/search/extract (Gemini or deterministic fallback)
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <Button type="submit" size="sm" variant="outline" loading={extracting}>
                          <Cpu className="h-3.5 w-3.5" aria-hidden="true" />
                          Extract Specs
                        </Button>
                        <Button type="button" size="sm" onClick={handleLaunchFullSearch}>
                          <Search className="h-3.5 w-3.5" aria-hidden="true" />
                          Search Inventory
                        </Button>
                      </div>
                    </div>
                  </form>

                  {extractedPreview?.extracted && (
                    <div className="mt-4 border-t border-[var(--ug-border)] pt-3">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="font-mono text-[11px] uppercase text-[var(--ug-accent)]">
                          Extracted Parameters ({extractedPreview.source})
                        </span>
                        <Link
                          to={`/search?q=${encodeURIComponent(quickQuery)}`}
                          className="font-mono text-xs text-[var(--ug-accent)] underline"
                        >
                          Open Ranked Results →
                        </Link>
                      </div>
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <div className="border border-[var(--ug-border)] bg-[var(--ug-surface)] p-2">
                          <div className="text-[10px] uppercase text-[var(--ug-text-muted)]">
                            Part No
                          </div>
                          <div className="font-mono text-xs font-semibold">
                            {extractedPreview.extracted.partNumber || '—'}
                          </div>
                        </div>
                        <div className="border border-[var(--ug-border)] bg-[var(--ug-surface)] p-2">
                          <div className="text-[10px] uppercase text-[var(--ug-text-muted)]">
                            Brand
                          </div>
                          <div className="font-mono text-xs font-semibold">
                            {extractedPreview.extracted.manufacturer || '—'}
                          </div>
                        </div>
                        <div className="border border-[var(--ug-border)] bg-[var(--ug-surface)] p-2">
                          <div className="text-[10px] uppercase text-[var(--ug-text-muted)]">
                            Qty / Urgency
                          </div>
                          <div className="font-mono text-xs font-semibold">
                            {extractedPreview.extracted.quantity} •{' '}
                            {extractedPreview.extracted.urgency}
                          </div>
                        </div>
                        <div className="border border-[var(--ug-border)] bg-[var(--ug-surface)] p-2">
                          <div className="text-[10px] uppercase text-[var(--ug-text-muted)]">
                            Deadline
                          </div>
                          <div className="font-mono text-xs font-semibold">
                            {extractedPreview.extracted.maxDeliveryHours
                              ? `≤ ${extractedPreview.extracted.maxDeliveryHours}h`
                              : 'Flexible'}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </Card>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Industrial Categories */}
        <section className="border-b border-[var(--ug-border)] py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
              <div>
                <Badge tone="neutral">CATALOG COVERAGE</Badge>
                <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
                  Critical Industrial Spare Categories
                </h2>
              </div>
              <Link to="/search" className="text-sm font-medium text-[var(--ug-accent)] hover:underline">
                Browse full search →
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {INDUSTRIAL_CATEGORIES.map((category) => (
                <Link
                  key={category}
                  to={`/search?category=${encodeURIComponent(category)}`}
                  className="group flex items-center justify-between border border-[var(--ug-border)] bg-[var(--ug-surface)] p-4 transition-colors hover:border-[var(--ug-accent)]"
                >
                  <div>
                    <div className="font-mono text-xs font-bold tracking-wider text-[var(--ug-text)] group-hover:text-[var(--ug-accent)]">
                      {category}
                    </div>
                    <div className="mt-1 text-xs text-[var(--ug-text-muted)]">
                      Search stock &amp; suppliers
                    </div>
                  </div>
                  <Wrench
                    className="h-4 w-4 text-[var(--ug-text-muted)] group-hover:text-[var(--ug-accent)]"
                    aria-hidden="true"
                  />
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* 4. How UPTIMEGRID Works */}
        <section id="how-it-works" className="border-b border-[var(--ug-border)] bg-[var(--ug-surface)] py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="max-w-2xl">
              <Badge tone="amber">OPERATIONAL PIPELINE</Badge>
              <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
                From Breakdown Alert to Verified Dispatch
              </h2>
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              {HOW_IT_WORKS_STEPS.map(({ step, title, description, icon: Icon }) => (
                <Card key={step} className="bg-[var(--ug-bg)] flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[var(--ug-accent)]">
                        STEP {step}
                      </span>
                      <Icon className="h-5 w-5 text-[var(--ug-accent)]" aria-hidden="true" />
                    </div>
                    <h3 className="mt-4 font-display text-base font-bold">{title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-[var(--ug-text-muted)]">
                      {description}
                    </p>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* 5. Recovery Priority Engine + Stock Confidence + Technical Compatibility */}
        <section className="border-b border-[var(--ug-border)] py-14">
          <div className="mx-auto grid max-w-7xl gap-6 px-4 sm:px-6 lg:grid-cols-3">
            {/* Recovery Priority Engine */}
            <Card className="space-y-4">
              <div className="flex items-center justify-between">
                <Badge tone="amber">RECOVERY PRIORITY ENGINE</Badge>
                <Gauge className="h-5 w-5 text-[var(--ug-accent)]" aria-hidden="true" />
              </div>
              <h3 className="font-display text-xl font-bold">
                Deterministic Supplier Ranking
              </h3>
              <p className="font-mono text-xs text-[var(--ug-accent)]">
                Score = 100 × (0.40T + 0.25A + 0.20E + 0.10D + 0.05V)
              </p>
              <div className="space-y-2.5 pt-1">
                {[
                  { label: 'Technical Spec Match (T)', pct: RANKING_WEIGHTS.technicalMatch },
                  { label: 'Stock Availability (A)', pct: RANKING_WEIGHTS.stockAvailability },
                  { label: 'Delivery Priority (E)', pct: RANKING_WEIGHTS.deliveryPriority },
                  { label: 'Haversine Proximity (D)', pct: RANKING_WEIGHTS.proximity },
                  { label: 'Supplier Verification (V)', pct: RANKING_WEIGHTS.supplierVerification },
                ].map((item) => (
                  <div key={item.label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--ug-text-muted)]">{item.label}</span>
                      <span className="font-mono font-semibold">{item.pct}%</span>
                    </div>
                    <div className="h-1.5 w-full bg-[var(--ug-surface-elevated)]">
                      <div
                        className="h-full bg-[var(--ug-accent)]"
                        style={{ width: `${item.pct * 2}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <p className="text-xs text-[var(--ug-text-muted)]">
                Scores are explainable heuristics; straight-line Haversine distance is explicitly
                distinguished from road travel time.
              </p>
            </Card>

            {/* Stock Confidence Engine */}
            <Card className="space-y-4">
              <div className="flex items-center justify-between">
                <Badge tone="success">STOCK CONFIDENCE ENGINE</Badge>
                <Clock className="h-5 w-5 text-[var(--ug-success)]" aria-hidden="true" />
              </div>
              <h3 className="font-display text-xl font-bold">
                Transparent Inventory Freshness
              </h3>
              <p className="text-sm text-[var(--ug-text-muted)]">
                Maintenance teams immediately see whether stock was freshly confirmed or risks
                being stale.
              </p>
              <div className="space-y-2.5">
                <div className="border border-[var(--ug-success)]/40 bg-[var(--ug-success-soft)] p-3">
                  <div className="font-mono text-xs font-bold text-[var(--ug-success)]">
                    Recently confirmed
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--ug-text-muted)]">
                    Verified supplier &amp; confirmation logged within 72 hours.
                  </div>
                </div>
                <div className="border border-[var(--ug-warning)]/40 bg-[var(--ug-warning-soft)] p-3">
                  <div className="font-mono text-xs font-bold text-[var(--ug-warning)]">
                    Confirmation recommended
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--ug-text-muted)]">
                    Confirm physical bin count before dispatching maintenance crew.
                  </div>
                </div>
                <div className="border border-[var(--ug-emergency)]/40 bg-[var(--ug-emergency-soft)] p-3">
                  <div className="font-mono text-xs font-bold text-[var(--ug-emergency)]">
                    Stale inventory
                  </div>
                  <div className="mt-0.5 text-xs text-[var(--ug-text-muted)]">
                    Unverified or outdated listing — never treated as guaranteed stock.
                  </div>
                </div>
              </div>
            </Card>

            {/* Technical Compatibility & Resource Sharing */}
            <Card className="space-y-4">
              <div className="flex items-center justify-between">
                <Badge tone="info">COMPATIBILITY &amp; SHARING</Badge>
                <Layers className="h-5 w-5 text-sky-400" aria-hidden="true" />
              </div>
              <h3 className="font-display text-xl font-bold">
                Strict Match Separation
              </h3>
              <ul className="space-y-3 text-sm text-[var(--ug-text-muted)]">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ug-success)]" />
                  <span>
                    <strong className="text-[var(--ug-text)]">Exact Matches:</strong> Verified part
                    number, brand, and non-conflicting technical specs.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ug-warning)]" />
                  <span>
                    <strong className="text-[var(--ug-text)]">Potential Matches:</strong> Related
                    series or fuzzy matches flagged for confirmation.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ug-emergency)]" />
                  <span>
                    <strong className="text-[var(--ug-text)]">Alternative Parts:</strong> Clearly
                    marked as requiring technical verification before procurement.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Share2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ug-accent)]" />
                  <span>
                    <strong className="text-[var(--ug-text)]">Inter-Factory Sharing:</strong>{' '}
                    Surplus maintenance spares with explicit loan/return terms.
                  </span>
                </li>
              </ul>
            </Card>
          </div>
        </section>

        {/* 6. Emergency SOS & Supplier Network Preview */}
        <section className="border-b border-[var(--ug-border)] bg-[var(--ug-surface)] py-14">
          <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-2">
            <Card className="bg-[var(--ug-bg)] space-y-4">
              <Badge tone="emergency">EMERGENCY SOS WORKFLOW</Badge>
              <h3 className="font-display text-2xl font-bold">
                Validated Procurement State Machine
              </h3>
              <p className="text-sm text-[var(--ug-text-muted)]">
                Broadcast critical breakdowns to nearby matching suppliers, compare quotes, lock
                inventory atomically, and track delivery in real time over Socket.IO.
              </p>
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                {['OPEN', 'QUOTED', 'RESERVED', 'DISPATCHED', 'DELIVERED', 'CLOSED'].map(
                  (state, idx) => (
                    <span key={state} className="inline-flex items-center gap-2">
                      <span className="border border-[var(--ug-border)] bg-[var(--ug-surface)] px-2.5 py-1 text-[var(--ug-text)]">
                        {state}
                      </span>
                      {idx < 5 && <span className="text-[var(--ug-accent)]">→</span>}
                    </span>
                  )
                )}
              </div>
              <div className="pt-2">
                <Link to="/app/emergency/new">
                  <Button variant="emergency" size="sm">
                    Open Emergency SOS Console
                  </Button>
                </Link>
              </div>
            </Card>

            <Card className="bg-[var(--ug-bg)] space-y-4">
              <Badge tone="amber">REGIONAL SUPPLIER NETWORK</Badge>
              <h3 className="font-display text-2xl font-bold">
                Geospatial Supplier &amp; Surplus Discovery
              </h3>
              <p className="text-sm text-[var(--ug-text-muted)]">
                Explore verified industrial suppliers and participating factory warehouses across
                MIDC Hingna, MIHAN, Butibori MIDC, and Kalmeshwar using interactive Leaflet maps
                and list fallbacks.
              </p>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="border border-[var(--ug-border)] bg-[var(--ug-surface)] p-3">
                  <Factory className="mb-1.5 h-4 w-4 text-[var(--ug-accent)]" />
                  <div className="font-semibold">Factory Surplus Sharing</div>
                  <div className="text-[var(--ug-text-muted)]">
                    Borrow or transfer idle crib spares with owner approval.
                  </div>
                </div>
                <div className="border border-[var(--ug-border)] bg-[var(--ug-surface)] p-3">
                  <Activity className="mb-1.5 h-4 w-4 text-[var(--ug-success)]" />
                  <div className="font-semibold">Real-Time Socket Alerts</div>
                  <div className="text-[var(--ug-text-muted)]">
                    Organization-isolated room updates with REST recovery.
                  </div>
                </div>
              </div>
              <div className="pt-2">
                <Link to="/suppliers">
                  <Button variant="outline" size="sm">
                    Explore Supplier Map
                  </Button>
                </Link>
              </div>
            </Card>
          </div>
        </section>

        {/* 7. Interactive Downtime Impact Calculator */}
        <section id="calculator" className="border-b border-[var(--ug-border)] py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="mb-6 max-w-2xl">
              <Badge tone="amber">QUANTIFY OPERATIONAL RECOVERY</Badge>
              <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
                Interactive Downtime Cost &amp; Savings Estimator
              </h2>
            </div>
            <DowntimeCalculatorWidget />
          </div>
        </section>

        {/* 8. FAQ & Final CTA */}
        <section id="faq" className="border-b border-[var(--ug-border)] bg-[var(--ug-surface)] py-14">
          <div className="mx-auto max-w-4xl px-4 sm:px-6">
            <div className="text-center">
              <Badge tone="neutral">ENGINEERING FAQ</Badge>
              <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
                Architecture &amp; Reliability Answers
              </h2>
            </div>

            <div className="mt-8 space-y-2.5">
              {FAQ_ITEMS.map((item, idx) => {
                const open = openFaqIdx === idx;
                return (
                  <div
                    key={item.q}
                    className="border border-[var(--ug-border)] bg-[var(--ug-bg)]"
                  >
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setOpenFaqIdx(open ? -1 : idx)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-display text-sm font-semibold text-[var(--ug-text)] hover:text-[var(--ug-accent)] cursor-pointer"
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 transition-transform ${
                          open ? 'rotate-180 text-[var(--ug-accent)]' : ''
                        }`}
                      />
                    </button>
                    {open && (
                      <div className="border-t border-[var(--ug-border)] px-5 py-3.5 text-sm leading-relaxed text-[var(--ug-text-muted)]">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Final Call to Action */}
        <section className="py-14 ug-hazard-stripe">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <Card className="border-[var(--ug-accent)]/60 bg-[var(--ug-surface)] text-center sm:p-10">
              <Badge tone="amber">READY FOR PRODUCTION RECOVERY</Badge>
              <h2 className="mt-3 font-display text-3xl font-bold">
                Stop Calling Around for Missing Spare Parts.
              </h2>
              <p className="mx-auto mt-2 max-w-2xl text-sm text-[var(--ug-text-muted)]">
                Sign in as a Maintenance Engineer, Supplier, or Warehouse Manager to run live
                searches, CSV inventory imports, and atomic emergency reservations.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link to="/register">
                  <Button size="lg">Create Organization Account</Button>
                </Link>
                <Link to="/login">
                  <Button size="lg" variant="outline">
                    Sign In to Workspace
                  </Button>
                </Link>
              </div>
            </Card>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
