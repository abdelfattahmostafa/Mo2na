import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import LoginPage from './LoginPage';

const mockNavigate = jest.fn();
const mockLogin = jest.fn();

jest.mock('react-router-dom', () => ({
  Navigate: () => null,
  useLocation: () => ({ state: null }),
  useNavigate: () => mockNavigate
}), { virtual: true });

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    login: mockLogin,
    isAuthenticated: false,
    user: null
  })
}));

jest.mock('../context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: jest.fn() })
}));

beforeEach(() => {
  jest.useFakeTimers();
  sessionStorage.clear();
  mockNavigate.mockReset();
  mockLogin.mockReset();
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
  expect(screen.getByRole('img', { name: 'Illustration of a chef kitchen pass and pantry' })).toBeInTheDocument();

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
