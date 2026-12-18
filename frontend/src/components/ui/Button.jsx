import { Loader2 } from 'lucide-react';

const VARIANTS = {
  primary:
    'bg-() text-() border border-() hover:brightness-105',
  secondary:
    'bg-() text-() border border-() hover:border-()',
  outline:
    'bg-transparent text-() border border-() hover:border-() hover:text-()',
  ghost:
    'bg-transparent text-() border border-transparent hover:bg-() hover:text-()',
  emergency:
    'bg-() text-white border border-() hover:brightness-110',
  success:
    'bg-() text-white border border-() hover:brightness-110',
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
