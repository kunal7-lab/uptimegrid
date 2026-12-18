import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RefreshCw } from 'lucide-react';
import { DowntimeCalculatorWidget } from '../../components/common/DowntimeCalculatorWidget';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Input } from '../../components/ui/Input';
import { CardListSkeleton } from '../../components/ui/Skeleton';
import { analyticsApi } from '../../services/api';
import { formatINR } from '../../utils/formatters';

export function AnalyticsPage() {
  const [dateRange, setDateRange] = useState({ from: '', to: '' });
  const [overview, setOverview] = useState(null);
  const [suppliersData, setSuppliersData] = useState(null);
  const [inventoryData, setInventoryData] = useState(null);
  const [downtimeData, setDowntimeData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadAnalytics = useCallback(
    async (signal) => {
      await Promise.resolve();
      if (signal?.aborted) return;
      setLoading(true);
      setError(null);
      try {
        const params = {
          ...(dateRange.from ? { from: new Date(dateRange.from).toISOString() } : {}),
          ...(dateRange.to ? { to: new Date(dateRange.to).toISOString() } : {}),
        };
        const [ov, sup, inv, dt] = await Promise.all([
          analyticsApi.getOverview(params, signal),
          analyticsApi.getSuppliers(params, signal),
          analyticsApi.getInventory(signal),
          analyticsApi.getDowntime(params, signal),
        ]);
        setOverview(ov.data);
        setSuppliersData(sup.data);
        setInventoryData(inv.data);
        setDowntimeData(dt.data);
      } catch (err) {
        if (!err.isCanceled) setError(err.message || 'Failed to load analytics');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [dateRange]
  );

  useEffect(() => {
    const controller = new AbortController();
    Promise.resolve().then(() => loadAnalytics(controller.signal));
    return () => controller.abort();
  }, [loadAnalytics]);

  const categoryChartData = (inventoryData?.byCategory || []).map((row) => ({
    category: row._id || 'UNKNOWN',
    availableUnits: row.availableUnits || 0,
    totalUnits: row.totalUnits || 0,
  }));

  const downtimeChartData = (downtimeData?.byUrgency || []).map((row) => ({
    urgency: row._id || 'UNKNOWN',
    hoursSaved: Number((row.estimatedTimeSavedHours || 0).toFixed(2)),
    requests: row.requestCount || 0,
  }));

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Badge tone="amber">DATABASE-DRIVEN OPERATIONAL ANALYTICS</Badge>
          <h1 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
            Recovery Analytics &amp; Downtime Impact
          </h1>
          <p className="mt-1 text-sm text-(--ug-text-muted)">
            Aggregated directly from MongoDB inventory, emergency request, supplier response, and
            reservation collections.
          </p>
        </div>

        <Button size="sm" variant="outline" onClick={() => loadAnalytics()}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      </div>

      <Card className="grid gap-3 sm:grid-cols-3">
        <Input
          label="From Date"
          type="date"
          value={dateRange.from}
          onChange={(e) => setDateRange({ ...dateRange, from: e.target.value })}
        />
        <Input
          label="To Date"
          type="date"
          value={dateRange.to}
          onChange={(e) => setDateRange({ ...dateRange, to: e.target.value })}
        />
        <div className="flex items-end">
          <Button
            variant="ghost"
            className="w-full"
            onClick={() => setDateRange({ from: '', to: '' })}
          >
            Clear Date Range
          </Button>
        </div>
      </Card>

      {loading ? (
        <CardListSkeleton count={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => loadAnalytics()} />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <div className="font-mono text-[11px] uppercase text-(--ug-text-muted)">
                Available Inventory Units
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-(--ug-text)">
                {overview?.inventory?.availableUnits ?? 0}
              </div>
              <div className="mt-1 text-xs text-(--ug-text-muted)">
                Across {overview?.inventory?.totalInventoryRecords ?? 0} listings (
                {overview?.inventory?.lowStockCount ?? 0} low stock)
              </div>
            </Card>
            <Card>
              <div className="font-mono text-[11px] uppercase text-(--ug-text-muted)">
                Emergency Requests
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-(--ug-accent)">
                {overview?.emergencyRequests?.activeRequests ?? 0} Active
              </div>
              <div className="mt-1 text-xs text-(--ug-text-muted)">
                {overview?.emergencyRequests?.fulfilledRequests ?? 0} fulfilled •{' '}
                {overview?.emergencyRequests?.cancelledRequests ?? 0} cancelled
              </div>
            </Card>
            <Card>
              <div className="font-mono text-[11px] uppercase text-(--ug-text-muted)">
                Avg Supplier Response
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-(--ug-text)">
                {overview?.emergencyRequests?.averageSupplierResponseMinutes !== null &&
                overview?.emergencyRequests?.averageSupplierResponseMinutes !== undefined
                  ? `${overview.emergencyRequests.averageSupplierResponseMinutes}m`
                  : 'N/A'}
              </div>
              <div className="mt-1 text-xs text-(--ug-text-muted)">
                {overview?.emergencyRequests?.totalSupplierResponses ?? 0} total quotations
              </div>
            </Card>
            <Card>
              <div className="font-mono text-[11px] uppercase text-(--ug-text-muted)">
                Est. Financial Loss Avoided
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-(--ug-success)">
                {formatINR(downtimeData?.totals?.estimatedFinancialLossAvoided ?? 0)}
              </div>
              <div className="mt-1 text-xs text-(--ug-text-muted)">
                Estimate ({downtimeData?.totals?.estimatedTimeSavedHours ?? 0}h saved)
              </div>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader
                title="Inventory Availability by Category"
                subtitle="Available vs total on-hand units"
              />
              <div className="mt-4 h-72">
                {categoryChartData.length === 0 ? (
                  <EmptyState title="No category inventory metrics yet" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={categoryChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--ug-border)" />
                      <XAxis dataKey="category" stroke="var(--ug-text-muted)" fontSize={11} />
                      <YAxis stroke="var(--ug-text-muted)" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--ug-surface)',
                          borderColor: 'var(--ug-border)',
                          color: 'var(--ug-text)',
                        }}
                      />
                      <Bar dataKey="availableUnits" name="Available Units" fill="#FFC400" />
                      <Bar dataKey="totalUnits" name="Total Units" fill="#64748B" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>

            <Card>
              <CardHeader
                title="Estimated Downtime Avoided by Urgency"
                subtitle="Heuristic estimate derived from baseline vs proposed procurement hours"
              />
              <div className="mt-4 h-72">
                {downtimeChartData.length === 0 ? (
                  <EmptyState title="No fulfilled downtime records in selected range" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={downtimeChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--ug-border)" />
                      <XAxis dataKey="urgency" stroke="var(--ug-text-muted)" fontSize={11} />
                      <YAxis stroke="var(--ug-text-muted)" fontSize={11} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--ug-surface)',
                          borderColor: 'var(--ug-border)',
                          color: 'var(--ug-text)',
                        }}
                      />
                      <Bar dataKey="hoursSaved" name="Est. Hours Saved" fill="#22C55E" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader
              title="Supplier Performance Breakdown"
              subtitle="Computed from SupplierResponse records"
            />
            <div className="mt-4 overflow-x-auto">
              {(suppliersData?.supplierPerformance || []).length === 0 ? (
                <EmptyState title="No supplier quotation history available yet" />
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-(--ug-border) bg-(--ug-surface-elevated) font-mono uppercase text-(--ug-text-muted)">
                    <tr>
                      <th className="p-3">Supplier</th>
                      <th className="p-3">Verification</th>
                      <th className="p-3">Quotes</th>
                      <th className="p-3">Accepted</th>
                      <th className="p-3">Acceptance Rate</th>
                      <th className="p-3">Avg Dispatch</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-(--ug-border)">
                    {suppliersData.supplierPerformance.map((row) => (
                      <tr key={row.supplierOrgId}>
                        <td className="p-3 font-semibold">{row.displayName || 'Organization'}</td>
                        <td className="p-3 font-mono">{row.verificationStatus || 'UNVERIFIED'}</td>
                        <td className="p-3 font-mono">{row.totalQuotes}</td>
                        <td className="p-3 font-mono">{row.acceptedQuotes}</td>
                        <td className="p-3 font-mono">{row.acceptanceRate}%</td>
                        <td className="p-3 font-mono">~{row.avgQuotedDispatchHours}h</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </Card>
        </>
      )}

      <DowntimeCalculatorWidget />
    </div>
  );
}
