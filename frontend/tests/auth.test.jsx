import { configureStore } from '@reduxjs/toolkit';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ROLES } from '../src/constants';
import { ThemeProvider } from '../src/context/ThemeContext';
import { LoginPage } from '../src/pages/auth/LoginPage';
import { RegisterPage } from '../src/pages/auth/RegisterPage';
import { ProtectedRoute } from '../src/routes/ProtectedRoute';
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
});
