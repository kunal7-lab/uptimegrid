import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { formatINR } from '../../utils/formatters';

const SCORE_BARS = [
  { key: 'T', label: 'Technical Match', weight: '40%' },
  { key: 'A', label: 'Stock Availability', weight: '25%' },
  { key: 'E', label: 'Delivery Priority', weight: '20%' },
  { key: 'D', label: 'Haversine Proximity', weight: '10%' },
  { key: 'V', label: 'Supplier Verification', weight: '5%' },
];

export function RecoveryScorePanel({ item }) {
  const breakdown = item?.scoreBreakdown || {};

  return (
    <div className="space-y-3 border border-[var(--ug-border)] bg-[var(--ug-bg)] p-3.5 text-xs">
      <div className="flex items-center justify-between border-b border-[var(--ug-border)] pb-2">
        <span className="font-mono uppercase tracking-wider text-[var(--ug-text-muted)]">
          Recovery Priority Score (Heuristic)
        </span>
        <span className="font-mono text-base font-bold text-[var(--ug-accent)]">
          {item.recoveryScore ?? '—'} / 100
        </span>
      </div>

      <div className="space-y-2">
        {SCORE_BARS.map(({ key, label, weight }) => {
          const rawVal = Number(breakdown[key] ?? 0);
          const pct = Math.max(0, Math.min(100, Math.round(rawVal * 100)));
          return (
            <div key={key} className="space-y-1">
              <div className="flex justify-between text-[11px]">
                <span className="text-[var(--ug-text-muted)]">
                  {label} <span className="font-mono opacity-75">({weight})</span>
                </span>
                <span className="font-mono font-semibold text-[var(--ug-text)]">
                  {rawVal.toFixed(2)}
                </span>
              </div>
              <div className="h-1.5 w-full bg-[var(--ug-surface-elevated)]">
                <div className="h-full bg-[var(--ug-accent)]" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {item.matchEvidence?.length > 0 && (
        <div className="space-y-1 border-t border-[var(--ug-border)] pt-2">
          <div className="font-mono text-[10px] uppercase text-[var(--ug-text-muted)]">
            Match Evidence
          </div>
          {item.matchEvidence.map((ev) => (
            <div key={ev} className="flex items-start gap-1.5 text-[11px] text-[var(--ug-success)]">
              <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" />
              <span>{ev}</span>
            </div>
          ))}
        </div>
      )}

      {item.specConflicts?.length > 0 && (
        <div className="space-y-1 border-t border-[var(--ug-border)] pt-2">
          <div className="font-mono text-[10px] uppercase text-[var(--ug-emergency)]">
            Compatibility Warnings
          </div>
          {item.specConflicts.map((warn) => (
            <div key={warn} className="flex items-start gap-1.5 text-[11px] text-[var(--ug-emergency)]">
              <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
              <span>{warn}</span>
            </div>
          ))}
        </div>
      )}

      {item.missingInformation?.length > 0 && (
        <div className="space-y-1 border-t border-[var(--ug-border)] pt-2">
          <div className="font-mono text-[10px] uppercase text-[var(--ug-text-muted)]">
            Missing / Unverified Inputs
          </div>
          {item.missingInformation.map((info) => (
            <div key={info} className="flex items-start gap-1.5 text-[11px] text-[var(--ug-text-muted)]">
              <Info className="mt-0.5 h-3 w-3 shrink-0 text-[var(--ug-warning)]" />
              <span>{info}</span>
            </div>
          ))}
        </div>
      )}

      <div className="border-t border-[var(--ug-border)] pt-2 text-[10px] text-[var(--ug-text-muted)]">
        {item.deliveryAssumptions?.basedOn ||
          'Delivery estimates reflect supplier-declared dispatch readiness; live traffic is not modeled.'}
      </div>
    </div>
  );
}

export function ComparisonMatrix({ items = [], onRemove }) {
  if (items.length === 0) return null;

  return (
    <div className="overflow-x-auto border border-[var(--ug-border-strong)] bg-[var(--ug-surface)]">
      <table className="w-full min-w-[680px] text-left text-xs">
        <thead className="border-b border-[var(--ug-border)] bg-[var(--ug-surface-elevated)] font-mono uppercase text-[var(--ug-text-muted)]">
          <tr>
            <th className="p-3">Metric</th>
            {items.map((item) => (
              <th key={item.inventoryId} className="p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--ug-text)]">{item.supplierName}</span>
                  <button
                    type="button"
                    onClick={() => onRemove(item.inventoryId)}
                    className="text-[10px] text-[var(--ug-emergency)] hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
                <div className="font-mono text-[10px] text-[var(--ug-accent)]">{item.partNumber}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--ug-border)]">
          <tr>
            <td className="p-3 font-medium text-[var(--ug-text-muted)]">Recovery Score</td>
            {items.map((item) => (
              <td key={item.inventoryId} className="p-3 font-mono font-bold text-[var(--ug-accent)]">
                {item.recoveryScore} / 100
              </td>
            ))}
          </tr>
          <tr>
            <td className="p-3 font-medium text-[var(--ug-text-muted)]">Match Tier</td>
            {items.map((item) => (
              <td key={item.inventoryId} className="p-3 font-mono">
                {item.matchTier}
              </td>
            ))}
          </tr>
          <tr>
            <td className="p-3 font-medium text-[var(--ug-text-muted)]">Available Qty</td>
            {items.map((item) => (
              <td key={item.inventoryId} className="p-3 font-mono">
                {item.availableQuantity} units
              </td>
            ))}
          </tr>
          <tr>
            <td className="p-3 font-medium text-[var(--ug-text-muted)]">Unit Price</td>
            {items.map((item) => (
              <td key={item.inventoryId} className="p-3 font-mono">
                {formatINR(item.unitPrice)}
              </td>
            ))}
          </tr>
          <tr>
            <td className="p-3 font-medium text-[var(--ug-text-muted)]">Declared Dispatch</td>
            {items.map((item) => (
              <td key={item.inventoryId} className="p-3 font-mono">
                ~{item.estimatedDispatchHours}h
              </td>
            ))}
          </tr>
          <tr>
            <td className="p-3 font-medium text-[var(--ug-text-muted)]">Straight-Line Distance</td>
            {items.map((item) => (
              <td key={item.inventoryId} className="p-3 font-mono">
                {item.straightLineDistanceKm !== null ? `${item.straightLineDistanceKm} km` : 'N/A'}
              </td>
            ))}
          </tr>
          <tr>
            <td className="p-3 font-medium text-[var(--ug-text-muted)]">Stock Confidence</td>
            {items.map((item) => (
              <td key={item.inventoryId} className="p-3">
                {item.stockConfidence?.label || 'Unknown'} ({item.stockConfidence?.score ?? 0}/100)
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
