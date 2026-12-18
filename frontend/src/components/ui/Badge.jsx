const TONES = {
  neutral:
    'border-(--ug-border) bg-(--ug-surface-elevated) text-(--ug-text-muted)',
  amber:
    'border-(--ug-accent)/40 bg-(--ug-accent-soft) text-(--ug-accent)',
  success:
    'border-(--ug-success)/40 bg-(--ug-success-soft) text-(--ug-success)',
  warning:
    'border-(--ug-warning)/40 bg-(--ug-warning-soft) text-(--ug-warning)',
  emergency:
    'border-(--ug-emergency)/40 bg-(--ug-emergency-soft) text-(--ug-emergency)',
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
