import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ThemeToggle } from '../src/components/ui/ThemeToggle';
import { ThemeProvider } from '../src/context/ThemeContext';
import { normalizeApiError } from '../src/services/apiClient';

describe('Theme system & API error normalization', () => {
  it('defaults to dark mode and toggles cleanly between dark, light, and system', async () => {
    localStorage.clear();
    const user = userEvent.setup();

    render(
      <ThemeProvider>
        <ThemeToggle showModeOptions />
      </ThemeProvider>
    );

    expect(document.documentElement.classList.contains('dark')).toBe(true);

    await user.click(screen.getByRole('button', { name: /light/i }));
    expect(document.documentElement.classList.contains('light')).toBe(true);
    expect(localStorage.getItem('ug_theme_mode')).toBe('light');

    await user.click(screen.getByRole('button', { name: /dark/i }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(localStorage.getItem('ug_theme_mode')).toBe('dark');
  });

  it('normalizes backend error responses cleanly', () => {
    const normalized = normalizeApiError({
      response: {
        status: 409,
        data: {
          success: false,
          error: {
            code: 'INSUFFICIENT_STOCK',
            message: 'Insufficient available stock',
            details: [],
          },
        },
      },
    });

    expect(normalized.status).toBe(409);
    expect(normalized.code).toBe('INSUFFICIENT_STOCK');
    expect(normalized.message).toBe('Insufficient available stock');
  });
});
