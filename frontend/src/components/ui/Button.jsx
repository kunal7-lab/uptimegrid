import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-(--ug-accent) text-(--ug-accent-ink) border border-(--ug-accent) hover:brightness-105',
  secondary:
    'bg-(--ug-surface-elevated) text-(--ug-text) border border-(--ug-border) hover:border-(--ug-accent)',
  outline:
    'bg-transparent text-(--ug-text) border border-(--ug-border-strong) hover:border-(--ug-accent) hover:text-(--ug-accent)',
  ghost:
    'bg-transparent text-(--ug-text-muted) border border-transparent hover:bg-(--ug-surface-elevated) hover:text-(--ug-text)',
  emergency:
    'bg-(--ug-emergency) text-white border border-(--ug-emergency) hover:brightness-110',
  success:
    'bg-(--ug-success) text-white border border-(--ug-success) hover:brightness-110',
};

const SIZES = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-12 px-6 text-sm gap-2.5',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  type = 'button',
  className = '',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-display font-semibold tracking-wide transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
        VARIANTS[variant] || VARIANTS.primary
      } ${SIZES[size] || SIZES.md} ${className}`}
      {...props}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}
