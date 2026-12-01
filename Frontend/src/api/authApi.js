import { request } from './httpClient';

export async function login({ username, employeeId, password }) {
  return request('/auth/login', {
    method: 'POST',
    authenticated: false,
    body: { username, employeeId, password }
  });
}

export function getCurrentUser() {
  return request('/auth/me');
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
    body: refreshToken ? { refreshToken } : {}
  });
}
