import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import ForcePasswordChangePage from './ForcePasswordChangePage';

const mockNavigate = jest.fn();
const mockChangePassword = jest.fn();
const mockLogout = jest.fn();

jest.mock('react-router-dom', () => ({
  Navigate: () => null,
  useNavigate: () => mockNavigate
}), { virtual: true });

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { userId: 5, fullName: 'Salma Fathy', role: 'MANAGER', mustChangePassword: true },
    changePassword: mockChangePassword,
    logout: mockLogout
  })
}));

jest.mock('../context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: jest.fn() })
}));

beforeEach(() => {
  mockNavigate.mockReset();
  mockChangePassword.mockReset();
  mockLogout.mockReset();
});

test('enforces the backend 8-character minimum and accepts valid 8-character passwords', async () => {
  mockChangePassword.mockResolvedValueOnce({ userId: 5, mustChangePassword: false });
  render(<ForcePasswordChangePage />);

  expect(screen.getByPlaceholderText('At least 8 characters')).toBeInTheDocument();
  expect(screen.getByText('Use 8+ characters')).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText('Temporary password'), { target: { value: 'TempPass1!' } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'short77' } });
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'short77' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save new password' }));

  expect(screen.getByRole('alert')).toHaveTextContent('New password must be at least 8 characters.');
  expect(mockChangePassword).not.toHaveBeenCalled();

  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'valid123' } });
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: 'valid123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save new password' }));

  await waitFor(() => {
    expect(mockChangePassword).toHaveBeenCalledWith('TempPass1!', 'valid123');
    expect(mockNavigate).toHaveBeenCalledWith('/accounts', { replace: true });
  });
});

test('rejects passwords exceeding the backend 72-character maximum', () => {
  render(<ForcePasswordChangePage />);

  const oversized = 'a'.repeat(73);
  fireEvent.change(screen.getByLabelText('Temporary password'), { target: { value: 'TempPass1!' } });
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: oversized } });
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: oversized } });
  fireEvent.click(screen.getByRole('button', { name: 'Save new password' }));

  expect(screen.getByRole('alert')).toHaveTextContent('New password must not exceed 72 characters.');
  expect(mockChangePassword).not.toHaveBeenCalled();
});
