import { act, fireEvent, render, screen } from '@testing-library/react';
import DashboardLayout from './DashboardLayout';

const mockNavigate = jest.fn();
let mockPathname = '/accounts';
let mockSearch = '';

jest.mock('react-router-dom', () => ({
  NavLink: ({ to, className, children, ...props }) => {
    const isActive = mockPathname === to;
    const resolvedClass = typeof className === 'function' ? className({ isActive }) : className;
    return (
      <a
        href={to}
        className={resolvedClass}
        {...props}
        onClick={(event) => {
          event.preventDefault();
          mockNavigate(to);
        }}
      >
        {children}
      </a>
    );
  },
  Outlet: () => <div data-testid="outlet" />,
  useLocation: () => ({ pathname: mockPathname, search: mockSearch }),
  useNavigate: () => mockNavigate
}), { virtual: true });

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { userId: 1, employeeId: 'EMP-00001', fullName: 'System Owner', role: 'OWNER' },
    logout: jest.fn()
  })
}));

jest.mock('../context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: jest.fn() })
}));

jest.mock('../api', () => ({
  listNotifications: () => Promise.resolve([]),
  markAllNotificationsRead: () => Promise.resolve([]),
  markNotificationRead: () => Promise.resolve({})
}));

function mockViewport(isMobile) {
  window.matchMedia = jest.fn().mockImplementation((query) => ({
    matches: isMobile && query.includes('800px'),
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn()
  }));
}

beforeEach(() => {
  localStorage.clear();
  mockNavigate.mockReset();
  mockPathname = '/accounts';
  mockSearch = '';
  mockViewport(false);
});

test('toggles desktop sidebar mini-rail, persists preference, and navigates cleanly when collapsed', async () => {
  const { container, unmount } = render(<DashboardLayout />);
  await act(async () => {});
  const shell = container.querySelector('.app-shell');
  const toggleButton = screen.getByRole('button', { name: 'Collapse navigation menu' });

  expect(shell).not.toHaveClass('is-sidebar-collapsed');
  expect(toggleButton).toHaveAttribute('aria-expanded', 'true');

  fireEvent.click(toggleButton);

  expect(shell).toHaveClass('is-sidebar-collapsed');
  expect(localStorage.getItem('mouna.sidebar.v1')).toBe('true');
  expect(screen.getByRole('button', { name: 'Expand navigation menu' })).toHaveAttribute('aria-expanded', 'false');

  // Clicking a page icon in the collapsed mini-rail still navigates directly
  fireEvent.click(screen.getByRole('link', { name: 'Audit Log' }));
  expect(mockNavigate).toHaveBeenCalledWith('/audit-logs');

  // Re-mounting restores the saved collapsed preference
  unmount();
  const remounted = render(<DashboardLayout />);
  await act(async () => {});
  expect(remounted.container.querySelector('.app-shell')).toHaveClass('is-sidebar-collapsed');
});

test('opens mobile slide-over drawer via toggle and closes on Escape or backdrop click', async () => {
  mockViewport(true);
  const { container } = render(<DashboardLayout />);
  await act(async () => {});
  const shell = container.querySelector('.app-shell');

  expect(shell).not.toHaveClass('is-mobile-nav-open');

  fireEvent.click(screen.getByRole('button', { name: 'Collapse navigation menu' }));
  expect(shell).toHaveClass('is-mobile-nav-open');

  fireEvent.keyDown(window, { key: 'Escape' });
  expect(shell).not.toHaveClass('is-mobile-nav-open');

  fireEvent.click(screen.getByRole('button', { name: 'Collapse navigation menu' }));
  expect(shell).toHaveClass('is-mobile-nav-open');

  fireEvent.click(container.querySelector('.sidebar-backdrop'));
  expect(shell).not.toHaveClass('is-mobile-nav-open');
});
