import { act, fireEvent, render, screen, within } from '@testing-library/react';
import AccountsPage from './AccountsPage';

const mockListUsers = jest.fn();
let mockUser = { userId: 1, employeeId: 'EMP-00001', fullName: 'System Owner', role: 'OWNER' };

jest.mock('react-router-dom', () => ({
  useSearchParams: () => [new URLSearchParams(), jest.fn()]
}), { virtual: true });

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser })
}));

jest.mock('../layouts/DashboardLayout', () => ({
  useWorkspaceShell: () => ({ sidebarCollapsed: false, toggleDesktopSidebar: jest.fn() })
}));

jest.mock('../api', () => ({
  useMockApi: false,
  listUsers: (...args) => mockListUsers(...args),
  createUser: jest.fn(),
  updateUser: jest.fn(),
  changeAccountStatus: jest.fn(),
  resetPassword: jest.fn(),
  softDeleteUser: jest.fn()
}));

const ownerItems = [
  {
    userId: 10,
    employeeId: 'MGR-00003',
    fullName: 'Deleted Manager',
    username: 'dm001',
    role: 'MANAGER',
    accountStatus: 'DELETED',
    mustChangePassword: true,
    createdAt: '2026-12-10T10:00:00Z'
  },
  {
    userId: 11,
    employeeId: 'MGR-00002',
    fullName: 'Active Manager',
    username: 'am001',
    role: 'MANAGER',
    accountStatus: 'ACTIVE',
    mustChangePassword: false,
    createdAt: '2026-12-09T10:00:00Z'
  },
  {
    userId: 12,
    employeeId: 'MGR-00001',
    fullName: 'Paused Manager',
    username: 'pm001',
    role: 'MANAGER',
    accountStatus: 'DEACTIVATED',
    mustChangePassword: true,
    createdAt: '2026-12-08T10:00:00Z'
  }
];

beforeEach(() => {
  mockListUsers.mockReset();
  mockUser = { userId: 1, employeeId: 'EMP-00001', fullName: 'System Owner', role: 'OWNER' };
});

test('reconciles total staff KPI, orders non-deleted rows first, cleans deleted row cells, and focuses search on Ctrl+K', async () => {
  mockListUsers.mockResolvedValue({
    items: ownerItems,
    page: 0,
    size: 8,
    totalElements: 3,
    totalPages: 1,
    summary: { active: 1, deactivated: 1, pending: 1 }
  });

  const { container } = render(<AccountsPage />);
  await act(async () => {});

  // Total KPI excludes the 1 soft-deleted record (1 active + 1 deactivated = 2) and explains it dynamically
  const summarySection = screen.getByLabelText('Account summary');
  const kpiCards = summarySection.querySelectorAll('.metric-card');
  expect(kpiCards).toHaveLength(4);
  expect(within(kpiCards[0]).getByText('2')).toBeInTheDocument();
  expect(within(kpiCards[0]).getByText('Active & paused · excludes 1 deleted')).toBeInTheDocument();

  // Active & Deactivated rows appear before the soft-deleted row by default
  const bodyRows = Array.from(container.querySelectorAll('tbody tr'));
  expect(bodyRows.map((row) => row.textContent)).toEqual([
    expect.stringContaining('Active Manager'),
    expect.stringContaining('Paused Manager'),
    expect.stringContaining('Deleted Manager')
  ]);

  // Deleted row is dimmed, does NOT render "Password pending", and does NOT repeat "Deleted" under Actions
  const deletedRow = bodyRows[2];
  expect(deletedRow).toHaveClass('row-deleted');
  expect(within(deletedRow).queryByText('Password pending')).not.toBeInTheDocument();
  const deletedCells = within(deletedRow).getAllByRole('cell');
  expect(deletedCells[5].textContent.trim()).toBe('—');
  expect(deletedCells[7].textContent.trim()).toBe('—');

  // Active row renders action tooltips + separator before destructive Delete
  const activeRow = bodyRows[0];
  expect(within(activeRow).getByTitle('Edit')).toBeInTheDocument();
  expect(within(activeRow).getByTitle('Reset password')).toBeInTheDocument();
  expect(within(activeRow).getByTitle('Deactivate')).toBeInTheDocument();
  expect(within(activeRow).getByTitle('Delete')).toBeInTheDocument();
  expect(activeRow.querySelector('.row-actions-divider')).toBeInTheDocument();

  // Ctrl+K focuses the inline search bar and displays Ctrl K hint
  const searchInput = screen.getByPlaceholderText('Search name, username, or employee ID');
  expect(screen.getByText('Ctrl K')).toBeInTheDocument();
  expect(document.activeElement).not.toBe(searchInput);
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  expect(document.activeElement).toBe(searchInput);

  // Clicking a sortable column preserves manual sort order
  fireEvent.click(screen.getByRole('button', { name: 'Sort by Created' }));
  await act(async () => {});
  const manuallySortedRows = Array.from(container.querySelectorAll('tbody tr'));
  expect(manuallySortedRows[0].textContent).toContain('Deleted Manager');
});

test('shows clean active/paused subtitle when 0 deleted accounts and preserves Manager RBAC actions', async () => {
  mockUser = { userId: 2, employeeId: 'MGR-00002', fullName: 'Kitchen Manager', role: 'MANAGER' };
  mockListUsers.mockResolvedValue({
    items: [
      {
        userId: 20,
        employeeId: 'CSH-00001',
        fullName: 'Front Cashier',
        username: 'fc001',
        role: 'CASHIER',
        accountStatus: 'ACTIVE',
        mustChangePassword: false,
        createdAt: '2026-12-10T10:00:00Z'
      },
      {
        userId: 21,
        employeeId: 'MGR-00001',
        fullName: 'Peer Manager',
        username: 'pm002',
        role: 'MANAGER',
        accountStatus: 'ACTIVE',
        mustChangePassword: false,
        createdAt: '2026-12-09T10:00:00Z'
      }
    ],
    page: 0,
    size: 8,
    totalElements: 2,
    totalPages: 1,
    summary: { active: 2, deactivated: 0, pending: 0 }
  });

  const { container } = render(<AccountsPage />);
  await act(async () => {});

  expect(screen.getByText('Across all active & paused roles')).toBeInTheDocument();
  const rows = Array.from(container.querySelectorAll('tbody tr'));
  // Manager can manage Cashier, cannot manage another Manager
  expect(within(rows[0]).getByTitle('Edit')).toBeInTheDocument();
  expect(within(rows[1]).queryByTitle('Edit')).not.toBeInTheDocument();
});
