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

test('renders clean header without readonly badge, compact integrated filter bar without empty strip, semantic actions, and de-cluttered cells', async () => {
  const { container } = render(<AuditLogsPage />);
  await act(async () => {});

  // Header shows title, subtitle, and action buttons without the removed readonly badge
  const actionsGroup = container.querySelector('.audit-heading-actions');
  expect(screen.getByRole('heading', { name: 'Audit Log' })).toBeInTheDocument();
  expect(screen.getByText('Immutable history of identity and staff account changes.')).toBeInTheDocument();
  expect(screen.queryByText(/Read only · Secrets excluded/i)).not.toBeInTheDocument();
  expect(container.querySelector('.audit-readonly-pill')).not.toBeInTheDocument();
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

test('supports Quick Date Filter Chips with accurate ranges, toggle-off, bidirectional manual sync, page reset, and filter preservation', async () => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 11, 22, 14, 30, 0)); // Local 2026-12-22
  try {
    mockListAuditLogs.mockResolvedValue({
      items: sampleLogs,
      page: 0,
      size: 20,
      totalElements: 40,
      totalPages: 2
    });

    render(<AuditLogsPage />);
    await act(async () => {});

    const todayBtn = screen.getByRole('button', { name: 'Today' });
    const last7Btn = screen.getByRole('button', { name: 'Last 7 Days' });
    const last30Btn = screen.getByRole('button', { name: 'Last 30 Days' });
    const fromInput = screen.getByLabelText('From');
    const toInput = screen.getByLabelText('To');
    const moduleSelect = screen.getByLabelText('Module');

    // Set another filter and navigate to page 2 first
    fireEvent.change(moduleSelect, { target: { value: 'STAFF' } });
    await act(async () => {});
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await act(async () => {});
    expect(mockListAuditLogs).toHaveBeenLastCalledWith(expect.objectContaining({
      page: 1,
      moduleName: 'STAFF'
    }));

    // Click "Today" -> populates 2026-12-22..2026-12-22, resets page to 0, preserves moduleName
    fireEvent.click(todayBtn);
    await act(async () => {});
    expect(todayBtn).toHaveAttribute('aria-pressed', 'true');
    expect(last7Btn).toHaveAttribute('aria-pressed', 'false');
    expect(fromInput).toHaveValue('2026-12-22');
    expect(toInput).toHaveValue('2026-12-22');
    expect(mockListAuditLogs).toHaveBeenLastCalledWith(expect.objectContaining({
      page: 0,
      moduleName: 'STAFF',
      from: '2026-12-22',
      to: '2026-12-22'
    }));

    // Click "Last 7 Days" -> 6 days back inclusive (2026-12-16..2026-12-22)
    fireEvent.click(last7Btn);
    await act(async () => {});
    expect(last7Btn).toHaveAttribute('aria-pressed', 'true');
    expect(todayBtn).toHaveAttribute('aria-pressed', 'false');
    expect(fromInput).toHaveValue('2026-12-16');
    expect(toInput).toHaveValue('2026-12-22');
    expect(mockListAuditLogs).toHaveBeenLastCalledWith(expect.objectContaining({
      page: 0,
      moduleName: 'STAFF',
      from: '2026-12-16',
      to: '2026-12-22'
    }));

    // Click "Last 30 Days" -> 29 days back inclusive (2026-11-23..2026-12-22)
    fireEvent.click(last30Btn);
    await act(async () => {});
    expect(last30Btn).toHaveAttribute('aria-pressed', 'true');
    expect(fromInput).toHaveValue('2026-11-23');
    expect(toInput).toHaveValue('2026-12-22');
    expect(mockListAuditLogs).toHaveBeenLastCalledWith(expect.objectContaining({
      page: 0,
      moduleName: 'STAFF',
      from: '2026-11-23',
      to: '2026-12-22'
    }));

    // Clicking active chip again toggles it off and clears date range while preserving moduleName
    fireEvent.click(last30Btn);
    await act(async () => {});
    expect(last30Btn).toHaveAttribute('aria-pressed', 'false');
    expect(fromInput).toHaveValue('');
    expect(toInput).toHaveValue('');
    const lastCallAfterToggleOff = mockListAuditLogs.mock.calls[mockListAuditLogs.mock.calls.length - 1][0];
    expect(lastCallAfterToggleOff).toMatchObject({ page: 0, moduleName: 'STAFF' });
    expect(lastCallAfterToggleOff.from).toBeUndefined();
    expect(lastCallAfterToggleOff.to).toBeUndefined();

    // Manually changing date inputs deactivates active chip highlight
    fireEvent.click(todayBtn);
    await act(async () => {});
    expect(todayBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.change(fromInput, { target: { value: '2026-12-20' } });
    await act(async () => {});
    expect(todayBtn).toHaveAttribute('aria-pressed', 'false');
    expect(last7Btn).toHaveAttribute('aria-pressed', 'false');
    expect(last30Btn).toHaveAttribute('aria-pressed', 'false');

    // Clear all resets active chip and date inputs
    fireEvent.click(last7Btn);
    await act(async () => {});
    expect(last7Btn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: /Clear all/i }));
    await act(async () => {});
    expect(last7Btn).toHaveAttribute('aria-pressed', 'false');
    expect(fromInput).toHaveValue('');
    expect(toInput).toHaveValue('');
  } finally {
    jest.useRealTimers();
  }
});

test('renders mobile Event Cards with skeletons and actionable Clear filters empty state', async () => {
  let resolveLogs;
  mockListAuditLogs.mockImplementationOnce(() => new Promise((resolve) => { resolveLogs = resolve; }));

  const { container } = render(<AuditLogsPage />);
  expect(container.querySelector('.table-scroll')).toHaveClass('has-mobile-cards');
  expect(container.querySelectorAll('.mobile-card-list .audit-card-skeleton')).toHaveLength(4);

  await act(async () => {
    resolveLogs({
      items: sampleLogs,
      page: 0,
      size: 20,
      totalElements: sampleLogs.length,
      totalPages: 1
    });
  });

  const mobileCards = Array.from(container.querySelectorAll('.mobile-card-list .audit-card'));
  expect(mobileCards).toHaveLength(4);
  expect(within(mobileCards[0]).getByText('User Soft Deleted')).toBeInTheDocument();
  expect(within(mobileCards[0]).getByText('Staff')).toBeInTheDocument();
  expect(within(mobileCards[0]).getByText('MGR-00003')).toBeInTheDocument();
  expect(within(mobileCards[3]).getByText('System')).toBeInTheDocument();

  // Clicking View details inside a mobile card opens the Event details drawer
  fireEvent.click(within(mobileCards[0]).getByRole('button', { name: /View details/i }));
  await act(async () => {});
  expect(screen.getByRole('dialog')).toHaveTextContent('Event details');
  fireEvent.click(screen.getByRole('button', { name: 'Close details' }));

  // Filtered empty state renders actionable Clear filters button that resets active filters
  mockListAuditLogs.mockResolvedValueOnce({
    items: [],
    page: 0,
    size: 20,
    totalElements: 0,
    totalPages: 0
  });
  const entityIdInput = screen.getByLabelText('Entity ID');
  fireEvent.change(entityIdInput, { target: { value: 'UNKNOWN-999' } });
  await act(async () => {});

  const clearButtons = screen.getAllByRole('button', { name: 'Clear filters' });
  expect(clearButtons.length).toBeGreaterThanOrEqual(1);
  fireEvent.click(clearButtons[0]);
  await act(async () => {});
  expect(entityIdInput).toHaveValue('');
});
