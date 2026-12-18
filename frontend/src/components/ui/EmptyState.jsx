import { PackageOpen } from 'lucide-react';
import { Button } from './Button';

export function EmptyState({
  icon: Icon = PackageOpen,
  title = 'No records found',
  description = 'Try adjusting your filters or create a new entry.',
  actionLabel,
  onAction,
}) {
  return (
    <div className="flex flex-col items-center justify-center border border-dashed border-(--ug-border) bg-(--ug-surface) px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center border border-(--ug-border) bg-(--ug-surface-elevated) text-(--ug-accent)">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="font-display text-base font-semibold text-(--ug-text)">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-(--ug-text-muted)">{description}</p>
      {actionLabel && onAction && (
        <Button className="mt-5" size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}
