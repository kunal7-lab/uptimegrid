import { useState } from 'react';
import { useSelector } from 'react-redux';
import { Calculator, Info } from 'lucide-react';
import { analyticsApi } from '../../services/api';
import { formatINR } from '../../utils/formatters';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Input } from '../ui/Input';

function computeLocalEstimate(inputs) {
  const hourlyDowntimeCost = Math.max(0, Number(inputs.hourlyDowntimeCost) || 0);
  const baselineProcurementHours = Math.max(0, Number(inputs.baselineProcurementHours) || 0);
  const proposedProcurementHours = Math.max(0, Number(inputs.proposedProcurementHours) || 0);
  const elapsedDowntimeHours = Math.max(0, Number(inputs.elapsedDowntimeHours) || 0);
  const estimatedRepairHours = Math.max(0, Number(inputs.estimatedRepairHours) || 0);

  const estimatedTimeSavedHours = Number(
    Math.max(0, baselineProcurementHours - proposedProcurementHours).toFixed(2)
  );
  const estimatedFinancialLossAvoided = Number(
    (estimatedTimeSavedHours * hourlyDowntimeCost).toFixed(2)
  );
  const currentEstimatedDowntimeCost = Number(
    (elapsedDowntimeHours * hourlyDowntimeCost).toFixed(2)
  );

  return {
    isEstimate: true,
    metrics: {
      estimatedTimeSavedHours,
      estimatedFinancialLossAvoided,
      currentEstimatedDowntimeCost,
      projectedBaselineTotalHours: Number(
        (elapsedDowntimeHours + baselineProcurementHours + estimatedRepairHours).toFixed(2)
      ),
      projectedProposedTotalHours: Number(
        (elapsedDowntimeHours + proposedProcurementHours + estimatedRepairHours).toFixed(2)
      ),
    },
    source: 'formula_preview',
  };
}

export function DowntimeCalculatorWidget({ compact = false }) {
  const { isAuthenticated } = useSelector((state) => state.auth);
  const [inputs, setInputs] = useState({
    hourlyDowntimeCost: 45000,
    baselineProcurementHours: 24,
    proposedProcurementHours: 3,
    elapsedDowntimeHours: 1.5,
    estimatedRepairHours: 2,
  });
  const [result, setResult] = useState(() => computeLocalEstimate({
    hourlyDowntimeCost: 45000,
    baselineProcurementHours: 24,
    proposedProcurementHours: 3,
    elapsedDowntimeHours: 1.5,
    estimatedRepairHours: 2,
  }));
  const [loading, setLoading] = useState(false);

  const handleChange = (field) => (e) => {
    const next = { ...inputs, [field]: e.target.value };
    setInputs(next);
    setResult(computeLocalEstimate(next));
  };

  const handleVerifyWithBackend = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      setResult(computeLocalEstimate(inputs));
      return;
    }
    setLoading(true);
    try {
      const { data } = await analyticsApi.calculateDowntime({
        hourlyDowntimeCost: Number(inputs.hourlyDowntimeCost),
        baselineProcurementHours: Number(inputs.baselineProcurementHours),
        proposedProcurementHours: Number(inputs.proposedProcurementHours),
        elapsedDowntimeHours: Number(inputs.elapsedDowntimeHours),
        estimatedRepairHours: Number(inputs.estimatedRepairHours),
        currency: 'INR',
      });
      setResult({ ...data, source: 'backend_api' });
    } catch {
      setResult(computeLocalEstimate(inputs));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="border-[var(--ug-border-strong)]">
      <form onSubmit={handleVerifyWithBackend} className="grid gap-6 lg:grid-cols-12">
        <div className={`space-y-4 ${compact ? 'lg:col-span-7' : 'lg:col-span-7'}`}>
          <div className="flex items-center gap-2">
            <Calculator className="h-5 w-5 text-[var(--ug-accent)]" aria-hidden="true" />
            <h3 className="font-display text-lg font-bold text-[var(--ug-text)]">
              Downtime Impact Estimator
            </h3>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Hourly Downtime Cost (INR/hr)"
              type="number"
              min="0"
              step="100"
              mono
              value={inputs.hourlyDowntimeCost}
              onChange={handleChange('hourlyDowntimeCost')}
            />
            <Input
              label="Baseline Procurement (Hours)"
              type="number"
              min="0"
              step="0.5"
              mono
              value={inputs.baselineProcurementHours}
              onChange={handleChange('baselineProcurementHours')}
            />
            <Input
              label="Proposed Recovery Time (Hours)"
              type="number"
              min="0"
              step="0.5"
              mono
              value={inputs.proposedProcurementHours}
              onChange={handleChange('proposedProcurementHours')}
            />
            <Input
              label="Elapsed Downtime (Hours)"
              type="number"
              min="0"
              step="0.5"
              mono
              value={inputs.elapsedDowntimeHours}
              onChange={handleChange('elapsedDowntimeHours')}
            />
            <Input
              label="Estimated Repair Duration (Hours)"
              type="number"
              min="0"
              step="0.5"
              mono
              value={inputs.estimatedRepairHours}
              onChange={handleChange('estimatedRepairHours')}
            />
          </div>

          {isAuthenticated && (
            <Button type="submit" size="sm" variant="outline" loading={loading}>
              Recalculate via Backend API
            </Button>
          )}
        </div>

        <div className="flex flex-col justify-between border border-[var(--ug-border)] bg-[var(--ug-bg)] p-5 lg:col-span-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--ug-border)] pb-2">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--ug-text-muted)]">
                ESTIMATED IMPACT OUTPUT
              </span>
              <span className="font-mono text-[10px] uppercase text-[var(--ug-accent)]">
                {result.source === 'backend_api' ? 'Backend Verified' : 'Deterministic Preview'}
              </span>
            </div>

            <div>
              <div className="text-xs text-[var(--ug-text-muted)]">Estimated Time Saved</div>
              <div className="font-mono text-2xl font-bold text-[var(--ug-accent)]">
                {result.metrics.estimatedTimeSavedHours} hrs
              </div>
            </div>

            <div>
              <div className="text-xs text-[var(--ug-text-muted)]">
                Estimated Financial Loss Avoided
              </div>
              <div className="font-mono text-2xl font-bold text-[var(--ug-success)]">
                {formatINR(result.metrics.estimatedFinancialLossAvoided)}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-[var(--ug-border)] pt-3">
              <div>
                <div className="text-[11px] text-[var(--ug-text-muted)]">
                  Current Downtime Cost
                </div>
                <div className="font-mono text-sm font-semibold text-[var(--ug-emergency)]">
                  {formatINR(result.metrics.currentEstimatedDowntimeCost)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--ug-text-muted)]">
                  Total Outage Window
                </div>
                <div className="font-mono text-sm font-semibold text-[var(--ug-text)]">
                  {result.metrics.projectedProposedTotalHours}h vs{' '}
                  {result.metrics.projectedBaselineTotalHours}h
                </div>
              </div>
            </div>
          </div>

          <p className="mt-4 flex items-start gap-2 border-t border-[var(--ug-border)] pt-3 text-[11px] leading-relaxed text-[var(--ug-text-muted)]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--ug-accent)]" aria-hidden="true" />
            <span>
              Estimate only — computed from user-supplied downtime rates and procurement assumptions:
              max(0, baseline − proposed) × hourly rate. Not actual measured financial savings.
            </span>
          </p>
        </div>
      </form>
    </Card>
  );
}
