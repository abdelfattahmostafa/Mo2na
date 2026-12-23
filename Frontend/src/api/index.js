import * as authApi from './authApi';
import * as auditLogsApi from './auditLogsApi';
import * as mockApi from './mockApi';
import * as staffApi from './staffApi';

export const useMockApi = process.env.REACT_APP_USE_MOCK === 'true';

export async function login(credentials) {
  if (useMockApi) return { user: await mockApi.login(credentials), accessToken: null, refreshToken: null };
  const session = await authApi.login(credentials);
  return { ...session, user: session.user };
}

export async function getCurrentUser(options) {
  if (useMockApi) {
    const stored = JSON.parse(localStorage.getItem('mouna.session.v1') || 'null');
    return stored?.user || null;
  }
  return authApi.getCurrentUser(options);
}

export async function changePassword(userId, currentPassword, newPassword, confirmPassword) {
  if (useMockApi) {
    const user = await mockApi.changePassword(userId, currentPassword, newPassword);
    return { user, mustChangePassword: user.mustChangePassword };
  }
  return authApi.changePassword({ currentPassword, newPassword, confirmPassword });
}

export async function logout(refreshToken) {
  if (useMockApi) {
    localStorage.removeItem('mouna.session.v1');
    return null;
  }
  return authApi.logout(refreshToken);
}

export function listUsers(params) {
  if (!useMockApi) return staffApi.listUsers(params);
  return mockApi.listUsers().then((users) => {
    const options = params || {};
    const includeDeleted = Boolean(options.includeDeleted);
    const filtered = users.filter((user) => (
      (!options.role || user.role === options.role)
      && (options.status
        ? user.accountStatus === options.status
        : (includeDeleted || user.accountStatus !== 'DELETED'))
      && (!options.search || `${user.fullName} ${user.username} ${user.employeeId}`.toLowerCase().includes(options.search.toLowerCase()))
    ));
    const sorted = [...filtered].sort((first, second) => {
      const compared = String(first[options.sort || 'createdAt'] || '').localeCompare(
        String(second[options.sort || 'createdAt'] || ''),
        undefined,
        { numeric: true }
      );
      return options.direction === 'asc' ? compared : -compared;
    });
    const page = Number(options.page || 0);
    const size = Number(options.size || 8);
    return {
      items: sorted.slice(page * size, (page + 1) * size),
      page,
      size,
      totalElements: filtered.length,
      totalPages: Math.ceil(filtered.length / size),
      summary: {
        active: users.filter((user) => user.accountStatus === 'ACTIVE').length,
        deactivated: users.filter((user) => user.accountStatus === 'DEACTIVATED').length,
        pending: users.filter((user) => user.mustChangePassword && user.accountStatus !== 'DELETED').length,
        deleted: users.filter((user) => user.accountStatus === 'DELETED').length
      }
    };
  });
}

export function createUser(input) {
  return useMockApi ? mockApi.createUser(input) : staffApi.createUser(input);
}

export function updateUser(userId, input) {
  return useMockApi ? mockApi.updateUser(userId, input) : staffApi.updateUser(userId, input);
}

export function changeAccountStatus(userId, accountStatus) {
  return useMockApi
    ? mockApi.changeAccountStatus(userId, accountStatus)
    : staffApi.changeAccountStatus(userId, accountStatus);
}

export function resetPassword(userId) {
  return useMockApi ? mockApi.resetPassword(userId) : staffApi.resetPassword(userId);
}

export function softDeleteUser(userId) {
  return useMockApi ? mockApi.softDeleteUser(userId) : staffApi.softDeleteUser(userId);
}

export function listAuditLogs(filters) {
  return useMockApi ? mockApi.listAuditLogs(filters) : auditLogsApi.listAuditLogs(filters);
}

export function getAuditLog(auditLogId) {
  return useMockApi ? mockApi.getAuditLog(auditLogId) : auditLogsApi.getAuditLog(auditLogId);
}

export function listNotifications() {
  if (useMockApi) return mockApi.listNotifications();
  return Promise.reject(new Error('Notifications are not available from the backend API.'));
}

export function markNotificationRead(notificationId) {
  if (useMockApi) return mockApi.markNotificationRead(notificationId);
  return Promise.reject(new Error('Notifications are not available from the backend API.'));
}

export function markAllNotificationsRead() {
  if (useMockApi) return mockApi.markAllNotificationsRead();
  return Promise.reject(new Error('Notifications are not available from the backend API.'));
}

export const demoAccounts = useMockApi ? mockApi.demoAccounts : [];
