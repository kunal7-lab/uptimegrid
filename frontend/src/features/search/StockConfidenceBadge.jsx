import { AlertTriangle, CheckCircle2, Clock, HelpCircle } from 'lucide-react';
import { STOCK_CONFIDENCE_LABELS } from '../../constants';
import { formatDateTime, formatRelativeTime } from '../../utils/formatters';

export function StockConfidenceBadge({
  stockConfidence,
  lastStockConfirmedAt,
  showDetails = false,
}) {
  const label = stockConfidence?.label || 'Unknown availability';
  const score = stockConfidence?.score;

  let toneClasses = 'border-[var(--ug-border)] bg-[var(--ug-surface-elevated)] text-[var(--ug-text-muted)]';
  let Icon = HelpCircle;

  if (label === STOCK_CONFIDENCE_LABELS.RECENTLY_CONFIRMED) {
    toneClasses = 'border-[var(--ug-success)]/40 bg-[var(--ug-success-soft)] text-[var(--ug-success)]';
    Icon = CheckCircle2;
  } else if (label === STOCK_CONFIDENCE_LABELS.CONFIRMATION_RECOMMENDED) {
    toneClasses = 'border-[var(--ug-warning)]/40 bg-[var(--ug-warning-soft)] text-[var(--ug-warning)]';
    Icon = Clock;
  } else if (label === STOCK_CONFIDENCE_LABELS.STALE_INVENTORY) {
    toneClasses = 'border-[var(--ug-emergency)]/40 bg-[var(--ug-emergency-soft)] text-[var(--ug-emergency)]';
    Icon = AlertTriangle;
  }

  const confirmedTimestamp = lastStockConfirmedAt || null;

  return (
    <div className="space-y-1">
      <span
        title={
          stockConfidence?.disclaimer ||
          'Heuristic stock freshness indicator, not a statistical probability.'
        }
        className={`inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[11px] font-medium ${toneClasses}`}
      >
        <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
        {Number.isFinite(score) && <span className="opacity-80">({score}/100)</span>}
      </span>

      {showDetails && (
        <div className="text-[11px] text-[var(--ug-text-muted)] space-y-0.5">
          <div>
            Last confirmed:{' '}
            <span className="font-mono text-[var(--ug-text)]">
              {confirmedTimestamp ? `${formatRelativeTime(confirmedTimestamp)} (${formatDateTime(confirmedTimestamp)})` : 'Not recorded'}
            </span>
          </div>
          {stockConfidence?.disclaimer && (
            <div className="text-[10px] leading-snug">{stockConfidence.disclaimer}</div>
          )}
        </div>
      )}
    </div>
  );
}
