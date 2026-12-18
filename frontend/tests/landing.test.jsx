import { render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../src/context/ThemeContext';
import { LandingPage } from '../src/pages/LandingPage';
import { store } from '../src/store';
import { systemApi } from '../src/services/api';

describe('LandingPage', () => {
  it('renders UPTIMEGRID hero, exploded bearing visual, and downtime calculator', async () => {
    vi.spyOn(systemApi, 'getHealth').mockResolvedValue({ data: { status: 'ok' } });
    vi.spyOn(systemApi, 'getReady').mockResolvedValue({ data: { aiConfigured: false } });

    render(
      <Provider store={store}>
        <ThemeProvider>
          <MemoryRouter>
            <LandingPage />
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );

    expect(
      screen.getByRole('heading', { level: 1, name: /DOWNTIME\s+ENDS HERE\./i })
    ).toBeInTheDocument();
    expect(screen.getAllByText(/EVERY MINUTE MATTERS/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('img', { name: /ball bearing/i })).toBeInTheDocument();
    expect(screen.getByText(/Downtime Impact Estimator/i)).toBeInTheDocument();
    expect(await screen.findByText('Online')).toBeInTheDocument();
  });
});
