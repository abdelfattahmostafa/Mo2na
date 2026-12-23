import { request } from './httpClient';

export async function login({ username, employeeId, password }) {
  return request('/auth/login', {
    method: 'POST',
    authenticated: false,
    body: { username, employeeId, password }
  });
}

export async function refresh(refreshToken) {
  return request('/auth/refresh', {
    method: 'POST',
    authenticated: false,
    body: { refreshToken }
  });
}

export function getCurrentUser(options = {}) {
  return request('/auth/me', options);
}

export function changePassword({ currentPassword, newPassword, confirmPassword }) {
  return request('/auth/change-password', {
    method: 'POST',
    body: { currentPassword, newPassword, confirmPassword }
  });
}

export function logout(refreshToken) {
  return request('/auth/logout', {
    method: 'POST',
    suppressSessionExpired: true,
    body: refreshToken ? { refreshToken } : {}
  });
}
