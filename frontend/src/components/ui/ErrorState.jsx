import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from './Button';

export function ErrorState({
  title = 'Unable to load data',
  message = 'An error occurred while communicating with the backend.',
  onRetry,
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center border border-[var(--ug-emergency)]/40 bg-[var(--ug-emergency-soft)] px-6 py-10 text-center"
    >
      <AlertTriangle className="mb-3 h-8 w-8 text-[var(--ug-emergency)]" aria-hidden="true" />
      <h3 className="font-display text-base font-semibold text-[var(--ug-text)]">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-[var(--ug-text-muted)]">{message}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Retry
        </Button>
      )}
    </div>
  );
}
