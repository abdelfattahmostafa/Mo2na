import { act, fireEvent, render, screen, within } from '@testing-library/react';
import DashboardLayout from './DashboardLayout';

const mockNavigate = jest.fn();
const mockLogout = jest.fn();
const mockChangePassword = jest.fn();
let mockPathname = '/accounts';
let mockSearch = '';
let mockUser = { userId: 1, employeeId: 'EMP-00001', username: 'owner.admin', fullName: 'System Owner', role: 'OWNER' };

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
    user: mockUser,
    logout: mockLogout,
    changePassword: mockChangePassword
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
    matches: isMobile && query.includes('1023px'),
    media: query,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn()
  }));
}

beforeEach(() => {
  localStorage.clear();
  mockNavigate.mockReset();
  mockLogout.mockReset();
  mockLogout.mockResolvedValue(undefined);
  mockChangePassword.mockReset();
  mockChangePassword.mockResolvedValue({ userId: 1, mustChangePassword: false });
  mockPathname = '/accounts';
  mockSearch = '';
  mockUser = { userId: 1, employeeId: 'EMP-00001', username: 'owner.admin', fullName: 'System Owner', role: 'OWNER' };
  mockViewport(false);
});

test('toggles desktop sidebar via breadcrumb PanelLeft button and Ctrl+B/Cmd+B, persists state, and omits global topbar search', async () => {
  const { container, unmount } = render(<DashboardLayout />);
  await act(async () => {});
  const shell = container.querySelector('.app-shell');
  const toggleButton = screen.getByRole('button', { name: 'Collapse sidebar' });

  // Full-width Topbar hosts the prominent Mou'na brand logo + vertical divider + dynamic breadcrumb, while Sidebar has no logo header
  expect(container.querySelector('.topbar .topbar-brand-link .brand-mark')).toBeInTheDocument();
  expect(container.querySelector('.sidebar .sidebar-header')).not.toBeInTheDocument();
  expect(container.querySelector('.topbar .topbar-brand-divider')).toBeInTheDocument();
  expect(container.querySelector('.topbar .breadcrumb').textContent).toContain('Workspace / Staff');
  expect(screen.queryByRole('textbox', { name: 'Quick search' })).not.toBeInTheDocument();
  expect(toggleButton).toHaveAttribute('title', 'Toggle sidebar (Ctrl+B)');
  expect(toggleButton).toHaveAttribute('aria-expanded', 'true');
  expect(shell).not.toHaveClass('is-sidebar-collapsed');

  fireEvent.click(toggleButton);

  expect(shell).toHaveClass('is-sidebar-collapsed');
  expect(localStorage.getItem('mouna.sidebar.v1')).toBe('true');
  expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveAttribute('aria-expanded', 'false');

  // Clicking a page icon in the collapsed icon rail still navigates directly and exposes tooltip text (including Logout)
  const auditLink = screen.getByRole('link', { name: 'Audit Log' });
  const sidebarLogoutBtn = container.querySelector('.sidebar .logout-link');
  expect(auditLink).toHaveAttribute('data-tooltip', 'Audit Log');
  expect(auditLink).not.toHaveAttribute('title');
  expect(sidebarLogoutBtn).toHaveAttribute('data-tooltip', 'Logout');
  expect(sidebarLogoutBtn).toHaveAttribute('aria-label', 'Logout');
  expect(sidebarLogoutBtn).not.toHaveAttribute('title');
  expect(container.querySelector('.notification-button')).not.toBeInTheDocument();
  fireEvent.click(auditLink);
  expect(mockNavigate).toHaveBeenCalledWith('/audit-logs');

  // Ctrl+B expands the sidebar back; Cmd+B collapses it again
  fireEvent.keyDown(window, { key: 'b', ctrlKey: true });
  expect(shell).not.toHaveClass('is-sidebar-collapsed');
  fireEvent.keyDown(window, { key: 'b', metaKey: true });
  expect(shell).toHaveClass('is-sidebar-collapsed');

  // Re-mounting on /audit-logs restores collapsed state and keeps the full Topbar logo + Governance breadcrumb
  unmount();
  mockPathname = '/audit-logs';
  const remounted = render(<DashboardLayout />);
  await act(async () => {});
  expect(remounted.container.querySelector('.app-shell')).toHaveClass('is-sidebar-collapsed');
  expect(remounted.container.querySelector('.topbar .topbar-brand-link .brand-mark')).toBeInTheDocument();
  expect(remounted.container.querySelector('.topbar .breadcrumb').textContent).toContain('Workspace / Governance');
});

test('opens mobile slide-over drawer via topbar button below lg and closes on Escape or backdrop click', async () => {
  mockViewport(true);
  const { container } = render(<DashboardLayout />);
  await act(async () => {});
  const shell = container.querySelector('.app-shell');

  expect(shell).not.toHaveClass('is-mobile-nav-open');

  fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }));
  expect(shell).toHaveClass('is-mobile-nav-open');

  fireEvent.keyDown(window, { key: 'Escape' });
  expect(shell).not.toHaveClass('is-mobile-nav-open');

  fireEvent.click(screen.getByRole('button', { name: 'Open navigation menu' }));
  expect(shell).toHaveClass('is-mobile-nav-open');

  fireEvent.click(container.querySelector('.sidebar-backdrop'));
  expect(shell).not.toHaveClass('is-mobile-nav-open');
});

test('preserves RBAC sidebar sections for Owner, Manager, and non-privileged roles', async () => {
  mockUser = { userId: 2, employeeId: 'MGR-00002', fullName: 'Kitchen Manager', role: 'MANAGER' };
  const { unmount } = render(<DashboardLayout />);
  await act(async () => {});

  expect(screen.getByText('STAFF')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Accounts' })).toBeInTheDocument();
  expect(screen.getByText('GOVERNANCE')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Audit Log' })).toBeInTheDocument();

  unmount();
  mockUser = { userId: 3, employeeId: 'CSH-00003', fullName: 'Front Cashier', role: 'CASHIER' };
  render(<DashboardLayout />);
  await act(async () => {});

  expect(screen.queryByRole('link', { name: 'Accounts' })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'Audit Log' })).not.toBeInTheDocument();
});

test('opens User Profile Dropdown, copies Employee ID, opens ChangePasswordModal in place with error/success flows, opens Keyboard shortcuts modal, and logs out', async () => {
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText }
  });

  const { container } = render(<DashboardLayout />);
  await act(async () => {});

  const profileTrigger = container.querySelector('.profile-trigger');
  expect(profileTrigger).toHaveAttribute('aria-haspopup', 'menu');
  expect(profileTrigger).toHaveAttribute('aria-expanded', 'false');

  // Open profile dropdown
  fireEvent.click(profileTrigger);
  expect(profileTrigger).toHaveAttribute('aria-expanded', 'true');
  const menu = screen.getByRole('menu', { name: 'Account menu' });
  expect(within(menu).getByText('System Owner')).toBeInTheDocument();
  expect(within(menu).getByText('@owner.admin')).toBeInTheDocument();
  expect(within(menu).getByText('EMP-00001')).toBeInTheDocument();

  // Copy Employee ID shows feedback without closing the dropdown
  await act(async () => {
    fireEvent.click(within(menu).getByRole('button', { name: 'Copy employee ID' }));
  });
  expect(writeText).toHaveBeenCalledWith('EMP-00001');
  expect(within(menu).getByText('Copied')).toBeInTheDocument();
  expect(screen.getByRole('menu', { name: 'Account menu' })).toBeInTheDocument();

  // Closes on Escape and outside click
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('menu', { name: 'Account menu' })).not.toBeInTheDocument();

  fireEvent.click(profileTrigger);
  expect(screen.getByRole('menu', { name: 'Account menu' })).toBeInTheDocument();
  fireEvent.mouseDown(document.body);
  expect(screen.queryByRole('menu', { name: 'Account menu' })).not.toBeInTheDocument();

  // Change password opens ChangePasswordModal in place (does NOT navigate to /change-password)
  fireEvent.click(profileTrigger);
  fireEvent.click(screen.getByRole('menuitem', { name: 'Change password' }));
  expect(mockNavigate).not.toHaveBeenCalledWith('/change-password');
  expect(screen.queryByRole('menu', { name: 'Account menu' })).not.toBeInTheDocument();
  const pwDialog = screen.getByRole('dialog');
  expect(within(pwDialog).getByText('Change password')).toBeInTheDocument();
  expect(container.querySelector('.topbar').contains(pwDialog)).toBe(false);
  expect(document.body.contains(pwDialog)).toBe(true);

  // Backend 400 wrong current password surfaces inline without closing modal or logging out
  mockChangePassword.mockRejectedValueOnce(new Error('Current password is incorrect.'));
  fireEvent.change(within(pwDialog).getByLabelText('Current password'), { target: { value: 'WrongPass1!' } });
  fireEvent.change(within(pwDialog).getByLabelText('New password'), { target: { value: 'UpdatedPass123' } });
  fireEvent.change(within(pwDialog).getByLabelText('Confirm new password'), { target: { value: 'UpdatedPass123' } });
  await act(async () => {
    fireEvent.click(within(pwDialog).getByRole('button', { name: 'Update password' }));
  });
  expect(within(pwDialog).getByRole('alert')).toHaveTextContent('Current password is incorrect.');
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  expect(mockLogout).not.toHaveBeenCalled();

  // Valid update closes modal and displays success toast
  mockChangePassword.mockResolvedValueOnce({ userId: 1, mustChangePassword: false });
  fireEvent.change(within(pwDialog).getByLabelText('Current password'), { target: { value: 'OwnerPass123' } });
  await act(async () => {
    fireEvent.click(within(pwDialog).getByRole('button', { name: 'Update password' }));
  });
  expect(mockChangePassword).toHaveBeenCalledWith('OwnerPass123', 'UpdatedPass123', 'UpdatedPass123');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Password updated successfully.');

  // Keyboard shortcuts closes dropdown and opens shortcuts dialog; Escape closes dialog
  fireEvent.click(profileTrigger);
  fireEvent.click(screen.getByRole('menuitem', { name: 'Keyboard shortcuts' }));
  expect(screen.queryByRole('menu', { name: 'Account menu' })).not.toBeInTheDocument();
  const shortcutsDialog = screen.getByRole('dialog');
  expect(within(shortcutsDialog).getByText('Toggle sidebar')).toBeInTheDocument();
  expect(within(shortcutsDialog).getByText('Focus table search')).toBeInTheDocument();
  expect(within(shortcutsDialog).getByText('Close dialog / drawer')).toBeInTheDocument();
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  // Logout in dropdown signs out cleanly while Sidebar Logout stays intact
  expect(container.querySelector('.sidebar .logout-link')).toBeInTheDocument();
  fireEvent.click(profileTrigger);
  await act(async () => {
    fireEvent.click(screen.getByRole('menuitem', { name: 'Logout' }));
  });
  expect(mockLogout).toHaveBeenCalledTimes(1);
  expect(mockNavigate).toHaveBeenCalledWith('/login', { replace: true });
});

test('exposes full UserProfileMenu with ChangePasswordModal and role-aware shortcuts for Storekeeper and Cashier roles', async () => {
  const rolesToCheck = [
    { userId: 3, employeeId: 'CSH-00003', username: 'fc001', fullName: 'Front Cashier', role: 'CASHIER', label: 'Cashier' },
    { userId: 4, employeeId: 'STR-00004', username: 'sk001', fullName: 'Pantry Storekeeper', role: 'STOREKEEPER', label: 'Storekeeper' }
  ];

  for (const roleUser of rolesToCheck) {
    mockUser = roleUser;
    mockPathname = '/access-denied';
    const { container, unmount } = render(<DashboardLayout />);
    await act(async () => {});

    const trigger = container.querySelector('.profile-trigger');
    expect(within(trigger).getByText(roleUser.fullName)).toBeInTheDocument();
    expect(within(trigger).getByText(roleUser.label)).toBeInTheDocument();

    // Open menu -> open Keyboard shortcuts (omits Focus table search on non-table route)
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Keyboard shortcuts' }));
    const shortcutsDialog = screen.getByRole('dialog');
    expect(within(shortcutsDialog).getByText('Toggle sidebar')).toBeInTheDocument();
    expect(within(shortcutsDialog).queryByText('Focus table search')).not.toBeInTheDocument();
    expect(within(shortcutsDialog).getByText('Close dialog / drawer')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });

    // Open Change password modal cleanly for this role
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Change password' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText('Change password')).toBeInTheDocument();

    unmount();
  }
});
