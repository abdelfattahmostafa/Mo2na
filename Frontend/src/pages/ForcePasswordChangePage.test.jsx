import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ForcePasswordChangePage from './ForcePasswordChangePage';

const mockNavigate = jest.fn();
const mockChangePassword = jest.fn();
const mockLogout = jest.fn();
let mockUser = { userId: 5, fullName: 'Salma Fathy', role: 'MANAGER', mustChangePassword: true };

jest.mock('react-router-dom', () => ({
  Navigate: ({ to }) => <div data-testid="redirect" data-to={to} />,
  useNavigate: () => mockNavigate
}), { virtual: true });

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: mockUser,
    changePassword: mockChangePassword,
    logout: mockLogout
  })
}));

jest.mock('../context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'dark', toggleTheme: jest.fn() })
}));

beforeEach(() => {
  mockNavigate.mockReset();
  mockChangePassword.mockReset();
  mockLogout.mockReset();
  mockUser = { userId: 5, fullName: 'Salma Fathy', role: 'MANAGER', mustChangePassword: true };
});

test('enforces the backend 8-character minimum, provides eye toggles on all 3 fields, omits Back to workspace, and accepts valid 8-character passwords', async () => {
  mockChangePassword.mockResolvedValueOnce({ userId: 5, mustChangePassword: false });
  render(<ForcePasswordChangePage />);

  expect(screen.queryByRole('button', { name: /Back to workspace/i })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Show current password' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Show new password' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Show confirm password' })).toBeInTheDocument();
  expect(screen.getByPlaceholderText('At least 8 characters')).toBeInTheDocument();
  expect(screen.getByText('Use 8+ characters')).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'TempPass1!' } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'short77' } });
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'short77' } });
  fireEvent.click(screen.getByRole('button', { name: 'Update password' }));

  expect(screen.getByRole('alert')).toHaveTextContent('New password must be at least 8 characters.');
  expect(mockChangePassword).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'valid123' } });
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'valid123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Update password' }));

  await waitFor(() => {
    expect(mockChangePassword).toHaveBeenCalledWith('TempPass1!', 'valid123', 'valid123');
    expect(mockNavigate).toHaveBeenCalledWith('/accounts', { replace: true });
  });
});

test('rejects passwords exceeding the backend 72-character maximum', () => {
  render(<ForcePasswordChangePage />);

  const oversized = 'a'.repeat(73);
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'TempPass1!' } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: oversized } });
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: oversized } });
  fireEvent.click(screen.getByRole('button', { name: 'Update password' }));

  expect(screen.getByRole('alert')).toHaveTextContent('New password must not exceed 72 characters.');
  expect(mockChangePassword).not.toHaveBeenCalled();
});

test('preserves forced-only redirect guard when mustChangePassword is false or user is OWNER', () => {
  mockUser = { userId: 1, fullName: 'System Owner', role: 'OWNER', mustChangePassword: false };
  render(<ForcePasswordChangePage />);
  expect(screen.getByTestId('redirect')).toHaveAttribute('data-to', '/accounts');
});
