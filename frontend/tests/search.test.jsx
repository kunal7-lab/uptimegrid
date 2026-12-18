import { configureStore } from '@reduxjs/toolkit';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { STOCK_CONFIDENCE_LABELS } from '../src/constants';
import { ThemeProvider } from '../src/context/ThemeContext';
import { SearchPage } from '../src/features/search/SearchPage';
import { searchApi } from '../src/services/api';
import authReducer from '../src/store/authSlice';
import notificationsReducer from '../src/store/notificationsSlice';
import searchReducer from '../src/store/searchSlice';

function makeStore() {
  return configureStore({
    reducer: {
      auth: authReducer,
      notifications: notificationsReducer,
      search: searchReducer,
    },
  });
}

describe('SearchPage & Explainable Recovery Ranking', () => {
  it('renders separated exact, potential, and alternative buckets with score explanations', async () => {
    const user = userEvent.setup();

    vi.spyOn(searchApi, 'searchParts').mockResolvedValue({
      data: {
        extractedRequirements: {
          partNumber: 'SKF-6205-2Z',
          manufacturer: 'SKF',
          quantity: 2,
          extractionSource: 'deterministic_fallback',
          fallbackUsed: true,
          warnings: [],
        },
        buckets: {
          exactMatches: [
            {
              inventoryId: 'inv-1',
              sparePartId: 'part-1',
              partName: 'Deep Groove Ball Bearing 6205-2Z',
              partNumber: 'SKF-6205-2Z',
              manufacturer: 'SKF',
              category: 'BEARINGS',
              condition: 'NEW',
              supplierName: 'Apex Bearings MIDC',
              supplierVerificationStatus: 'VERIFIED',
              availableQuantity: 10,
              totalQuantity: 10,
              unitPrice: 485,
              estimatedDispatchHours: 1.5,
              straightLineDistanceKm: 2.1,
              matchTier: 'EXACT',
              requiresTechnicalVerification: false,
              recoveryScore: 94.5,
              scoreBreakdown: { T: 1, A: 0.95, E: 1, D: 0.98, V: 1 },
              matchEvidence: ['Exact part number match (SKF-6205-2Z)'],
              specConflicts: [],
              missingInformation: [],
              stockConfidence: {
                score: 92,
                label: STOCK_CONFIDENCE_LABELS.RECENTLY_CONFIRMED,
              },
            },
          ],
          potentialMatches: [],
          alternativeParts: [
            {
              inventoryId: 'inv-2',
              sparePartId: 'part-2',
              partName: 'FAG Bearing 6205-2ZR',
              partNumber: 'FAG-6205-2ZR',
              manufacturer: 'FAG',
              category: 'BEARINGS',
              condition: 'NEW',
              supplierName: 'Butibori Depot',
              supplierVerificationStatus: 'UNVERIFIED',
              availableQuantity: 4,
              totalQuantity: 4,
              unitPrice: 510,
              estimatedDispatchHours: 4,
              straightLineDistanceKm: 18,
              matchTier: 'ALTERNATIVE',
              requiresTechnicalVerification: true,
              recoveryScore: 62.1,
              scoreBreakdown: { T: 0.45, A: 0.8, E: 0.7, D: 0.8, V: 0.25 },
              matchEvidence: ['Category match (BEARINGS)'],
              specConflicts: [],
              missingInformation: [],
              stockConfidence: {
                score: 30,
                label: STOCK_CONFIDENCE_LABELS.STALE_INVENTORY,
              },
            },
          ],
        },
        summary: {
          alternativeNotice:
            'Alternative parts are unverified substitutes and require technical verification before procurement.',
        },
      },
    });

    render(
      <Provider store={makeStore()}>
        <ThemeProvider>
          <MemoryRouter>
            <SearchPage />
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );

    const input = screen.getByLabelText(/natural-language maintenance requirement/i);
    await user.type(input, 'Need two SKF 6205 bearings');
    await user.click(screen.getByRole('button', { name: /search & rank/i }));

    expect(await screen.findByText(/EXACT MATCHES \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/ALTERNATIVE PARTS — VERIFY COMPATIBILITY \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Requires technical verification before procurement/i)).toBeInTheDocument();
    expect(screen.getByText(/Recently confirmed/i)).toBeInTheDocument();
    expect(screen.getByText(/Stale inventory/i)).toBeInTheDocument();

    const explainButtons = screen.getAllByRole('button', { name: /explain score/i });
    await user.click(explainButtons[0]);
    expect(screen.getByText(/Recovery Priority Score \(Heuristic\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Exact part number match/i)).toBeInTheDocument();
  });

  it('extracts structured Gemini AI parameters into search filters via Extract Parameters', async () => {
    const user = userEvent.setup();

    vi.spyOn(searchApi, 'extractRequirement').mockResolvedValue({
      data: {
        source: 'gemini',
        fallbackUsed: false,
        warnings: [],
        extracted: {
          partName: 'SKF 6205 Ball Bearing',
          partNumber: '6205',
          manufacturer: 'SKF',
          category: 'BEARINGS',
          machineModel: 'CNC',
          quantity: 2,
          urgency: 'HIGH',
          maxDeliveryHours: 3,
        },
      },
    });

    render(
      <Provider store={makeStore()}>
        <ThemeProvider>
          <MemoryRouter>
            <SearchPage />
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );

    const input = screen.getByLabelText(/natural-language maintenance requirement/i);
    await user.type(input, 'Need two SKF 6205 bearings within 3 hours');
    await user.click(screen.getByRole('button', { name: /extract parameters/i }));

    expect(await screen.findByText(/Google Gemini Structured Output/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/part number/i)).toHaveValue('6205');
    expect(screen.getByLabelText(/manufacturer/i)).toHaveValue('SKF');
    expect(screen.getByLabelText(/category/i)).toHaveValue('BEARINGS');
  });
});
