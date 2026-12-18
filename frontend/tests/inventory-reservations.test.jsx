import { configureStore } from '@reduxjs/toolkit';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { RESERVATION_STATUS, ROLES, STOCK_CONFIDENCE_LABELS } from '../src/constants';
import { ThemeProvider } from '../src/context/ThemeContext';
import { InventoryPage } from '../src/features/inventory/InventoryPage';
import { ReservationsPage } from '../src/features/reservations/ReservationsPage';
import { inventoryApi, reservationApi } from '../src/services/api';
import authReducer from '../src/store/authSlice';
import notificationsReducer from '../src/store/notificationsSlice';
import searchReducer from '../src/store/searchSlice';

function makeStore(role = ROLES.WAREHOUSE_MANAGER) {
  return configureStore({
    reducer: {
      auth: authReducer,
      notifications: notificationsReducer,
      search: searchReducer,
    },
    preloadedState: {
      auth: {
        user: { id: 'u-1', name: 'Warehouse Lead', role, organizationId: 'org-1' },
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

describe('Inventory Management & Reservation Controls', () => {
  it('blocks setting inventory quantity below reservedQuantity and renders CSV import dialog', async () => {
    const user = userEvent.setup();
    vi.spyOn(inventoryApi, 'listInventory').mockResolvedValue({
      data: {
        inventory: [
          {
            _id: 'inv-1',
            partName: 'Bearing 6205-2Z',
            partNumber: 'SKF-6205-2Z',
            manufacturer: 'SKF',
            category: 'BEARINGS',
            condition: 'NEW',
            quantity: 10,
            reservedQuantity: 4,
            availableQuantity: 6,
            lowStockThreshold: 2,
            isLowStock: false,
            unitPrice: 485,
            estimatedDispatchHours: 2,
            stockConfidence: { score: 90, label: STOCK_CONFIDENCE_LABELS.RECENTLY_CONFIRMED },
          },
        ],
      },
      meta: { pagination: { page: 1, totalPages: 1, total: 1 } },
    });

    const updateSpy = vi.spyOn(inventoryApi, 'updateInventory');

    render(
      <Provider store={makeStore()}>
        <ThemeProvider>
          <MemoryRouter>
            <InventoryPage />
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );

    expect(await screen.findByText('SKF-6205-2Z')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /edit skf-6205-2z/i }));
    const qtyInput = screen.getByLabelText(/total quantity/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, '2');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    expect(updateSpy).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /cancel/i }));
    await user.click(screen.getByRole('button', { name: /csv import/i }));
    expect(screen.getByText(/Intelligent CSV Inventory Import/i)).toBeInTheDocument();
  });

  it('cancels an active reservation and releases stock', async () => {
    const user = userEvent.setup();
    vi.spyOn(reservationApi, 'listReservations').mockResolvedValue({
      data: {
        reservations: [
          {
            _id: 'rsv-1',
            reservationCode: 'RSV-2026-001',
            quantity: 2,
            totalAmount: 970,
            status: RESERVATION_STATUS.ACTIVE,
            expiresAt: new Date(Date.now() + 3600000).toISOString(),
            inventoryId: { partName: 'SKF 6205-2Z', partNumber: 'SKF-6205-2Z', manufacturer: 'SKF' },
          },
        ],
      },
      meta: { pagination: { page: 1, totalPages: 1, total: 1 } },
    });
    const cancelSpy = vi.spyOn(reservationApi, 'cancelReservation').mockResolvedValue({
      data: { reservation: { _id: 'rsv-1', status: 'CANCELLED' } },
    });

    render(
      <Provider store={makeStore()}>
        <ThemeProvider>
          <MemoryRouter>
            <ReservationsPage />
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );

    expect(await screen.findByText('RSV-2026-001')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /cancel & release/i }));
    await user.click(screen.getByRole('button', { name: /confirm release/i }));

    expect(cancelSpy).toHaveBeenCalledWith('rsv-1', 'No longer required');
  });
});
