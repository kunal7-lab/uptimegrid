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
    <div className="space-y-3 border border-() bg-() p-3.5 text-xs">
      <div className="flex items-center justify-between border-b border-() pb-2">
        <span className="font-mono uppercase tracking-wider text-()">
          Recovery Priority Score (Heuristic)
        </span>
        <span className="font-mono text-base font-bold text-()">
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
                <span className="text-()">
                  {label} <span className="font-mono opacity-75">({weight})</span>
                </span>
                <span className="font-mono font-semibold text-()">
                  {rawVal.toFixed(2)}
                </span>
              </div>
              <div className="h-1.5 w-full bg-()">
                <div className="h-full bg-()" style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {item.matchEvidence?.length > 0 && (
        <div className="space-y-1 border-t border-() pt-2">
          <div className="font-mono text-[10px] uppercase text-()">
            Match Evidence
          </div>
          {item.matchEvidence.map((ev) => (
            <div key={ev} className="flex items-start gap-1.5 text-[11px] text-()">
              <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0" />
              <span>{ev}</span>
            </div>
          ))}
        </div>
      )}

      {item.specConflicts?.length > 0 && (
        <div className="space-y-1 border-t border-() pt-2">
          <div className="font-mono text-[10px] uppercase text-()">
            Compatibility Warnings
          </div>
          {item.specConflicts.map((warn) => (
            <div key={warn} className="flex items-start gap-1.5 text-[11px] text-()">
              <AlertCircle className="mt-0.5 h-3 w-3 shrink-0" />
              <span>{warn}</span>
            </div>
          ))}
        </div>
      )}

      {item.missingInformation?.length > 0 && (
        <div className="space-y-1 border-t border-() pt-2">
          <div className="font-mono text-[10px] uppercase text-()">
            Missing / Unverified Inputs
          </div>
          {item.missingInformation.map((info) => (
            <div key={info} className="flex items-start gap-1.5 text-[11px] text-()">
              <Info className="mt-0.5 h-3 w-3 shrink-0 text-()" />
              <span>{info}</span>
            </div>
          ))}
        </div>
      )}

      <div className="border-t border-() pt-2 text-[10px] text-()">
        {item.deliveryAssumptions?.basedOn ||
          'Delivery estimates reflect supplier-declared dispatch readiness; live traffic is not modeled.'}
      </div>
    </div>
  );
}

export function ComparisonMatrix({ items = [], onRemove }) {
  if (items.length === 0) return null;

  return (
    <div className="overflow-x-auto border border-() bg-()">
      <table className="w-full min-w-170 text-left text-xs">
        <thead className="border-b border-() bg-() font-mono uppercase text-()">
          <tr>
            <th className="p-3">Metric</th>
            {items.map((item) => (
              <th key={item.inventoryId} className="p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-()">{item.supplierName}</span>
                  <button
                    type="button"
                    onClick={() => onRemove(item.inventoryId)}
                    className="text-[10px] text-() hover:underline cursor-pointer"
                  >
                    Remove
                  </button>
                </div>
                <div className="font-mono text-[10px] text-()">{item.partNumber}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-()">
          <tr>
            <td className="p-3 font-medium text-()">Recovery Score</td>
            {items.map((item) => (
              <td key={item.inventoryId} className="p-3 font-mono font-bold text-()">
                {item.recoveryScore} / 100
              </td>
            ))}
          </tr>
          <tr>
            <td className="p-3 font-medium text-()">Match Tier</td>
            {items.map((item) => (
              <td key={item.inventoryId} className="p-3 font-mono">
                {item.matchTier}
              </td>
            ))}
          </tr>
          <tr>
            <td className="p-3 font-medium text-()">Available Qty</td>
            {items.map((item) => (
              <td key={item.inventoryId} className="p-3 font-mono">
                {item.availableQuantity} units
              </td>
            ))}
          </tr>
          <tr>
            <td className="p-3 font-medium text-()">Unit Price</td>
            {items.map((item) => (
              <td key={item.inventoryId} className="p-3 font-mono">
                {formatINR(item.unitPrice)}
              </td>
            ))}
          </tr>
          <tr>
            <td className="p-3 font-medium text-()">Declared Dispatch</td>
            {items.map((item) => (
              <td key={item.inventoryId} className="p-3 font-mono">
                ~{item.estimatedDispatchHours}h
              </td>
            ))}
          </tr>
          <tr>
            <td className="p-3 font-medium text-()">Straight-Line Distance</td>
            {items.map((item) => (
              <td key={item.inventoryId} className="p-3 font-mono">
                {item.straightLineDistanceKm !== null ? `${item.straightLineDistanceKm} km` : 'N/A'}
              </td>
            ))}
          </tr>
          <tr>
            <td className="p-3 font-medium text-()">Stock Confidence</td>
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
