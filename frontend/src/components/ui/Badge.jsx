const TONES = {
  neutral:
    'border-[var(--ug-border)] bg-[var(--ug-surface-elevated)] text-[var(--ug-text-muted)]',
  amber:
    'border-[var(--ug-accent)]/40 bg-[var(--ug-accent-soft)] text-[var(--ug-accent)]',
  success:
    'border-[var(--ug-success)]/40 bg-[var(--ug-success-soft)] text-[var(--ug-success)]',
  warning:
    'border-[var(--ug-warning)]/40 bg-[var(--ug-warning-soft)] text-[var(--ug-warning)]',
  emergency:
    'border-[var(--ug-emergency)]/40 bg-[var(--ug-emergency-soft)] text-[var(--ug-emergency)]',
  info:
    'border-sky-500/40 bg-sky-500/10 text-sky-400',
};

export function Badge({ children, tone = 'neutral', className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 border px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-wider ${
        TONES[tone] || TONES.neutral
      } ${className}`}
    >
      {children}
    </span>
  );
}
