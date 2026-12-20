const SESSION_KEY = 'mouna.session.v1';
const API_BASE_URL = (process.env.REACT_APP_API_BASE_URL || '/api').replace(/\/+$/, '');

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

function handleUnauthorized(code, session) {
  if (!session?.accessToken || !['UNAUTHENTICATED', 'UNAUTHORIZED'].includes(code)) return;
  localStorage.removeItem(SESSION_KEY);
  window.dispatchEvent(new CustomEvent('mouna:session-expired'));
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

export async function request(path, { method = 'GET', body, signal, authenticated = true, suppressSessionExpired = false } = {}) {
  const session = authenticated ? getStoredSession() : null;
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
