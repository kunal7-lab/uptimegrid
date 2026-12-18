import { configureStore } from '@reduxjs/toolkit';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ROLES } from '../src/constants';
import { ThemeProvider } from '../src/context/ThemeContext';
import { NotificationsPage } from '../src/features/notifications/NotificationsPage';
import { DashboardLayout } from '../src/layouts/DashboardLayout';
import { notificationApi } from '../src/services/api';
import {
  isFirebaseConfigured,
  registerFcmPushNotifications,
} from '../src/services/firebaseMessaging';
import authReducer from '../src/store/authSlice';
import notificationsReducer, { pushRealtimeNotification } from '../src/store/notificationsSlice';
import searchReducer from '../src/store/searchSlice';

function makeStore(role) {
  return configureStore({
    reducer: {
      auth: authReducer,
      notifications: notificationsReducer,
      search: searchReducer,
    },
    preloadedState: {
      auth: {
        user: { id: 'u-1', name: 'Operator', role, organizationId: 'org-1' },
        accessToken: 'tok',
        isAuthenticated: true,
        loading: false,
        initializing: false,
        sessionExpired: false,
        error: null,
      },
      notifications: {
        items: [
          {
            _id: 'n-1',
            title: 'New Emergency SOS',
            message: 'SKF 6205 needed at MIDC Hingna',
            isRead: false,
            createdAt: new Date().toISOString(),
          },
        ],
        unreadCount: 1,
        loading: false,
        error: null,
        socketConnected: true,
        lastEventAt: null,
      },
    },
  });
}

describe('Role-specific navigation & Real-time Notification Center', () => {
  it('hides Inventory & Admin links for MAINTENANCE_ENGINEER and opens notification center', async () => {
    const user = userEvent.setup();
    vi.spyOn(notificationApi, 'listNotifications').mockResolvedValue({
      data: {
        notifications: [
          {
            _id: 'n-1',
            title: 'New Emergency SOS',
            message: 'SKF 6205 needed at MIDC Hingna',
            isRead: false,
            createdAt: new Date().toISOString(),
          },
        ],
        unreadCount: 1,
      },
    });
    const markAllSpy = vi.spyOn(notificationApi, 'markAllRead').mockResolvedValue({ data: {} });

    const store = makeStore(ROLES.MAINTENANCE_ENGINEER);
    render(
      <Provider store={store}>
        <ThemeProvider>
          <MemoryRouter initialEntries={['/app']}>
            <Routes>
              <Route path="/app" element={<DashboardLayout />}>
                <Route index element={<div>Dashboard Body</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );

    expect(screen.queryByText(/Inventory & CSV/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Admin Operations/i)).not.toBeInTheDocument();

    // Verify realtime socket push updates unread count
    act(() => {
      store.dispatch(
        pushRealtimeNotification({
          _id: 'n-2',
          title: 'Quotation Received',
          message: 'Apex Bearings quoted INR 485',
          isRead: false,
          createdAt: new Date().toISOString(),
        })
      );
    });

    const bell = await screen.findByRole('button', { name: /notifications \(2 unread\)/i });
    await user.click(bell);
    expect(await screen.findByText('New Emergency SOS')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /mark all read/i }));
    expect(markAllSpy).toHaveBeenCalledTimes(1);
  });

  it('shows Inventory & CSV for SUPPLIER while keeping Admin Operations hidden', () => {
    render(
      <Provider store={makeStore(ROLES.SUPPLIER)}>
        <ThemeProvider>
          <MemoryRouter initialEntries={['/app']}>
            <Routes>
              <Route path="/app" element={<DashboardLayout />}>
                <Route index element={<div>Supplier Body</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );

    expect(screen.getByText(/Inventory & CSV/i)).toBeInTheDocument();
    expect(screen.queryByText(/Admin Operations/i)).not.toBeInTheDocument();
  });

  it('validates Firebase FCM client config and reports missing VAPID key cleanly', async () => {
    expect(
      isFirebaseConfigured({
        apiKey: 'AIzaTest',
        projectId: 'uptimegrid-test',
        messagingSenderId: '1065880640150',
        appId: '1:1065880640150:web:abc',
      })
    ).toBe(true);

    const res = await registerFcmPushNotifications({
      config: {
        apiKey: 'AIzaTest',
        projectId: 'uptimegrid-test',
        messagingSenderId: '1065880640150',
        appId: '1:1065880640150:web:abc',
        vapidKey: '',
      },
    });
    expect(res).toEqual({ enabled: false, reason: 'VAPID_KEY_MISSING' });

    vi.spyOn(notificationApi, 'listNotifications').mockResolvedValue({
      data: { notifications: [], unreadCount: 0 },
    });
    render(
      <Provider store={makeStore(ROLES.MAINTENANCE_ENGINEER)}>
        <ThemeProvider>
          <MemoryRouter>
            <NotificationsPage />
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );
    expect(await screen.findByText(/Notification Center/i)).toBeInTheDocument();
  });
});
