import { request } from './httpClient';

function normalizeUser(user) {
  return {
    ...user,
    userId: Number(user.userId),
    employeeId: user.employeeId,
    accountStatus: user.accountStatus,
    mustChangePassword: Boolean(user.mustChangePassword)
  };
}

export async function listUsers({
  page = 0,
  size = 20,
  search = '',
  role = '',
  status = '',
  includeDeleted = false,
  sort = 'createdAt',
  direction = 'desc'
} = {}) {
  if (!Number.isInteger(Number(page)) || Number(page) < 0) {
    throw new Error('Page must be zero or greater.');
  }
  if (!Number.isInteger(Number(size)) || Number(size) < 1 || Number(size) > 100) {
    throw new Error('Page size must be between 1 and 100.');
  }
  const params = new URLSearchParams({
    page: String(page),
    size: String(size),
    includeDeleted: String(Boolean(includeDeleted)),
    sort,
    direction
  });
  if (search.trim()) params.set('search', search.trim());
  if (role) params.set('role', role);
  if (status) params.set('accountStatus', status);
  let data;
  try {
    data = await request(`/users?${params}`);
  } catch (error) {
    if (error.status === 404) {
      error.message = 'The backend does not provide GET /api/users yet. Add the staff collection endpoint to load accounts.';
      error.code = 'STAFF_LIST_UNAVAILABLE';
    }
    throw error;
  }
  const items = Array.isArray(data) ? data : data?.items || data?.content;
  if (!Array.isArray(items)) {
    throw new Error('The staff list response did not contain an items array.');
  }
  return {
    items: items.map(normalizeUser),
    page: Number(data?.page ?? data?.number ?? page),
    size: Number(data?.size ?? data?.pageSize ?? size),
    totalElements: Number(data?.totalElements ?? items.length),
    totalPages: Number(data?.totalPages ?? Math.ceil(items.length / size)),
    summary: data?.summary || null
  };
}

export async function createUser({ fullName, role }) {
  const result = await request('/users', { method: 'POST', body: { fullName, role } });
  return {
    user: normalizeUser(result),
    temporaryPassword: result.temporaryPassword
  };
}

export async function updateUser(userId, { fullName, role }) {
  return normalizeUser(await request(`/users/${userId}`, {
    method: 'PUT',
    body: { fullName, role }
  }));
}

export function changeAccountStatus(userId, accountStatus) {
  return request(`/users/${userId}/status`, {
    method: 'PATCH',
    body: { accountStatus }
  });
}

export async function resetPassword(userId) {
  const result = await request(`/users/${userId}/reset-password`, { method: 'POST' });
  return { user: { userId: Number(result.userId) }, temporaryPassword: result.temporaryPassword };
}

export function softDeleteUser(userId) {
  return request(`/users/${userId}`, { method: 'DELETE' });
}
