const forbiddenKeys = new Set([
  'password',
  'passwordhash',
  'newpassword',
  'currentpassword',
  'temporarypassword',
  'confirmpassword',
  'accesstoken',
  'refreshtoken',
  'token',
  'secret',
  'credential'
]);

export function isSensitiveAuditKey(key) {
  const normalized = String(key).toLowerCase().replace(/[^a-z0-9]/g, '');
  return forbiddenKeys.has(normalized);
}

export function sanitizeAuditValues(value) {
  if (Array.isArray(value)) return value.map(sanitizeAuditValues);
  if (!value || typeof value !== 'object') return value ?? null;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !isSensitiveAuditKey(key))
      .map(([key, entry]) => [key, sanitizeAuditValues(entry)])
  );
}
