import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { authApi } from '../services/api';
import { tokenStorage } from '../services/apiClient';

function normalizeUserSession(rawUser) {
  if (!rawUser) return null;
  const orgObj =
    rawUser.organizationId && typeof rawUser.organizationId === 'object'
      ? rawUser.organizationId
      : rawUser.organization || null;
  const orgId =
    rawUser.organizationId && typeof rawUser.organizationId === 'object'
      ? rawUser.organizationId._id || rawUser.organizationId.id || null
      : rawUser.organizationId ?? null;
  return {
    ...rawUser,
    organizationId: orgId,
    ...(orgObj ? { organization: orgObj } : {}),
  };
}

export const fetchCurrentUser = createAsyncThunk(
  'auth/fetchCurrentUser',
  async (_, { rejectWithValue }) => {
    try {
      const { data } = await authApi.getMe();
      const user = normalizeUserSession(data?.user || null);
      if (user) {
        tokenStorage.setSession({ user });
      }
      return user;
    } catch (err) {
      return rejectWithValue(err);
    }
  }
);

export const loginUser = createAsyncThunk(
  'auth/loginUser',
  async (credentials, { rejectWithValue }) => {
    try {
      const { data } = await authApi.login(credentials);
      tokenStorage.setSession({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        user: data.user,
      });
      return data;
    } catch (err) {
      return rejectWithValue(err);
    }
  }
);

export const registerUser = createAsyncThunk(
  'auth/registerUser',
  async (payload, { rejectWithValue }) => {
    try {
      const { data } = await authApi.register(payload);
      tokenStorage.setSession({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        user: data.user,
      });
      return data;
    } catch (err) {
      return rejectWithValue(err);
    }
  }
);

export const googleLoginUser = createAsyncThunk(
  'auth/googleLoginUser',
  async (payload, { rejectWithValue }) => {
    try {
      const { data } = await authApi.googleLogin(payload);
      tokenStorage.setSession({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        user: data.user,
      });
      return data;
    } catch (err) {
      return rejectWithValue(err);
    }
  }
);

export const logoutUser = createAsyncThunk('auth/logoutUser', async () => {
  try {
    const refreshToken = tokenStorage.getRefreshToken();
    await authApi.logout(refreshToken);
  } catch {
    // Always clear client session even if network logout fails
  } finally {
    tokenStorage.clearSession();
  }
});

const storedUser = normalizeUserSession(tokenStorage.getUser());
const storedAccess = tokenStorage.getAccessToken();

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: storedUser,
    accessToken: storedAccess,
    isAuthenticated: Boolean(storedAccess && storedUser),
    loading: false,
    initializing: Boolean(storedAccess),
    sessionExpired: false,
    error: null,
  },
  reducers: {
    setUser(state, action) {
      const normalized = normalizeUserSession(action.payload);
      state.user = normalized;
      state.isAuthenticated = Boolean(normalized && tokenStorage.getAccessToken());
      if (normalized) {
        tokenStorage.setSession({ user: normalized });
      }
    },
    markSessionExpired(state) {
      state.user = null;
      state.accessToken = null;
      state.isAuthenticated = false;
      state.initializing = false;
      state.sessionExpired = true;
      tokenStorage.clearSession();
    },
    clearAuthError(state) {
      state.error = null;
      state.sessionExpired = false;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchCurrentUser.pending, (state) => {
        state.initializing = true;
      })
      .addCase(fetchCurrentUser.fulfilled, (state, action) => {
        state.initializing = false;
        state.user = action.payload;
        state.accessToken = tokenStorage.getAccessToken();
        state.isAuthenticated = Boolean(action.payload && state.accessToken);
        state.sessionExpired = false;
      })
      .addCase(fetchCurrentUser.rejected, (state) => {
        state.initializing = false;
        if (!tokenStorage.getAccessToken()) {
          state.user = null;
          state.accessToken = null;
          state.isAuthenticated = false;
        }
      })
      .addCase(loginUser.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.sessionExpired = false;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload.user;
        state.accessToken = action.payload.accessToken;
        state.isAuthenticated = true;
        state.sessionExpired = false;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.message || 'Sign in failed';
      })
      .addCase(registerUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(registerUser.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload.user;
        state.accessToken = action.payload.accessToken;
        state.isAuthenticated = true;
        state.sessionExpired = false;
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.message || 'Registration failed';
      })
      .addCase(googleLoginUser.pending, (state) => {
        state.loading = true;
        state.error = null;
        state.sessionExpired = false;
      })
      .addCase(googleLoginUser.fulfilled, (state, action) => {
        state.loading = false;
        state.user = action.payload.user;
        state.accessToken = action.payload.accessToken;
        state.isAuthenticated = true;
        state.sessionExpired = false;
      })
      .addCase(googleLoginUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.message || 'Google authentication failed';
      })
      .addCase(logoutUser.fulfilled, (state) => {
        state.user = null;
        state.accessToken = null;
        state.isAuthenticated = false;
        state.sessionExpired = false;
      });
  },
});

export const { setUser, markSessionExpired, clearAuthError } = authSlice.actions;
export default authSlice.reducer;
