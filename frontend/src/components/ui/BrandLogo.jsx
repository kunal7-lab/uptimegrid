export function BrandLogo({ compact = false, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <span
        className="relative inline-flex h-9 w-9 items-center justify-center border border-[var(--ug-accent)] bg-[var(--ug-surface-elevated)]"
        aria-hidden="true"
      >
        <svg viewBox="0 0 36 36" className="h-6 w-6">
          <circle
            cx="18"
            cy="18"
            r="13"
            fill="none"
            stroke="var(--ug-accent)"
            strokeWidth="2.2"
          />
          <circle
            cx="18"
            cy="18"
            r="6"
            fill="none"
            stroke="var(--ug-text)"
            strokeWidth="2"
          />
          <circle cx="18" cy="8" r="1.8" fill="var(--ug-accent)" />
          <circle cx="26.6" cy="13" r="1.8" fill="var(--ug-accent)" />
          <circle cx="26.6" cy="23" r="1.8" fill="var(--ug-accent)" />
          <circle cx="18" cy="28" r="1.8" fill="var(--ug-accent)" />
          <circle cx="9.4" cy="23" r="1.8" fill="var(--ug-accent)" />
          <circle cx="9.4" cy="13" r="1.8" fill="var(--ug-accent)" />
        </svg>
      </span>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span className="font-display text-base font-bold tracking-wider text-[var(--ug-text)]">
            UPTIME<span className="text-[var(--ug-accent)]">GRID</span>
          </span>
          <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--ug-text-muted)]">
            RECOVERY NETWORK
          </span>
        </span>
      )}
    </span>
  );
}
