import { act, fireEvent, render, screen, within } from '@testing-library/react';
import AuditLogsPage from './AuditLogsPage';

const mockListUsers = jest.fn();
const mockListAuditLogs = jest.fn();
const mockGetAuditLog = jest.fn();

jest.mock('react-router-dom', () => ({
  useSearchParams: () => [new URLSearchParams(), jest.fn()]
}), { virtual: true });

jest.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    user: { userId: 1, employeeId: 'EMP-00001', fullName: 'System Owner', role: 'OWNER' }
  })
}));

jest.mock('../layouts/DashboardLayout', () => ({
  useWorkspaceShell: () => ({ sidebarCollapsed: false, toggleDesktopSidebar: jest.fn() })
}));

jest.mock('../api', () => ({
  listUsers: (...args) => mockListUsers(...args),
  listAuditLogs: (...args) => mockListAuditLogs(...args),
  getAuditLog: (...args) => mockGetAuditLog(...args)
}));

const sampleLogs = [
  {
    auditLogId: 101,
    performedAt: '2026-12-20T18:00:00Z',
    performedBy: 1,
    moduleName: 'STAFF',
    actionType: 'USER_SOFT_DELETED',
    affectedEntityName: 'User',
    affectedEntityId: 'MGR-00003'
  },
  {
    auditLogId: 102,
    performedAt: '2026-12-20T17:30:00Z',
    performedBy: 1,
    moduleName: 'STAFF',
    actionType: 'USER_CREATED',
    affectedEntityName: 'User',
    affectedEntityId: 'MGR-00004'
  },
  {
    auditLogId: 103,
    performedAt: '2026-12-20T17:00:00Z',
    performedBy: 1,
    moduleName: 'IDENTITY',
    actionType: 'PASSWORD_CHANGED',
    affectedEntityName: 'User',
    affectedEntityId: 'MGR-00002'
  },
  {
    auditLogId: 104,
    performedAt: '2026-12-20T16:30:00Z',
    performedBy: null,
    moduleName: 'IDENTITY',
    actionType: 'PASSWORD_RESET',
    affectedEntityName: 'User',
    affectedEntityId: 'MGR-00001'
  }
];

beforeEach(() => {
  mockListUsers.mockReset();
  mockListAuditLogs.mockReset();
  mockGetAuditLog.mockReset();
  mockListUsers.mockResolvedValue({
    items: [{ userId: 1, employeeId: 'EMP-00001', fullName: 'System Owner', role: 'OWNER' }]
  });
  mockListAuditLogs.mockResolvedValue({
    items: sampleLogs,
    page: 0,
    size: 20,
    totalElements: sampleLogs.length,
    totalPages: 1
  });
  mockGetAuditLog.mockResolvedValue({
    ...sampleLogs[0],
    oldValues: { accountStatus: 'ACTIVE' },
    newValues: { accountStatus: 'DELETED' }
  });
});

test('renders inline readonly pill, compact integrated filter bar without empty strip, semantic actions, and de-cluttered cells', async () => {
  const { container } = render(<AuditLogsPage />);
  await act(async () => {});

  // Security pill sits next to title, NOT inside the top-right action button group
  const titleRow = container.querySelector('.audit-title-row');
  const actionsGroup = container.querySelector('.audit-heading-actions');
  expect(within(titleRow).getByText('Read only · Secrets excluded')).toBeInTheDocument();
  expect(within(actionsGroup).queryByText('Read only · Secrets excluded')).not.toBeInTheDocument();
  expect(within(actionsGroup).getByRole('button', { name: /Refresh/i })).toBeInTheDocument();
  expect(within(actionsGroup).getByRole('button', { name: /Export CSV/i })).toBeInTheDocument();

  // No empty .table-toolbar strip above thead; compact filter bar is integrated inside .table-card
  expect(container.querySelector('.table-toolbar')).not.toBeInTheDocument();
  expect(container.querySelector('.table-card .audit-filter-bar')).toBeInTheDocument();
  expect(screen.getByRole('columnheader', { name: 'Details' })).toBeInTheDocument();

  // Clear all is hidden when no filters are active
  expect(screen.queryByRole('button', { name: /Clear all/i })).not.toBeInTheDocument();

  // Ctrl+K focuses Entity ID search input
  const entityIdInput = screen.getByLabelText('Entity ID');
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  expect(document.activeElement).toBe(entityIdInput);

  // Applying a lowercase Entity ID filter displays uppercase, queries API uppercased, and normalizes on blur
  fireEvent.change(entityIdInput, { target: { value: 'mgr-00003' } });
  await act(async () => {});
  expect(entityIdInput.style.textTransform).toBe('uppercase');
  expect(mockListAuditLogs).toHaveBeenLastCalledWith(expect.objectContaining({ affectedEntityId: 'MGR-00003' }));
  fireEvent.blur(entityIdInput);
  expect(entityIdInput).toHaveValue('MGR-00003');
  const clearBtn = screen.getByRole('button', { name: /Clear all/i });
  fireEvent.click(clearBtn);
  await act(async () => {});
  expect(entityIdInput).toHaveValue('');
  expect(screen.queryByRole('button', { name: /Clear all/i })).not.toBeInTheDocument();

  // Semantic action classes + leading dots
  expect(container.querySelector('.action-danger .action-dot')).toBeInTheDocument();
  expect(container.querySelector('.action-success .action-dot')).toBeInTheDocument();
  expect(container.querySelector('.action-info .action-dot')).toBeInTheDocument();
  expect(container.querySelector('.action-amber .action-dot')).toBeInTheDocument();

  // De-cluttered Timestamp & Performed by (no repetitive clock or tiny-avatar icons)
  expect(container.querySelector('.timestamp-cell svg')).not.toBeInTheDocument();
  expect(container.querySelector('.tiny-avatar')).not.toBeInTheDocument();
  expect(container.querySelector('.actor-cell').textContent).toBe('EMP-00001');

  // View details drawer renders module badge, semantic action treatment, arrow indicator, and formatted status pills
  fireEvent.click(screen.getAllByRole('button', { name: /View details/i })[0]);
  await act(async () => {});
  const dialog = screen.getByRole('dialog');
  expect(dialog).toBeInTheDocument();
  expect(within(dialog).getByText('Event details')).toBeInTheDocument();
  expect(within(dialog).getByText('Staff')).toBeInTheDocument();
  expect(dialog.querySelector('.detail-meta .action-danger .action-dot')).toBeInTheDocument();
  expect(dialog.querySelector('.diff-arrow')).toBeInTheDocument();
  expect(within(dialog).getByText('Active')).toBeInTheDocument();
  expect(within(dialog).getByText('Deleted')).toBeInTheDocument();
  expect(within(dialog).queryByText('ACTIVE')).not.toBeInTheDocument();
  expect(within(dialog).queryByText('DELETED')).not.toBeInTheDocument();
});
