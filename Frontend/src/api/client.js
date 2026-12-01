const API_BASE = process.env.REACT_APP_API_BASE_URL || '';

async function request(path, { method = 'GET', body, token, signal } = {}) {
  const response = await fetch(`${API_BASE}/api${path}`, {
    method,
    signal,
    headers: {
      Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  if (response.status === 204) return null;
  const payload = await response.json();
  if (!response.ok || payload.success === false) {
    const error = new Error(payload.error?.message || `Request failed with status ${response.status}.`);
    error.code = payload.error?.code || 'REQUEST_FAILED';
    throw error;
  }
  return payload.data;
}

export const apiClient = {
  request,
  login: (body) => request('/auth/login', { method: 'POST', body }),
  changePassword: (body, token) => request('/auth/change-password', { method: 'POST', body, token }),
  listUsers: (token) => request('/users', { token }),
  createUser: (body, token) => request('/users', { method: 'POST', body, token }),
  updateUser: (userId, body, token) => request(`/users/${userId}`, { method: 'PUT', body, token }),
  changeAccountStatus: (userId, body, token) => request(`/users/${userId}/status`, { method: 'PATCH', body, token }),
  resetPassword: (userId, token) => request(`/users/${userId}/reset-password`, { method: 'POST', token }),
  softDeleteUser: (userId, token) => request(`/users/${userId}`, { method: 'DELETE', token }),
  listAuditLogs: (params, token) => {
    const query = new URLSearchParams(params);
    return request(`/audit-logs?${query}`, { token });
  },
  getAuditLog: (auditLogId, token) => request(`/audit-logs/${auditLogId}`, { token })
};
