const SESSION_KEY = 'mouna.session.v1';
const API_BASE_URL = (process.env.REACT_APP_API_BASE_URL || '/api').replace(/\/+$/, '');
const AUTH_REFRESH_EXCLUDED_PATHS = new Set(['/auth/login', '/auth/refresh', '/auth/logout']);

let inFlightRefresh = null;

export class ApiError extends Error {
  constructor(message, { code = 'REQUEST_FAILED', details = null, status = 0 } = {}) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.details = details;
    this.status = status;
  }
}

function getStoredSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
  } catch (error) {
    console.error('Unable to read the saved authentication session.', error);
    localStorage.removeItem(SESSION_KEY);
    return null;
  }
}

function persistRefreshedSession(tokens) {
  const latest = getStoredSession();
  if (!latest) return null;
  const updated = {
    ...latest,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken || latest.refreshToken || null
  };
  localStorage.setItem(SESSION_KEY, JSON.stringify(updated));
  window.dispatchEvent(new CustomEvent('mouna:session-refreshed', { detail: updated }));
  return updated;
}

function expireStoredSession(session) {
  if (!session?.accessToken || !getStoredSession()) return;
  localStorage.removeItem(SESSION_KEY);
  window.dispatchEvent(new CustomEvent('mouna:session-expired'));
}

function handleUnauthorized(code, session) {
  if (!session?.accessToken || !['UNAUTHENTICATED', 'UNAUTHORIZED'].includes(code)) return;
  expireStoredSession(session);
}

async function readPayload(response) {
  if (response.status === 204 || response.headers.get('content-length') === '0') return null;
  const text = await response.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new ApiError('The server returned an invalid response.', {
      code: 'INVALID_RESPONSE',
      status: response.status
    });
  }
}

function normalizePath(path) {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return normalized.split('?')[0];
}

async function performTokenRefresh(refreshToken) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ refreshToken })
    });
  } catch (error) {
    throw new ApiError('Could not connect to the server. Check your connection and try again.', {
      code: 'NETWORK_ERROR'
    });
  }

  const payload = await readPayload(response);
  const errorBody = payload?.error || {};
  const data = payload && Object.prototype.hasOwnProperty.call(payload, 'data') ? payload.data : payload;

  if (!response.ok || payload?.success === false || !data?.accessToken) {
    throw new ApiError(errorBody.message || 'Your session expired. Please sign in again.', {
      code: errorBody.code || 'UNAUTHORIZED',
      details: errorBody.details || null,
      status: response.status || 401
    });
  }

  return persistRefreshedSession(data);
}

async function refreshSessionTokens(staleSession) {
  const latest = getStoredSession();
  if (
    latest?.accessToken
    && (latest.accessToken !== staleSession.accessToken
      || (latest.refreshToken && latest.refreshToken !== staleSession.refreshToken))
  ) {
    return latest;
  }

  if (!inFlightRefresh) {
    inFlightRefresh = performTokenRefresh(staleSession.refreshToken).finally(() => {
      inFlightRefresh = null;
    });
  }

  return inFlightRefresh;
}

export async function request(
  path,
  { method = 'GET', body, signal, authenticated = true, suppressSessionExpired = false, _retried = false } = {}
) {
  const session = authenticated ? getStoredSession() : null;
  const normalizedPath = normalizePath(path);
  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
  let response;
  try {
    response = await fetch(url, {
      method,
      signal,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {})
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new ApiError('Could not connect to the server. Check your connection and try again.', {
      code: 'NETWORK_ERROR'
    });
  }

  const payload = await readPayload(response);
  const errorBody = payload?.error || {};
  if (!response.ok || payload?.success === false) {
    const code = errorBody.code || (response.status === 401 ? 'UNAUTHORIZED' : 'REQUEST_FAILED');
    const canSilentRefresh = (
      response.status === 401
      && authenticated
      && !_retried
      && !suppressSessionExpired
      && !AUTH_REFRESH_EXCLUDED_PATHS.has(normalizedPath)
      && Boolean(session?.refreshToken)
    );

    if (canSilentRefresh) {
      try {
        const refreshedSession = await refreshSessionTokens(session);
        if (refreshedSession?.accessToken) {
          return request(path, {
            method,
            body,
            signal,
            authenticated,
            suppressSessionExpired,
            _retried: true
          });
        }
      } catch (refreshError) {
        if (refreshError?.code === 'NETWORK_ERROR') {
          throw refreshError;
        }
        expireStoredSession(session);
        throw refreshError;
      }
    }

    const baseMessage = response.status === 403
      ? errorBody.message || 'You do not have permission to perform this action.'
      : errorBody.message || `Request failed with status ${response.status}.`;
    const fieldMessages = errorBody.details && typeof errorBody.details === 'object'
      ? Object.entries(errorBody.details).map(([field, detail]) => `${field}: ${detail}`).join('; ')
      : '';
    const message = fieldMessages ? `${baseMessage} ${fieldMessages}` : baseMessage;
    if (!suppressSessionExpired) handleUnauthorized(code, session);
    throw new ApiError(message, {
      code,
      details: errorBody.details || null,
      status: response.status
    });
  }

  return payload && Object.prototype.hasOwnProperty.call(payload, 'data') ? payload.data : payload;
}

export const httpClient = { request };
