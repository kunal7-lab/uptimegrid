import { apiClient } from './apiClient';
import { createIdempotencyKey } from '../utils/formatters';

function unwrap(response) {
  return {
    data: response.data?.data ?? null,
    meta: response.data?.meta ?? {},
    message: response.data?.message || '',
  };
}

export const systemApi = {
  async getHealth(signal) {
    return unwrap(await apiClient.get('/health', { signal }));
  },
  async getReady(signal) {
    return unwrap(await apiClient.get('/ready', { signal }));
  },
};

export const authApi = {
  async register(payload) {
    return unwrap(await apiClient.post('/auth/register', payload));
  },
  async login(payload) {
    return unwrap(await apiClient.post('/auth/login', payload));
  },
  async googleLogin(payload) {
    return unwrap(await apiClient.post('/auth/google', payload));
  },
  async refresh(refreshToken) {
    return unwrap(await apiClient.post('/auth/refresh', refreshToken ? { refreshToken } : {}));
  },
  async logout(refreshToken) {
    return unwrap(await apiClient.post('/auth/logout', refreshToken ? { refreshToken } : {}));
  },
  async getMe(signal) {
    return unwrap(await apiClient.get('/auth/me', { signal }));
  },
  async updateProfile(payload) {
    return unwrap(await apiClient.patch('/auth/profile', payload));
  },
  async changePassword(payload) {
    return unwrap(await apiClient.post('/auth/change-password', payload));
  },
};

export const orgApi = {
  async createOrganization(payload) {
    return unwrap(await apiClient.post('/organizations', payload));
  },
  async getMyOrganization(signal) {
    return unwrap(await apiClient.get('/organizations/me', { signal }));
  },
  async updateMyOrganization(payload) {
    return unwrap(await apiClient.patch('/organizations/me', payload));
  },
};

export const supplierApi = {
  async listSuppliers(params = {}, signal) {
    return unwrap(await apiClient.get('/suppliers', { params, signal }));
  },
  async getSupplier(id, signal) {
    return unwrap(await apiClient.get(`/suppliers/${id}`, { signal }));
  },
  async createSupplier(payload) {
    return unwrap(await apiClient.post('/suppliers', payload));
  },
  async updateSupplier(id, payload) {
    return unwrap(await apiClient.patch(`/suppliers/${id}`, payload));
  },
};

export const partsApi = {
  async listParts(params = {}, signal) {
    return unwrap(await apiClient.get('/parts', { params, signal }));
  },
  async getPart(id, signal) {
    return unwrap(await apiClient.get(`/parts/${id}`, { signal }));
  },
  async createPart(payload) {
    return unwrap(await apiClient.post('/parts', payload));
  },
  async updatePart(id, payload) {
    return unwrap(await apiClient.patch(`/parts/${id}`, payload));
  },
};

export const inventoryApi = {
  async listInventory(params = {}, signal) {
    return unwrap(await apiClient.get('/inventory', { params, signal }));
  },
  async createInventory(payload) {
    return unwrap(await apiClient.post('/inventory', payload));
  },
  async updateInventory(id, payload) {
    return unwrap(await apiClient.patch(`/inventory/${id}`, payload));
  },
  async deleteInventory(id) {
    return unwrap(await apiClient.delete(`/inventory/${id}`));
  },
  async confirmStock(id, payload = {}) {
    return unwrap(await apiClient.post(`/inventory/${id}/confirm`, payload));
  },
  async importCsv(file, mode = 'upsert') {
    const formData = new FormData();
    formData.append('file', file);
    return unwrap(
      await apiClient.post(`/inventory/import?mode=${encodeURIComponent(mode)}`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 30000,
      })
    );
  },
};

export const searchApi = {
  async extractRequirement(text, signal) {
    return unwrap(await apiClient.post('/search/extract', { text }, { signal }));
  },
  async searchParts(payload, signal) {
    return unwrap(await apiClient.post('/search', payload, { signal }));
  },
};

export const emergencyApi = {
  async createRequest(payload, idempotencyKey = createIdempotencyKey('sos')) {
    return unwrap(
      await apiClient.post('/requests', payload, {
        headers: { 'Idempotency-Key': idempotencyKey },
      })
    );
  },
  async listRequests(params = {}, signal) {
    return unwrap(await apiClient.get('/requests', { params, signal }));
  },
  async getRequest(id, signal) {
    return unwrap(await apiClient.get(`/requests/${id}`, { signal }));
  },
  async respondToRequest(id, payload) {
    return unwrap(await apiClient.post(`/requests/${id}/respond`, payload));
  },
  async acceptResponse(id, payload, idempotencyKey = createIdempotencyKey('acc')) {
    return unwrap(
      await apiClient.post(`/requests/${id}/accept`, payload, {
        headers: { 'Idempotency-Key': idempotencyKey },
      })
    );
  },
  async cancelRequest(id, reason) {
    return unwrap(await apiClient.post(`/requests/${id}/cancel`, { reason }));
  },
  async updateStatus(id, payload) {
    return unwrap(await apiClient.patch(`/requests/${id}/status`, payload));
  },
};

export const reservationApi = {
  async listReservations(params = {}, signal) {
    return unwrap(await apiClient.get('/reservations', { params, signal }));
  },
  async getReservation(id, signal) {
    return unwrap(await apiClient.get(`/reservations/${id}`, { signal }));
  },
  async createReservation(payload, idempotencyKey = createIdempotencyKey('rsv')) {
    return unwrap(
      await apiClient.post('/reservations', payload, {
        headers: { 'Idempotency-Key': idempotencyKey },
      })
    );
  },
  async cancelReservation(id, reason) {
    return unwrap(await apiClient.post(`/reservations/${id}/cancel`, { reason }));
  },
  async fulfillReservation(id) {
    return unwrap(await apiClient.post(`/reservations/${id}/fulfill`));
  },
};

export const resourceApi = {
  async listResources(params = {}, signal) {
    return unwrap(await apiClient.get('/resources', { params, signal }));
  },
  async createResource(payload) {
    return unwrap(await apiClient.post('/resources', payload));
  },
  async requestTransfer(id, payload, idempotencyKey = createIdempotencyKey('shr')) {
    return unwrap(
      await apiClient.post(`/resources/${id}/request`, payload, {
        headers: { 'Idempotency-Key': idempotencyKey },
      })
    );
  },
  async decideTransfer(transferId, payload) {
    return unwrap(await apiClient.patch(`/resources/transfers/${transferId}/decide`, payload));
  },
};

export const notificationApi = {
  async listNotifications(params = {}, signal) {
    return unwrap(await apiClient.get('/notifications', { params, signal }));
  },
  async markRead(id) {
    return unwrap(await apiClient.patch(`/notifications/${id}/read`));
  },
  async markAllRead() {
    return unwrap(await apiClient.patch('/notifications/read-all'));
  },
  async registerFcmToken(payload) {
    return unwrap(await apiClient.post('/notifications/fcm-token', payload));
  },
  async unregisterFcmToken(token) {
    return unwrap(await apiClient.delete('/notifications/fcm-token', { data: { token } }));
  },
};

export const analyticsApi = {
  async getOverview(params = {}, signal) {
    return unwrap(await apiClient.get('/analytics/overview', { params, signal }));
  },
  async getSuppliers(params = {}, signal) {
    return unwrap(await apiClient.get('/analytics/suppliers', { params, signal }));
  },
  async getInventory(signal) {
    return unwrap(await apiClient.get('/analytics/inventory', { signal }));
  },
  async getDowntime(params = {}, signal) {
    return unwrap(await apiClient.get('/analytics/downtime', { params, signal }));
  },
  async calculateDowntime(payload) {
    return unwrap(await apiClient.post('/analytics/downtime/calculate', payload));
  },
};

export const mediaApi = {
  async uploadImage({
    file,
    category = 'SPARE_PART',
    caption,
    targetType,
    targetId,
    replacePublicId,
    onUploadProgress,
  }) {
    const form = new FormData();
    form.append('image', file);
    form.append('category', category);
    if (caption) form.append('caption', caption);
    if (targetType) form.append('targetType', targetType);
    if (targetId) form.append('targetId', targetId);
    if (replacePublicId) form.append('replacePublicId', replacePublicId);

    return unwrap(
      await apiClient.post('/media/upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (onUploadProgress && evt.total) {
            onUploadProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        },
      })
    );
  },
  async deleteImage({ publicId, targetType, targetId }) {
    return unwrap(
      await apiClient.delete('/media', {
        data: {
          publicId,
          ...(targetType ? { targetType } : {}),
          ...(targetId ? { targetId } : {}),
        },
      })
    );
  },
};
