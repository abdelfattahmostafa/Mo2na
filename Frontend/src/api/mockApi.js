import { sanitizeAuditValues } from './auditSafety';

const STORAGE_KEY = 'mouna.mock-api.v1';
const SESSION_KEY = 'mouna.session.v1';
const latency = 180;

const demoUsers = [
  { userId: 1, employeeId: 'OWN-00001', username: 'owner', fullName: 'Mariam Hassan', role: 'OWNER', accountStatus: 'ACTIVE', mustChangePassword: false },
  { userId: 2, employeeId: 'MGR-00002', username: 'manager', fullName: 'Omar Nabil', role: 'MANAGER', accountStatus: 'ACTIVE', mustChangePassword: false },
  { userId: 3, employeeId: 'CSH-00003', username: 'cashier', fullName: 'Nour Adel', role: 'CASHIER', accountStatus: 'ACTIVE', mustChangePassword: false },
  { userId: 4, employeeId: 'STK-00004', username: 'storekeeper', fullName: 'Youssef Samir', role: 'STOREKEEPER', accountStatus: 'ACTIVE', mustChangePassword: false },
  { userId: 5, employeeId: 'MGR-00005', username: 'manager.new', fullName: 'Salma Fathy', role: 'MANAGER', accountStatus: 'ACTIVE', mustChangePassword: true },
  { userId: 6, employeeId: 'CSH-00006', username: 'cashier.new', fullName: 'Laila Mostafa', role: 'CASHIER', accountStatus: 'ACTIVE', mustChangePassword: true },
  { userId: 7, employeeId: 'STK-00007', username: 'storekeeper.new', fullName: 'Karim Tarek', role: 'STOREKEEPER', accountStatus: 'ACTIVE', mustChangePassword: true }
];

const demoPasswords = {
  owner: 'MounaOwner1!',
  manager: 'MounaManager1!',
  cashier: 'MounaCashier1!',
  storekeeper: 'MounaStore1!',
  'manager.new': 'TempManager1!',
  'cashier.new': 'TempCashier1!',
  'storekeeper.new': 'TempStore1!'
};

const initialState = () => ({
  nextUserId: 8,
  nextAuditLogId: 1,
  users: demoUsers.map((user, index) => ({
    ...user,
    createdAt: new Date(Date.now() - (index + 2) * 86400000).toISOString(),
    createdBy: index === 0 ? null : 1,
    updatedAt: null,
    updatedBy: null,
    deletedAt: null,
    deletedBy: null
  })),
  passwords: { ...demoPasswords },
  auditLogs: [],
  notifications: demoUsers.map((user, index) => ({
    notificationId: index + 1,
    userId: user.userId,
    title: 'Welcome to Mou’na',
    message: 'Your staff workspace is ready.',
    createdAt: new Date().toISOString(),
    read: false
  }))
});

function readState() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (!stored) return initialState();
  try {
    return { ...initialState(), ...JSON.parse(stored) };
  } catch (error) {
    console.error('Unable to read mock API state.', error);
    throw new Error('Stored mock API data is invalid. Reset the mock API state and reload.');
  }
}

let state = readState();

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function wait() {
  return new Promise((resolve) => window.setTimeout(resolve, latency));
}

function getActor() {
  return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null')?.user || null;
}

function recordAudit(moduleName, actionType, userId, oldValues = null, newValues = null) {
  const entry = {
    auditLogId: state.nextAuditLogId++,
    performedBy: getActor()?.userId ?? null,
    moduleName,
    actionType,
    affectedEntityName: 'User',
    affectedEntityId: String(userId),
    oldValues: sanitizeAuditValues(oldValues),
    newValues: sanitizeAuditValues(newValues),
    performedAt: new Date().toISOString()
  };
  state.auditLogs.unshift(entry);
  persist();
}

function fail(code, message) {
  const error = new Error(message);
  error.code = code;
  throw error;
}

function generateTemporaryPassword() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$';
  const random = new Uint32Array(14);
  window.crypto.getRandomValues(random);
  return Array.from(random, (value) => alphabet[value % alphabet.length]).join('');
}

function getUser(userId) {
  const user = state.users.find((item) => item.userId === Number(userId));
  if (!user) fail('USER_NOT_FOUND', 'The account could not be found.');
  return user;
}

function assertCanManage(user) {
  const actor = getActor();
  const roleAllowed = actor?.role === 'OWNER'
    ? user.role === 'MANAGER'
    : actor?.role === 'MANAGER' && ['CASHIER', 'STOREKEEPER'].includes(user.role);
  if (!roleAllowed || user.userId === actor?.userId) {
    fail('FORBIDDEN', 'You are not allowed to manage this account.');
  }
}

export const demoAccounts = demoUsers.map(({ username, employeeId, role, mustChangePassword }) => ({
  username,
  employeeId,
  role,
  password: demoPasswords[username],
  mustChangePassword
}));

export async function login({ username, employeeId, password }) {
  await wait();
  const user = state.users.find(
    (item) => item.username.toLowerCase() === username.trim().toLowerCase()
      && item.employeeId.toLowerCase() === employeeId.trim().toLowerCase()
  );
  if (!user || state.passwords[user.username] !== password) {
    fail('INVALID_CREDENTIALS', 'Those credentials do not match an account.');
  }
  if (user.accountStatus !== 'ACTIVE') {
    fail('ACCOUNT_UNAVAILABLE', `This account is ${user.accountStatus.toLowerCase()}. Contact an administrator.`);
  }
  return { ...user, mustChangePassword: user.role !== 'OWNER' && user.mustChangePassword };
}

export async function changePassword(userId, currentPassword, newPassword) {
  await wait();
  const user = getUser(userId);
  if (state.passwords[user.username] !== currentPassword) {
    fail('INVALID_CURRENT_PASSWORD', 'Current password is incorrect.');
  }
  if (newPassword === currentPassword) {
    fail('PASSWORD_REUSE', 'New password must be different from your current password.');
  }
  state.passwords[user.username] = newPassword;
  user.mustChangePassword = false;
  user.updatedAt = new Date().toISOString();
  user.updatedBy = user.userId;
  recordAudit('IDENTITY', 'PASSWORD_CHANGED', user.userId, null, { mustChangePassword: false });
  persist();
  return { ...user };
}

export async function listUsers() {
  await wait();
  return state.users.map(({ ...user }) => user);
}

export async function createUser(input) {
  await wait();
  if (state.users.some((user) => user.username.toLowerCase() === input.username.trim().toLowerCase())) {
    fail('USERNAME_EXISTS', 'That username is already in use.');
  }
  if (state.users.some((user) => user.employeeId.toLowerCase() === input.employeeId.trim().toLowerCase())) {
    fail('EMPLOYEE_ID_EXISTS', 'That employee ID is already in use.');
  }
  const actorRole = getActor()?.role;
  const roleAllowed = actorRole === 'OWNER'
    ? input.role === 'MANAGER'
    : actorRole === 'MANAGER' && ['CASHIER', 'STOREKEEPER'].includes(input.role);
  if (!roleAllowed) {
    fail('FORBIDDEN', 'You are not allowed to create an account with this role.');
  }
  const now = new Date().toISOString();
  const user = {
    userId: state.nextUserId++,
    employeeId: input.employeeId.trim(),
    username: input.username.trim(),
    fullName: input.fullName.trim(),
    role: input.role,
    accountStatus: 'ACTIVE',
    mustChangePassword: input.role !== 'OWNER',
    createdAt: now,
    createdBy: getActor()?.userId ?? null,
    updatedAt: null,
    updatedBy: null,
    deletedAt: null,
    deletedBy: null
  };
  const temporaryPassword = generateTemporaryPassword();
  state.users.push(user);
  state.passwords[user.username] = temporaryPassword;
  recordAudit('STAFF', 'USER_CREATED', user.userId, null, {
    employeeId: user.employeeId, username: user.username, fullName: user.fullName, role: user.role
  });
  persist();
  return { user: { ...user }, temporaryPassword };
}

export async function updateUser(userId, updates) {
  await wait();
  const user = getUser(userId);
  assertCanManage(user);
  if (user.accountStatus === 'DELETED') fail('INVALID_STATUS', 'Deleted accounts cannot be changed.');
  const oldValues = { fullName: user.fullName, role: user.role, employeeId: user.employeeId };
  const actorRole = getActor()?.role;
  const roleAllowed = actorRole === 'OWNER'
    ? updates.role === 'MANAGER'
    : actorRole === 'MANAGER' && ['CASHIER', 'STOREKEEPER'].includes(updates.role);
  if (!roleAllowed) fail('FORBIDDEN', 'You are not allowed to assign this role.');
  Object.assign(user, { fullName: updates.fullName.trim(), role: updates.role });
  if (oldValues.role !== user.role) {
    const prefixes = { OWNER: 'OWN', MANAGER: 'MGR', CASHIER: 'CSH', STOREKEEPER: 'STK' };
    user.employeeId = `${prefixes[user.role]}-${String(user.userId).padStart(5, '0')}`;
  }
  if (user.role === 'OWNER') user.mustChangePassword = false;
  user.updatedAt = new Date().toISOString();
  user.updatedBy = getActor()?.userId ?? null;
  const newValues = { fullName: user.fullName, role: user.role, employeeId: user.employeeId };
  recordAudit('STAFF', 'USER_UPDATED', user.userId, oldValues, newValues);
  persist();
  return { ...user };
}

export async function changeAccountStatus(userId, nextStatus) {
  await wait();
  const user = getUser(userId);
  assertCanManage(user);
  if (user.accountStatus === 'DELETED') fail('INVALID_STATUS', 'Deleted accounts cannot be reactivated.');
  if (user.userId === getActor()?.userId) fail('INVALID_STATUS', 'You cannot change your own account status.');
  const oldStatus = user.accountStatus;
  user.accountStatus = nextStatus;
  user.updatedAt = new Date().toISOString();
  user.updatedBy = getActor()?.userId ?? null;
  const action = nextStatus === 'ACTIVE'
    ? (oldStatus === 'DEACTIVATED' ? 'USER_REACTIVATED' : 'USER_ACTIVATED')
    : 'USER_DEACTIVATED';
  recordAudit('STAFF', action, user.userId, { accountStatus: oldStatus }, { accountStatus: nextStatus });
  persist();
  return { ...user };
}

export async function resetPassword(userId) {
  await wait();
  const user = getUser(userId);
  assertCanManage(user);
  if (user.accountStatus === 'DELETED') fail('INVALID_STATUS', 'Deleted accounts cannot have passwords reset.');
  const temporaryPassword = generateTemporaryPassword();
  state.passwords[user.username] = temporaryPassword;
  user.mustChangePassword = user.role !== 'OWNER';
  user.updatedAt = new Date().toISOString();
  user.updatedBy = getActor()?.userId ?? null;
  recordAudit('IDENTITY', 'PASSWORD_RESET', user.userId, null, { mustChangePassword: user.mustChangePassword });
  persist();
  return { user: { ...user }, temporaryPassword };
}

export async function softDeleteUser(userId) {
  await wait();
  const user = getUser(userId);
  assertCanManage(user);
  if (user.userId === getActor()?.userId) fail('INVALID_STATUS', 'You cannot delete your own account.');
  if (user.accountStatus === 'DELETED') fail('INVALID_STATUS', 'This account has already been deleted.');
  const now = new Date().toISOString();
  const oldValues = { accountStatus: user.accountStatus };
  user.accountStatus = 'DELETED';
  user.deletedAt = now;
  user.deletedBy = getActor()?.userId ?? null;
  user.updatedAt = now;
  user.updatedBy = getActor()?.userId ?? null;
  recordAudit('STAFF', 'USER_SOFT_DELETED', user.userId, oldValues, { accountStatus: 'DELETED' });
  persist();
}

export async function listAuditLogs(filters = {}) {
  await wait();
  if (!['OWNER', 'MANAGER'].includes(getActor()?.role)) {
    fail('FORBIDDEN', 'Only Owners and Managers can view audit records.');
  }
  const { page = 0, size = 20 } = filters;
  if (!Number.isInteger(Number(page)) || Number(page) < 0 || !Number.isInteger(Number(size)) || Number(size) < 1 || Number(size) > 100) {
    fail('INVALID_REQUEST', 'Page must be zero or greater and size must be between 1 and 100.');
  }
  if (filters.from && filters.to && new Date(filters.from) > new Date(filters.to)) {
    fail('INVALID_DATE_RANGE', 'The start date must be before or equal to the end date.');
  }
  let items = [...state.auditLogs].sort((a, b) => (
    new Date(b.performedAt) - new Date(a.performedAt) || b.auditLogId - a.auditLogId
  ));
  items = items.filter((item) => {
    const actor = state.users.find((user) => user.userId === item.performedBy);
    const actorMatches = !filters.performedBy || (() => {
      const target = String(filters.performedBy).trim();
      if (String(item.performedBy) === target) return true;
      return actor?.employeeId === target;
    })();
    const searchTerm = (filters.search || '').trim().toLowerCase();
    const searchMatches = !searchTerm || [
      item.moduleName,
      item.actionType,
      item.actionType?.replaceAll('_', ' '),
      item.affectedEntityName,
      item.affectedEntityId,
      actor?.fullName,
      actor?.employeeId,
      actor?.username,
      item.performedBy == null ? 'system' : ''
    ].some((value) => String(value || '').toLowerCase().includes(searchTerm));
    return (
      actorMatches
      && searchMatches
      && (!filters.moduleName || item.moduleName === filters.moduleName)
      && (!filters.actionType || item.actionType === filters.actionType)
      && (!filters.affectedEntityName || item.affectedEntityName.toLowerCase().includes(filters.affectedEntityName.toLowerCase()))
      && (!filters.affectedEntityId || item.affectedEntityId.toLowerCase().includes(filters.affectedEntityId.toLowerCase()))
      && (!filters.from || new Date(item.performedAt) >= new Date(filters.from))
      && (!filters.to || new Date(item.performedAt) <= new Date(filters.to))
    );
  });
  const start = Number(page) * Number(size);
  return {
    items: items.slice(start, start + Number(size)),
    page: Number(page),
    size: Number(size),
    totalElements: items.length,
    totalPages: Math.ceil(items.length / Number(size))
  };
}

export async function getAuditLog(auditLogId) {
  await wait();
  if (!['OWNER', 'MANAGER'].includes(getActor()?.role)) {
    fail('FORBIDDEN', 'Only Owners and Managers can view audit records.');
  }
  const item = state.auditLogs.find((entry) => entry.auditLogId === Number(auditLogId));
  if (!item) fail('AUDIT_LOG_NOT_FOUND', 'This audit record no longer exists.');
  return { ...item };
}

export async function listNotifications() {
  await wait();
  const user = getActor();
  if (!user) fail('UNAUTHENTICATED', 'Sign in to view notifications.');
  return state.notifications
    .filter((notification) => notification.userId === user.userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map((notification) => ({ ...notification }));
}

export async function markNotificationRead(notificationId) {
  await wait();
  const user = getActor();
  if (!user) fail('UNAUTHENTICATED', 'Sign in to update notifications.');
  const notification = state.notifications.find((item) => (
    item.notificationId === Number(notificationId) && item.userId === user.userId
  ));
  if (!notification) fail('NOTIFICATION_NOT_FOUND', 'This notification could not be found.');
  notification.read = true;
  persist();
  return { ...notification };
}

export async function markAllNotificationsRead() {
  await wait();
  const user = getActor();
  if (!user) fail('UNAUTHENTICATED', 'Sign in to update notifications.');
  state.notifications.forEach((notification) => {
    if (notification.userId === user.userId) notification.read = true;
  });
  persist();
  return listNotificationsWithoutDelay(user.userId);
}

function listNotificationsWithoutDelay(userId) {
  return state.notifications
    .filter((notification) => notification.userId === userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map((notification) => ({ ...notification }));
}

export function resetMockApi() {
  state = initialState();
  persist();
  localStorage.removeItem(SESSION_KEY);
}
