import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import LoginPage from './LoginPage';

const mockNavigate = jest.fn();
const mockLogin = jest.fn();
let mockAuthState = {
  login: mockLogin,
  isAuthenticated: false,
  user: null,
  authLoading: false
};

jest.mock('react-router-dom', () => ({
  Navigate: () => null,
  useLocation: () => ({ state: null }),
  useNavigate: () => mockNavigate
}), { virtual: true });

jest.mock('../context/AuthContext', () => ({
  useAuth: () => mockAuthState
}));

jest.mock('../context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: jest.fn() })
}));

beforeEach(() => {
  jest.useFakeTimers();
  sessionStorage.clear();
  mockNavigate.mockReset();
  mockLogin.mockReset();
  mockAuthState = {
    login: mockLogin,
    isAuthenticated: false,
    user: null,
    authLoading: false
  };
});

afterEach(() => {
  jest.useRealTimers();
});

test('preserves caret position during mid-string Employee ID edits and normalizes on blur and submit', async () => {
  mockLogin.mockResolvedValueOnce({ userId: 2, role: 'MANAGER', mustChangePassword: false });
  render(<LoginPage />);

  const usernameInput = screen.getByLabelText('Username');
  const employeeIdInput = screen.getByLabelText('Employee ID');
  const passwordInput = screen.getByLabelText('Password');

  expect(usernameInput).toHaveAttribute('placeholder', 'e.g. ab001');
  const illustration = screen.getByRole('img', { name: 'Illustration of a chef kitchen pass and pantry' });
  expect(illustration).toBeInTheDocument();
  expect(illustration.closest('.login-visual-inner')).toBeInTheDocument();
  expect(illustration.querySelector('[data-layer="backsplash"]')).not.toBeInTheDocument();
  expect(illustration.querySelector('[data-layer="lighting"]')).toBeInTheDocument();
  expect(illustration.querySelectorAll('.art-lamp-pool')).toHaveLength(2);
  expect(illustration.querySelector('.art-lamp-spill')).not.toBeInTheDocument();
  expect(illustration.querySelector('.art-ambient-bounce')).toBeInTheDocument();
  expect(illustration.querySelector('[data-layer="midground-shelf"]')).toBeInTheDocument();
  expect(illustration.querySelector('[data-layer="foreground-counter"]')).toBeInTheDocument();
  expect(illustration.querySelectorAll('.art-steam, .art-steam-alt')).toHaveLength(3);
  expect(document.querySelector('.login-brand-row .brand-contour-svg')).not.toBeInTheDocument();

  // Mid-string edit: start with MGR-00001, delete G after M, type lowercase 'g' then 'r' in the middle
  fireEvent.change(employeeIdInput, { target: { value: 'MGR-00001' } });
  employeeIdInput.setSelectionRange(1, 2);
  fireEvent.change(employeeIdInput, { target: { value: 'MR-00001', selectionStart: 1, selectionEnd: 1 } });
  employeeIdInput.setSelectionRange(1, 1);
  fireEvent.change(employeeIdInput, { target: { value: 'MgR-00001', selectionStart: 2, selectionEnd: 2 } });
  expect(employeeIdInput).toHaveValue('MgR-00001');
  expect(employeeIdInput.selectionStart).toBe(2);
  fireEvent.change(employeeIdInput, { target: { value: 'MgrR-00001', selectionStart: 3, selectionEnd: 3 } });
  expect(employeeIdInput).toHaveValue('MgrR-00001');
  expect(employeeIdInput.selectionStart).toBe(3);

  fireEvent.change(usernameInput, { target: { value: '  ZK001  ' } });
  fireEvent.change(employeeIdInput, { target: { value: ' mgr-00002 ' } });
  fireEvent.blur(employeeIdInput);
  expect(employeeIdInput).toHaveValue('MGR-00002');
  fireEvent.change(passwordInput, { target: { value: 'Secret123!' } });

  // Also ensure submit normalizes even if spaces/lowercase were typed without blurring
  fireEvent.change(employeeIdInput, { target: { value: ' mgr - 00002 ' } });
  fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

  await waitFor(() => {
    expect(mockLogin).toHaveBeenCalledWith({
      username: 'zk001',
      employeeId: 'MGR-00002',
      password: 'Secret123!'
    });
    expect(mockNavigate).toHaveBeenCalledWith('/accounts', { replace: true });
  });
});

test('displays Caps Lock indicator when CapsLock modifier is active on Password field', () => {
  render(<LoginPage />);
  const passwordInput = screen.getByLabelText('Password');

  expect(screen.queryByText('Caps Lock is on')).not.toBeInTheDocument();

  fireEvent.keyDown(passwordInput, {
    key: 'A',
    getModifierState: (key) => key === 'CapsLock'
  });
  // Synthetic KeyboardEvent in Testing Library forwards modifier CapsLock via boolean flag `modifierCapsLock`
  fireEvent.keyDown(passwordInput, { key: 'A', modifierCapsLock: true });
  expect(screen.getByText('Caps Lock is on')).toBeInTheDocument();

  fireEvent.blur(passwordInput);
  expect(screen.queryByText('Caps Lock is on')).not.toBeInTheDocument();
});

test('renders live countdown on 423 ACCOUNT_LOCKED and clears when another employee types', async () => {
  const lockedError = new Error('Account is temporarily locked due to multiple failed login attempts.');
  lockedError.status = 423;
  lockedError.code = 'ACCOUNT_LOCKED';
  lockedError.details = { remainingSeconds: 65 };
  mockLogin.mockRejectedValueOnce(lockedError);

  render(<LoginPage />);

  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'zk001' } });
  fireEvent.change(screen.getByLabelText('Employee ID'), { target: { value: 'MGR-00001' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrongpass' } });
  fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

  await waitFor(() => {
    expect(screen.getByRole('alert')).toHaveTextContent('Account temporarily locked');
  });
  expect(screen.getByRole('alert')).toHaveTextContent('01:05');
  expect(screen.getByRole('button', { name: 'Locked · 01:05' })).toBeDisabled();

  act(() => {
    jest.advanceTimersByTime(2000);
  });
  expect(screen.getByRole('alert')).toHaveTextContent('01:03');

  // Another staff member typing their username on a shared terminal clears the lockout immediately
  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'on001' } });
  expect(screen.queryByText('Account temporarily locked')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: /sign in/i })).toBeEnabled();
});

test('persists remaining lockout countdown across a LoginPage refresh', async () => {
  const lockedError = new Error('Account is temporarily locked due to multiple failed login attempts.');
  lockedError.status = 423;
  lockedError.code = 'ACCOUNT_LOCKED';
  lockedError.details = { remainingSeconds: 90 };
  mockLogin.mockRejectedValueOnce(lockedError);

  const { unmount } = render(<LoginPage />);

  fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'zk001' } });
  fireEvent.change(screen.getByLabelText('Employee ID'), { target: { value: 'MGR-00001' } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrongpass' } });
  fireEvent.click(screen.getByRole('button', { name: /sign in/i }));

  await waitFor(() => {
    expect(screen.getByRole('alert')).toHaveTextContent('01:30');
  });

  act(() => {
    jest.advanceTimersByTime(15000);
  });

  // Simulate refreshing the login page 15 seconds later
  unmount();
  render(<LoginPage />);

  expect(screen.getByLabelText('Username')).toHaveValue('zk001');
  expect(screen.getByLabelText('Employee ID')).toHaveValue('MGR-00001');
  expect(screen.getByRole('alert')).toHaveTextContent('01:15');
  expect(screen.getByRole('button', { name: 'Locked · 01:15' })).toBeDisabled();
});

test('auto-focuses Username, sets mobile enterKeyHint attributes, and moves focus on Enter without premature submit', async () => {
  mockLogin.mockResolvedValueOnce({ userId: 2, role: 'MANAGER', mustChangePassword: false });
  render(<LoginPage />);

  const usernameInput = screen.getByLabelText('Username');
  const employeeIdInput = screen.getByLabelText('Employee ID');
  const passwordInput = screen.getByLabelText('Password');

  expect(document.activeElement).toBe(usernameInput);
  expect(usernameInput).toHaveAttribute('enterkeyhint', 'next');
  expect(employeeIdInput).toHaveAttribute('enterkeyhint', 'next');
  expect(passwordInput).toHaveAttribute('enterkeyhint', 'go');

  fireEvent.change(usernameInput, { target: { value: 'zk001' } });
  const usernameEnterPrevented = !fireEvent.keyDown(usernameInput, { key: 'Enter' });
  expect(usernameEnterPrevented).toBe(true);
  expect(document.activeElement).toBe(employeeIdInput);
  expect(mockLogin).not.toHaveBeenCalled();

  fireEvent.change(employeeIdInput, { target: { value: 'MGR-00002' } });
  const employeeIdEnterPrevented = !fireEvent.keyDown(employeeIdInput, { key: 'Enter' });
  expect(employeeIdEnterPrevented).toBe(true);
  expect(document.activeElement).toBe(passwordInput);
  expect(mockLogin).not.toHaveBeenCalled();

  fireEvent.change(passwordInput, { target: { value: 'Secret123!' } });
  const passwordEnterPrevented = !fireEvent.keyDown(passwordInput, { key: 'Enter' });
  expect(passwordEnterPrevented).toBe(false);
  fireEvent.submit(passwordInput.closest('form'));

  await waitFor(() => {
    expect(mockLogin).toHaveBeenCalledWith({
      username: 'zk001',
      employeeId: 'MGR-00002',
      password: 'Secret123!'
    });
    expect(mockNavigate).toHaveBeenCalledWith('/accounts', { replace: true });
  });
  // Remains in submitting state on success until navigation unmounts to prevent button flicker
  expect(screen.getByRole('button', { name: /signing in/i })).toBeDisabled();
  expect(screen.getByRole('button', { name: /signing in/i })).toHaveAttribute('aria-busy', 'true');
});

test('prevents duplicate login requests, locks controls mid-request, and resets cleanly on failure', async () => {
  let rejectFirstAttempt;
  mockLogin.mockImplementationOnce(() => new Promise((_, reject) => {
    rejectFirstAttempt = reject;
  }));

  render(<LoginPage />);

  const usernameInput = screen.getByLabelText('Username');
  const employeeIdInput = screen.getByLabelText('Employee ID');
  const passwordInput = screen.getByLabelText('Password');
  const passwordToggle = screen.getByRole('button', { name: 'Show password' });
  const submitButton = screen.getByRole('button', { name: /sign in/i });
  const form = usernameInput.closest('form');

  fireEvent.change(usernameInput, { target: { value: 'zk001' } });
  fireEvent.change(employeeIdInput, { target: { value: 'MGR-00002' } });
  fireEvent.change(passwordInput, { target: { value: 'WrongPass1!' } });

  // Fire rapid double-click and duplicate Enter/submit synchronously before React re-renders
  fireEvent.click(submitButton);
  fireEvent.click(submitButton);
  fireEvent.submit(form);

  expect(mockLogin).toHaveBeenCalledTimes(1);
  expect(submitButton).toBeDisabled();
  expect(submitButton).toHaveAttribute('aria-busy', 'true');
  expect(submitButton).toHaveTextContent('Signing in...');
  expect(submitButton.querySelector('.login-spinner')).toBeInTheDocument();
  expect(usernameInput).toBeDisabled();
  expect(employeeIdInput).toBeDisabled();
  expect(passwordInput).toBeDisabled();
  expect(passwordToggle).toBeDisabled();

  // Reject request and ensure form controls and submit lock cleanly reset for retry
  rejectFirstAttempt(new Error('Invalid credentials.'));

  await waitFor(() => {
    expect(screen.getByRole('alert')).toHaveTextContent('Invalid credentials.');
  });
  expect(submitButton).toBeEnabled();
  expect(submitButton).toHaveAttribute('aria-busy', 'false');
  expect(submitButton).toHaveTextContent('Sign In');
  expect(usernameInput).toBeEnabled();
  expect(employeeIdInput).toBeEnabled();
  expect(passwordInput).toBeEnabled();
  expect(passwordToggle).toBeEnabled();
});

test('shows branded WorkspaceLoader on Login page while auth is loading or during a browser refresh', () => {
  mockAuthState = {
    login: mockLogin,
    isAuthenticated: false,
    user: null,
    authLoading: true
  };
  const { unmount } = render(<LoginPage />);
  expect(screen.getByRole('status', { name: 'Preparing your workspace…' })).toBeInTheDocument();
  unmount();

  mockAuthState = {
    login: mockLogin,
    isAuthenticated: false,
    user: null,
    authLoading: false
  };
  const originalGetEntriesByType = window.performance.getEntriesByType;
  window.performance.getEntriesByType = jest.fn(() => [{ type: 'reload' }]);
  try {
    render(<LoginPage />);
    expect(screen.getByRole('status', { name: 'Preparing your workspace…' })).toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(350);
    });

    const usernameInput = screen.getByLabelText('Username');
    expect(usernameInput).toBeInTheDocument();
    expect(document.activeElement).toBe(usernameInput);
  } finally {
    window.performance.getEntriesByType = originalGetEntriesByType;
  }
});
