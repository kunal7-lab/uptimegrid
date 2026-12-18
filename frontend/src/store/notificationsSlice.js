import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { notificationApi } from '../services/api';

export const fetchNotifications = createAsyncThunk(
  'notifications/fetchNotifications',
  async (params = { page: 1, limit: 25 }, { rejectWithValue }) => {
    try {
      const { data, meta } = await notificationApi.listNotifications(params);
      return {
        items: data?.notifications || [],
        unreadCount: data?.unreadCount ?? 0,
        pagination: meta?.pagination || null,
      };
    } catch (err) {
      return rejectWithValue(err);
    }
  }
);

export const markNotificationRead = createAsyncThunk(
  'notifications/markRead',
  async (id, { rejectWithValue }) => {
    try {
      await notificationApi.markRead(id);
      return id;
    } catch (err) {
      return rejectWithValue(err);
    }
  }
);

export const markAllNotificationsRead = createAsyncThunk(
  'notifications/markAllRead',
  async (_, { rejectWithValue }) => {
    try {
      await notificationApi.markAllRead();
      return true;
    } catch (err) {
      return rejectWithValue(err);
    }
  }
);

const notificationsSlice = createSlice({
  name: 'notifications',
  initialState: {
    items: [],
    unreadCount: 0,
    loading: false,
    error: null,
    socketConnected: false,
    lastEventAt: null,
  },
  reducers: {
    setSocketConnected(state, action) {
      state.socketConnected = Boolean(action.payload);
    },
    pushRealtimeNotification(state, action) {
      const notif = action.payload;
      if (!notif?._id) return;
      const exists = state.items.some((item) => item._id === notif._id);
      if (!exists) {
        state.items = [notif, ...state.items].slice(0, 50);
        if (!notif.isRead) {
          state.unreadCount += 1;
        }
      }
      state.lastEventAt = new Date().toISOString();
    },
    bumpRealtimeActivity(state) {
      state.lastEventAt = new Date().toISOString();
    },
    resetNotifications(state) {
      state.items = [];
      state.unreadCount = 0;
      state.socketConnected = false;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchNotifications.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchNotifications.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload.items;
        state.unreadCount = action.payload.unreadCount;
      })
      .addCase(fetchNotifications.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload?.message || 'Failed to load notifications';
      })
      .addCase(markNotificationRead.fulfilled, (state, action) => {
        const target = state.items.find((i) => i._id === action.payload);
        if (target && !target.isRead) {
          target.isRead = true;
          state.unreadCount = Math.max(0, state.unreadCount - 1);
        }
      })
      .addCase(markAllNotificationsRead.fulfilled, (state) => {
        state.items = state.items.map((item) => ({ ...item, isRead: true }));
        state.unreadCount = 0;
      });
  },
});

export const {
  setSocketConnected,
  pushRealtimeNotification,
  bumpRealtimeActivity,
  resetNotifications,
} = notificationsSlice.actions;
export default notificationsSlice.reducer;
