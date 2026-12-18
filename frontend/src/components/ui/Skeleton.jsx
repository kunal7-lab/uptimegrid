export function Skeleton({ className = '' }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse bg-[var(--ug-surface-elevated)] ${className}`}
    />
  );
}

export function CardListSkeleton({ count = 3 }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="border border-[var(--ug-border)] bg-[var(--ug-surface)] p-5 space-y-3"
        >
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-6 w-3/4" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-9 w-1/2" />
        </div>
      ))}
    </div>
  );
}
