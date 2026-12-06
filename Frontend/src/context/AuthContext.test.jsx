import { render, screen, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthContext';

const mockNavigate = jest.fn();

jest.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate
}), { virtual: true });

const SESSION_KEY = 'mouna.session.v1';
const savedSession = {
  accessToken: 'valid-jwt-token',
  refreshToken: 'refresh-token',
  user: {
    userId: 1,
    employeeId: 'EMP-00001',
    username: 'owner',
    fullName: 'System Owner',
    role: 'OWNER',
    mustChangePassword: false
  }
};

function StatusProbe() {
  const { isAuthenticated, user, authLoading } = useAuth();
  return (
    <div>
      <span data-testid="auth">{String(isAuthenticated)}</span>
      <span data-testid="loading">{String(authLoading)}</span>
      <span data-testid="emp">{user?.employeeId || 'none'}</span>
    </div>
  );
}

function renderWithAuth() {
  return render(
    <AuthProvider>
      <StatusProbe />
    </AuthProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
  mockNavigate.mockReset();
  global.fetch = jest.fn();
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('keeps saved session when /auth/me fails with a browser reload network abort', async () => {
  localStorage.setItem(SESSION_KEY, JSON.stringify(savedSession));
  global.fetch.mockRejectedValueOnce(new TypeError('Failed to fetch'));

  renderWithAuth();

  await waitFor(() => {
    expect(screen.getByTestId('loading')).toHaveTextContent('false');
  });

  expect(localStorage.getItem(SESSION_KEY)).toContain('valid-jwt-token');
  expect(screen.getByTestId('auth')).toHaveTextContent('true');
  expect(screen.getByTestId('emp')).toHaveTextContent('EMP-00001');
  expect(mockNavigate).not.toHaveBeenCalled();
});

test('aborts /auth/me on pagehide/beforeunload without clearing the session', async () => {
  localStorage.setItem(SESSION_KEY, JSON.stringify(savedSession));
  let capturedSignal;
  global.fetch.mockImplementationOnce((_url, options) => {
    capturedSignal = options?.signal;
    return new Promise((_resolve, reject) => {
      capturedSignal?.addEventListener('abort', () => {
        const error = new Error('Aborted');
        error.name = 'AbortError';
        reject(error);
      });
    });
  });

  renderWithAuth();
  await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(1));

  window.dispatchEvent(new Event('pagehide'));

  expect(capturedSignal?.aborted).toBe(true);
  await Promise.resolve();
  expect(localStorage.getItem(SESSION_KEY)).toContain('valid-jwt-token');
  expect(screen.getByTestId('auth')).toHaveTextContent('true');
  expect(mockNavigate).not.toHaveBeenCalled();
});

test('clears saved session and redirects to /login when /auth/me returns 401 unauthorized', async () => {
  localStorage.setItem(SESSION_KEY, JSON.stringify(savedSession));
  global.fetch.mockResolvedValueOnce({
    status: 401,
    ok: false,
    headers: { get: () => null },
    text: async () => JSON.stringify({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' }
    })
  });

  renderWithAuth();

  await waitFor(() => {
    expect(mockNavigate).toHaveBeenCalledWith(
      '/login',
      expect.objectContaining({
        replace: true,
        state: { sessionMessage: 'Your session expired. Please sign in again.' }
      })
    );
  });

  expect(localStorage.getItem(SESSION_KEY)).toBeNull();
  expect(screen.getByTestId('auth')).toHaveTextContent('false');
});
