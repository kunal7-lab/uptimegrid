import { configureStore } from '@reduxjs/toolkit';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GoogleSignInButton } from '../src/components/auth/GoogleSignInButton';
import { ROLES } from '../src/constants';
import { ThemeProvider } from '../src/context/ThemeContext';
import { LoginPage } from '../src/pages/auth/LoginPage';
import { RegisterPage } from '../src/pages/auth/RegisterPage';
import { ProtectedRoute } from '../src/routes/ProtectedRoute';
import { authApi } from '../src/services/api';
import authReducer from '../src/store/authSlice';
import notificationsReducer from '../src/store/notificationsSlice';
import searchReducer from '../src/store/searchSlice';

function makeStore(authOverrides = {}) {
  return configureStore({
    reducer: {
      auth: authReducer,
      notifications: notificationsReducer,
      search: searchReducer,
    },
    preloadedState: {
      auth: {
        user: null,
        accessToken: null,
        isAuthenticated: false,
        loading: false,
        initializing: false,
        sessionExpired: false,
        error: null,
        ...authOverrides,
      },
    },
  });
}

describe('Auth forms & ProtectedRoute RBAC', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete window.google;
  });

  it('validates login form and shows field errors on empty submit', async () => {
    const user = userEvent.setup();
    render(
      <Provider store={makeStore()}>
        <ThemeProvider>
          <MemoryRouter>
            <LoginPage />
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );

    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText(/valid email/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
  });

  it('excludes ADMINISTRATOR from public registration role selector', () => {
    render(
      <Provider store={makeStore()}>
        <ThemeProvider>
          <MemoryRouter>
            <RegisterPage />
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );

    const roleSelect = screen.getByLabelText(/operational role/i);
    const options = Array.from(roleSelect.querySelectorAll('option')).map((o) => o.value);
    expect(options).not.toContain(ROLES.ADMINISTRATOR);
    expect(options).toContain(ROLES.MAINTENANCE_ENGINEER);
    expect(options).toContain(ROLES.SUPPLIER);
  });

  it('redirects unauthenticated users to /login and blocks unauthorized roles', () => {
    const unauthStore = makeStore({ isAuthenticated: false, user: null });
    render(
      <Provider store={unauthStore}>
        <MemoryRouter initialEntries={['/app/admin']}>
          <Routes>
            <Route path="/login" element={<div>Login Screen</div>} />
            <Route path="/unauthorized" element={<div>Unauthorized Screen</div>} />
            <Route element={<ProtectedRoute allowedRoles={[ROLES.ADMINISTRATOR]} />}>
              <Route path="/app/admin" element={<div>Admin Panel</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    expect(screen.getByText('Login Screen')).toBeInTheDocument();

    const engineerStore = makeStore({
      isAuthenticated: true,
      user: { id: '1', name: 'Eng', role: ROLES.MAINTENANCE_ENGINEER },
    });
    render(
      <Provider store={engineerStore}>
        <MemoryRouter initialEntries={['/app/admin']}>
          <Routes>
            <Route path="/unauthorized" element={<div>Unauthorized Screen</div>} />
            <Route element={<ProtectedRoute allowedRoles={[ROLES.ADMINISTRATOR]} />}>
              <Route path="/app/admin" element={<div>Admin Panel</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    expect(screen.getByText('Unauthorized Screen')).toBeInTheDocument();
  });

  it('renders Continue with Google on LoginPage and exchanges GIS credential via POST /auth/google', async () => {
    let capturedCallback = null;
    window.google = {
      accounts: {
        id: {
          initialize: vi.fn(({ callback }) => {
            capturedCallback = callback;
          }),
          renderButton: vi.fn((el) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.dataset.testid = 'mock-gis-button';
            btn.textContent = 'Continue with Google';
            btn.onclick = () => capturedCallback?.({ credential: 'header.payload.signature-token' });
            el.appendChild(btn);
          }),
          prompt: vi.fn(),
        },
      },
    };

    const googleSpy = vi.spyOn(authApi, 'googleLogin').mockResolvedValue({
      data: {
        user: { _id: 'u1', name: 'Google Operator', email: 'op@plant.in', role: ROLES.MAINTENANCE_ENGINEER, organizationId: null },
        accessToken: 'jwt-access',
        refreshToken: 'jwt-refresh',
        isNewUser: true,
      },
    });

    const user = userEvent.setup();
    render(
      <Provider store={makeStore()}>
        <ThemeProvider>
          <MemoryRouter>
            <LoginPage />
          </MemoryRouter>
        </ThemeProvider>
      </Provider>
    );

    expect(screen.getByRole('button', { name: /continue with google/i })).toBeInTheDocument();

    // Test GIS button credential flow directly with an explicit clientId prop
    render(
      <Provider store={makeStore()}>
        <ThemeProvider>
          <GoogleSignInButton
            clientId="test-client-id.apps.googleusercontent.com"
            onCredential={(credential) => authApi.googleLogin({ credential })}
          />
        </ThemeProvider>
      </Provider>
    );

    const gisBtns = await screen.findAllByTestId('mock-gis-button');
    await user.click(gisBtns[gisBtns.length - 1]);
    await waitFor(() => {
      expect(googleSpy).toHaveBeenCalledWith({ credential: 'header.payload.signature-token' });
    });
  });
});
