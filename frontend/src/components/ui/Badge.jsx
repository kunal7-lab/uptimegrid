const TONES = {
  neutral:
    'border-() bg-() text-()',
  amber:
    'border-()/40 bg-() text-()',
  success:
    'border-()/40 bg-() text-()',
  warning:
    'border-()/40 bg-() text-()',
  emergency:
    'border-()/40 bg-() text-()',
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
