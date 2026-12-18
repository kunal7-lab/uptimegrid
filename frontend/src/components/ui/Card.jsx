export function Card({ children, className = '', padded = true, ...props }) {
  return (
    <div
      className={`border border-[var(--ug-border)] bg-[var(--ug-surface)] ${
        padded ? 'p-5' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, action, className = '' }) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 border-b border-[var(--ug-border)] pb-3.5 ${className}`}>
      <div>
        <h3 className="font-display text-base font-semibold text-[var(--ug-text)]">{title}</h3>
        {subtitle && (
          <p className="mt-0.5 text-xs text-[var(--ug-text-muted)]">{subtitle}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
