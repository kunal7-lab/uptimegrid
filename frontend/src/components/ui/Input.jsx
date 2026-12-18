import { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export function Input({
  label,
  error,
  hint,
  type = 'text',
  mono = false,
  className = '',
  inputClassName = '',
  id,
  ...props
}) {
  const autoId = useId();
  const inputId = id || autoId;
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === 'password';
  const resolvedType = isPassword && showPassword ? 'text' : type;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="text-xs font-medium uppercase tracking-wider text-[var(--ug-text-muted)]"
        >
          {label}
        </label>
      )}
      <div className="relative">
        <input
          id={inputId}
          type={resolvedType}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${inputId}-err` : hint ? `${inputId}-hint` : undefined}
          className={`w-full border bg-[var(--ug-bg)] px-3 py-2.5 text-sm text-[var(--ug-text)] placeholder:text-[var(--ug-text-muted)]/60 transition-colors focus:border-[var(--ug-accent)] focus:outline-none disabled:opacity-50 ${
            error ? 'border-[var(--ug-emergency)]' : 'border-[var(--ug-border)]'
          } ${mono ? 'font-mono' : ''} ${isPassword ? 'pr-10' : ''} ${inputClassName}`}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--ug-text-muted)] hover:text-[var(--ug-text)]"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>
      {error && (
        <p id={`${inputId}-err`} className="text-xs text-[var(--ug-emergency)]" role="alert">
          {error}
        </p>
      )}
      {!error && hint && (
        <p id={`${inputId}-hint`} className="text-xs text-[var(--ug-text-muted)]">
          {hint}
        </p>
      )}
    </div>
  );
}

export function Select({
  label,
  error,
  options = [],
  className = '',
  id,
  children,
  ...props
}) {
  const autoId = useId();
  const selectId = id || autoId;

  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      {label && (
        <label
          htmlFor={selectId}
          className="text-xs font-medium uppercase tracking-wider text-[var(--ug-text-muted)]"
        >
          {label}
        </label>
      )}
      <select
        id={selectId}
        aria-invalid={Boolean(error)}
        className={`w-full border bg-[var(--ug-bg)] px-3 py-2.5 text-sm text-[var(--ug-text)] transition-colors focus:border-[var(--ug-accent)] focus:outline-none disabled:opacity-50 ${
          error ? 'border-[var(--ug-emergency)]' : 'border-[var(--ug-border)]'
        }`}
        {...props}
      >
        {children ||
          options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
      </select>
      {error && (
        <p className="text-xs text-[var(--ug-emergency)]" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
