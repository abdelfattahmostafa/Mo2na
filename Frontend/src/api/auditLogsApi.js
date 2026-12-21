import { request } from './httpClient';

const allowedModules = new Set(['IDENTITY', 'STAFF']);
const allowedActions = new Set([
  'PASSWORD_CHANGED', 'PASSWORD_RESET', 'USER_CREATED', 'USER_UPDATED',
  'USER_ACTIVATED', 'USER_DEACTIVATED', 'USER_REACTIVATED', 'USER_SOFT_DELETED'
]);

export function validateAuditFilters(filters = {}) {
  const { page = 0, size = 20, performedBy, moduleName, actionType, from, to } = filters;
  if (!Number.isInteger(Number(page)) || Number(page) < 0) {
    throw new Error('Page must be zero or greater.');
  }
  if (!Number.isInteger(Number(size)) || Number(size) < 1 || Number(size) > 100) {
    throw new Error('Page size must be between 1 and 100.');
  }
  if (performedBy !== undefined && performedBy !== null && String(performedBy).trim() !== '') {
    const actorValue = String(performedBy).trim();
    const numeric = Number(actorValue);
    const isValidNumericId = /^\d+$/.test(actorValue) && Number.isInteger(numeric) && numeric >= 1;
    const isValidEmployeeId = /^[A-Za-z0-9][A-Za-z0-9-]{1,63}$/.test(actorValue);
    if (!isValidNumericId && !isValidEmployeeId) {
      throw new Error('Actor must be a valid employee ID.');
    }
  }
  if (moduleName && !allowedModules.has(moduleName)) {
    throw new Error('Module must be IDENTITY or STAFF.');
  }
  if (actionType && !allowedActions.has(actionType)) {
    throw new Error('The selected audit action is invalid.');
  }
  if (from && to && new Date(from) > new Date(to)) {
    throw new Error('The start date must be before or equal to the end date.');
  }
}

function toUtcBoundary(value, endOfDay = false) {
  if (!value) return '';
  if (/Z$|[+-]\d{2}:\d{2}$/.test(value)) return new Date(value).toISOString();
  return new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`).toISOString();
}

export async function listAuditLogs(filters = {}) {
  validateAuditFilters(filters);
  const params = new URLSearchParams();
  params.set('page', String(filters.page ?? 0));
  params.set('size', String(filters.size ?? 20));
  ['performedBy', 'moduleName', 'actionType', 'affectedEntityName', 'affectedEntityId', 'search'].forEach((key) => {
    if (filters[key] !== undefined && String(filters[key]).trim() !== '') {
      const normalized = String(filters[key]).trim();
      params.set(key, key === 'affectedEntityId' ? normalized.toUpperCase() : normalized);
    }
  });
  if (filters.from) params.set('from', toUtcBoundary(filters.from));
  if (filters.to) params.set('to', toUtcBoundary(filters.to, true));

  let data;
  try {
    data = await request(`/audit-logs?${params}`);
  } catch (error) {
    if (error.status === 404) {
      error.message = 'The backend audit log endpoints are not implemented yet.';
      error.code = 'AUDIT_API_UNAVAILABLE';
    }
    throw error;
  }
  if (!Array.isArray(data?.items)) {
    throw new Error('The audit log response did not contain an items array.');
  }
  return {
    items: data.items,
    page: Number(data.page ?? filters.page ?? 0),
    size: Number(data.size ?? filters.size ?? 20),
    totalElements: Number(data.totalElements ?? data.items.length),
    totalPages: Number(data.totalPages ?? 0)
  };
}

export function getAuditLog(auditLogId) {
  return request(`/audit-logs/${auditLogId}`);
}
