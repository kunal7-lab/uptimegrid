import { configureStore } from '@reduxjs/toolkit';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { EMERGENCY_STATUS, ROLES } from '../src/constants';
import { ThemeProvider } from '../src/context/ThemeContext';
import { CreateEmergencyPage } from '../src/features/emergency/CreateEmergencyPage';
import { EmergencyDetailPage } from '../src/features/emergency/EmergencyDetailPage';
import { emergencyApi } from '../src/services/api';
import authReducer from '../src/store/authSlice';
import notificationsReducer from '../src/store/notificationsSlice';
import searchReducer from '../src/store/searchSlice';

function makeStore(role = ROLES.MAINTENANCE_ENGINEER, orgId = 'org-factory-1') {
  return configureStore({
    reducer: {
      auth: authReducer,
      notifications: notificationsReducer,
      search: searchReducer,
    },
    preloadedState: {
      auth: {
        user: { id: 'u-1', name: 'Engineer', role, organizationId: orgId },
        accessToken: 'tok',
        isAuthenticated: true,
        loading: false,
        initializing: false,
        sessionExpired: false,
        error: null,
      },
    },
  });
}

describe('Emergency SOS Creation & Quotation Acceptance', () => {
  it('validates emergency request form and submits via emergencyApi.createRequest', async () => {
    const user = userEvent.setup();
    const createSpy = vi.spyOn(emergencyApi, 'createRequest').mockResolvedValue({
      data: {
        request: { _id: 'sos-1', requestCode: 'SOS-2026-001' },
        discoveredMatches: [],
      },
    });

    render(
      <Provider store={makeStore()}>
        <ThemeProvider>
          <MemoryRouter initialEntries={['/app/emergency/new']}>
            <Routes>
              <Route path="/app/emergency/new" element={<CreateEmergencyPage />} />
              <Route path="/app/emergency/:id" element={<div>Emergency Detail Loaded</div>} />
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );

    await user.type(screen.getByLabelText(/incident \/ request title/i), 'CNC Bearing Breakdown');
    await user.type(screen.getByLabelText(/required part name/i), 'SKF 6205-2Z Bearing');
    await user.click(screen.getByRole('button', { name: /broadcast emergency sos/i }));

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Emergency Detail Loaded')).toBeInTheDocument();
  });

  it('displays quotations and confirms atomic acceptance on EmergencyDetailPage', async () => {
    const user = userEvent.setup();
    vi.spyOn(emergencyApi, 'getRequest').mockResolvedValue({
      data: {
        request: {
          _id: 'sos-1',
          requestCode: 'SOS-2026-001',
          title: 'CNC Bearing Breakdown',
          partName: 'SKF 6205-2Z',
          requiredQuantity: 2,
          urgency: 'CRITICAL',
          status: EMERGENCY_STATUS.QUOTED,
          requesterOrgId: 'org-factory-1',
          deliveryDeadline: new Date().toISOString(),
          statusHistory: [{ from: null, to: 'OPEN', timestamp: new Date().toISOString() }],
        },
        responses: [
          {
            _id: 'resp-1',
            supplierOrgId: 'org-sup-1',
            supplierId: { displayName: 'Apex Bearings MIDC' },
            quotedUnitPrice: 485,
            availableQuantity: 10,
            estimatedDispatchHours: 1.5,
            confirmedInStock: true,
            status: 'SUBMITTED',
          },
        ],
      },
    });
    const acceptSpy = vi.spyOn(emergencyApi, 'acceptResponse').mockResolvedValue({
      data: { request: { _id: 'sos-1', status: 'RESERVED' }, reservation: { _id: 'rsv-1' } },
    });

    render(
      <Provider store={makeStore()}>
        <ThemeProvider>
          <MemoryRouter initialEntries={['/app/emergency/sos-1']}>
            <Routes>
              <Route path="/app/emergency/:id" element={<EmergencyDetailPage />} />
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );

    expect(await screen.findByText('Apex Bearings MIDC')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /accept & reserve/i }));
    await user.click(screen.getByRole('button', { name: /confirm acceptance & reserve/i }));

    expect(acceptSpy).toHaveBeenCalledWith('sos-1', { responseId: 'resp-1' });
  });
});
