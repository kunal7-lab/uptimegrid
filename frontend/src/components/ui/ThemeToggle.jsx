import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

export function ThemeToggle({ showModeOptions = false, className = '' }) {
  const { mode, resolvedTheme, setThemeMode, toggleTheme } = useTheme();

  if (showModeOptions) {
    const options = [
      { id: 'dark', label: 'Dark', Icon: Moon },
      { id: 'light', label: 'Light', Icon: Sun },
      { id: 'system', label: 'System', Icon: Monitor },
    ];
    return (
      <div
        role="group"
        aria-label="Theme mode"
        className={`inline-flex items-center border border-[var(--ug-border)] bg-[var(--ug-surface)] p-0.5 ${className}`}
      >
        {options.map(({ id, label, Icon }) => {
          const active = mode === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setThemeMode(id)}
              aria-pressed={active}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'bg-[var(--ug-accent)] text-[var(--ug-accent-ink)]'
                  : 'text-[var(--ug-text-muted)] hover:text-[var(--ug-text)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`}
      title={`Theme: ${mode} (${resolvedTheme})`}
      className={`inline-flex h-9 w-9 items-center justify-center border border-[var(--ug-border)] bg-[var(--ug-surface)] text-[var(--ug-text)] transition-colors hover:border-[var(--ug-accent)] hover:text-[var(--ug-accent)] ${className}`}
    >
      {resolvedTheme === 'dark' ? (
        <Sun className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}
