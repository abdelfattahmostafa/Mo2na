import { act, fireEvent, render, screen, within } from '@testing-library/react';
import AccountsPage from './AccountsPage';

const mockListUsers = jest.fn();
const mockCreateUser = jest.fn();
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
  createUser: (...args) => mockCreateUser(...args),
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

const nonDeletedOwnerItems = ownerItems.filter((item) => item.accountStatus !== 'DELETED');

function mockServerListUsers(params = {}) {
  const includeDeleted = Boolean(params.includeDeleted);
  const filtered = ownerItems.filter((item) => (
    params.status
      ? item.accountStatus === params.status
      : (includeDeleted || item.accountStatus !== 'DELETED')
  ));
  return Promise.resolve({
    items: filtered,
    page: params.page || 0,
    size: params.size || 8,
    totalElements: filtered.length,
    totalPages: Math.max(1, Math.ceil(filtered.length / (params.size || 8))),
    summary: { active: 1, deactivated: 1, pending: 1, deleted: 1 }
  });
}

beforeEach(() => {
  mockListUsers.mockReset();
  mockCreateUser.mockReset();
  mockUser = { userId: 1, employeeId: 'EMP-00001', fullName: 'System Owner', role: 'OWNER' };
});

test('renders uniform KPI cards, uses server-side includeDeleted filtering, supports Show deleted + Reset + tooltips + sort rotation', async () => {
  mockListUsers.mockImplementation(mockServerListUsers);

  const { container } = render(<AccountsPage />);
  await act(async () => {});

  // Requests server-side page size 8 with includeDeleted: false by default (no size=100 workaround)
  expect(mockListUsers).toHaveBeenCalledWith(expect.objectContaining({
    page: 0,
    size: 8,
    includeDeleted: false
  }));

  // All 4 KPI cards share neutral styling (no metric-lead highlight); Total KPI = active + deactivated = 2
  const summarySection = screen.getByLabelText('Account summary');
  const kpiCards = summarySection.querySelectorAll('.metric-card');
  expect(kpiCards).toHaveLength(4);
  expect(kpiCards[0]).not.toHaveClass('metric-lead');
  expect(within(kpiCards[0]).getByText('2')).toBeInTheDocument();
  expect(within(kpiCards[0]).getByText('Active & paused · excludes 1 deleted')).toBeInTheDocument();

  // Heading reads "Staff Accounts" and table counter reads "2 results" (default excludes deleted)
  expect(screen.getByRole('heading', { name: 'Staff Accounts' })).toBeInTheDocument();
  const statusSelect = screen.getByLabelText('Status');
  expect(Array.from(statusSelect.options).map((opt) => opt.textContent)).toEqual([
    'Status: All',
    'Active',
    'Deactivated'
  ]);

  // Default: Show deleted is OFF -> Deleted Manager is hidden, directory count & pagination match 2 active/paused rows
  const showDeletedSwitch = screen.getByRole('switch', { name: 'Show deleted (1)' });
  expect(showDeletedSwitch).toHaveAttribute('aria-checked', 'false');
  expect(screen.queryByRole('button', { name: 'Reset' })).not.toBeInTheDocument();
  expect(screen.getByText('2 results')).toBeInTheDocument();

  const defaultRows = Array.from(container.querySelectorAll('tbody tr'));
  expect(defaultRows).toHaveLength(2);
  expect(defaultRows.map((row) => row.textContent)).toEqual([
    expect.stringContaining('Active Manager'),
    expect.stringContaining('Paused Manager')
  ]);

  // Password pending displays an icon matching Complete
  const pausedPending = defaultRows[1].querySelector('.first-login.pending');
  expect(pausedPending).toBeInTheDocument();
  expect(pausedPending.querySelector('svg')).toBeInTheDocument();

  // Active row uses pure-CSS data-tooltip (no native title), aria-label, semantic hover classes, and divider before Delete
  const activeRow = defaultRows[0];
  const editBtn = within(activeRow).getByRole('button', { name: 'Edit Active Manager' });
  const resetBtn = within(activeRow).getByRole('button', { name: 'Reset password for Active Manager' });
  const deactivateBtn = within(activeRow).getByRole('button', { name: 'Deactivate Active Manager' });
  const deleteBtn = within(activeRow).getByRole('button', { name: 'Delete Active Manager' });
  expect(editBtn).toHaveAttribute('data-tooltip', 'Edit');
  expect(resetBtn).toHaveAttribute('data-tooltip', 'Reset password');
  expect(deactivateBtn).toHaveAttribute('data-tooltip', 'Deactivate');
  expect(deactivateBtn).toHaveClass('amber-hover');
  expect(deleteBtn).toHaveAttribute('data-tooltip', 'Delete');
  expect(deleteBtn).toHaveClass('danger-hover');
  [editBtn, resetBtn, deactivateBtn, deleteBtn].forEach((btn) => expect(btn).not.toHaveAttribute('title'));
  expect(activeRow.querySelector('.row-actions-divider')).toBeInTheDocument();

  // Toggle Show deleted ON -> sends includeDeleted: true, includes Deleted Manager, shows 3 results, reveals Reset button
  fireEvent.click(showDeletedSwitch);
  await act(async () => {});
  expect(mockListUsers).toHaveBeenLastCalledWith(expect.objectContaining({
    page: 0,
    size: 8,
    includeDeleted: true
  }));
  expect(showDeletedSwitch).toHaveAttribute('aria-checked', 'true');
  expect(screen.getByText('3 results')).toBeInTheDocument();
  const allRows = Array.from(container.querySelectorAll('tbody tr'));
  expect(allRows).toHaveLength(3);
  const deletedRow = allRows.find((row) => row.textContent.includes('Deleted Manager'));
  expect(deletedRow).toHaveClass('row-deleted');
  expect(within(deletedRow).queryByText('Password pending')).not.toBeInTheDocument();
  const deletedCells = within(deletedRow).getAllByRole('cell');
  expect(deletedCells[5].textContent.trim()).toBe('—');
  expect(deletedCells[7].textContent.trim()).toBe('—');

  // Ctrl+K focuses the inline search bar and displays Ctrl K hint
  const searchInput = screen.getByPlaceholderText('Search name, username, or employee ID');
  expect(screen.getByText('Ctrl K')).toBeInTheDocument();
  expect(document.activeElement).not.toBe(searchInput);
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  expect(document.activeElement).toBe(searchInput);

  // Clicking Created sort toggles sort arrow rotation class
  const createdSortBtn = screen.getByRole('button', { name: 'Sort by Created' });
  expect(createdSortBtn.querySelector('.sort-arrow')).toHaveClass('is-desc');
  fireEvent.click(createdSortBtn);
  await act(async () => {});
  expect(createdSortBtn.querySelector('.sort-arrow')).not.toHaveClass('is-desc');

  // Clicking Reset clears Show deleted back to default
  fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
  await act(async () => {});
  expect(showDeletedSwitch).toHaveAttribute('aria-checked', 'false');
  expect(container.querySelectorAll('tbody tr')).toHaveLength(2);
  expect(screen.queryByRole('button', { name: 'Reset' })).not.toBeInTheDocument();

  // Selecting Active while Show deleted is ON automatically turns Show deleted OFF
  fireEvent.click(showDeletedSwitch);
  await act(async () => {});
  expect(showDeletedSwitch).toHaveAttribute('aria-checked', 'true');
  fireEvent.change(statusSelect, { target: { value: 'ACTIVE' } });
  await act(async () => {});
  expect(showDeletedSwitch).toHaveAttribute('aria-checked', 'false');
  expect(mockListUsers).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'ACTIVE', includeDeleted: false, page: 0 }));

  // Toggling Show deleted ON while Status is Active resets Status back to All so deleted rows appear
  fireEvent.click(showDeletedSwitch);
  await act(async () => {});
  expect(showDeletedSwitch).toHaveAttribute('aria-checked', 'true');
  expect(statusSelect).toHaveValue('');
  expect(mockListUsers).toHaveBeenLastCalledWith(expect.objectContaining({ status: '', includeDeleted: true, page: 0 }));
  expect(screen.getByRole('button', { name: 'Reset' })).toBeInTheDocument();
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
    summary: { active: 2, deactivated: 0, pending: 0, deleted: 0 }
  });

  const { container } = render(<AccountsPage />);
  await act(async () => {});

  expect(screen.getByText('Across all active & paused roles')).toBeInTheDocument();
  expect(screen.getByRole('switch', { name: 'Show deleted' })).toBeInTheDocument();
  const rows = Array.from(container.querySelectorAll('tbody tr'));
  // Manager can manage Cashier, cannot manage another Manager
  expect(within(rows[0]).getByRole('button', { name: 'Edit Front Cashier' })).toBeInTheDocument();
  expect(within(rows[1]).queryByRole('button', { name: /^Edit / })).not.toBeInTheDocument();

  // Mobile staff cards mirror the exact same RBAC action visibility
  const mobileCards = Array.from(container.querySelectorAll('.mobile-card-list .staff-card'));
  expect(mobileCards).toHaveLength(2);
  expect(within(mobileCards[0]).getByRole('button', { name: 'Edit Front Cashier' })).toBeInTheDocument();
  expect(within(mobileCards[1]).queryByRole('button', { name: /^Edit / })).not.toBeInTheDocument();
});

test('renders 5 desktop skeleton rows and 4 mobile skeleton cards while loading, then renders full mobile Staff Cards', async () => {
  let resolveFetch;
  mockListUsers.mockImplementationOnce(() => new Promise((resolve) => { resolveFetch = resolve; }));

  const { container } = render(<AccountsPage />);

  expect(container.querySelector('.table-scroll')).toHaveClass('has-mobile-cards');
  const headers = Array.from(container.querySelectorAll('thead th')).map((th) => th.textContent.trim());
  expect(headers[0]).toBe('Full name');
  expect(headers[1]).toBe('Employee ID');

  const skeletonRows = container.querySelectorAll('tbody tr.skeleton-row');
  expect(skeletonRows).toHaveLength(5);
  const firstSkeletonCells = skeletonRows[0].querySelectorAll('td');
  expect(firstSkeletonCells[0].querySelector('.skeleton-person')).toBeInTheDocument();
  expect(firstSkeletonCells[1].querySelector('.skeleton-person')).not.toBeInTheDocument();
  expect(firstSkeletonCells[1].querySelector('.skeleton-bar')).toBeInTheDocument();
  expect(container.querySelectorAll('.mobile-card-list .staff-card-skeleton')).toHaveLength(4);

  await act(async () => {
    resolveFetch({
      items: nonDeletedOwnerItems,
      page: 0,
      size: 8,
      totalElements: 2,
      totalPages: 1,
      summary: { active: 1, deactivated: 1, pending: 1, deleted: 1 }
    });
  });

  expect(container.querySelectorAll('tbody tr.skeleton-row')).toHaveLength(0);
  expect(container.querySelectorAll('.mobile-card-list .staff-card-skeleton')).toHaveLength(0);

  // Default excludes deleted -> 2 mobile Staff Cards
  let mobileCards = Array.from(container.querySelectorAll('.mobile-card-list .staff-card'));
  expect(mobileCards).toHaveLength(2);

  // Active card shows all staff fields and working Edit action
  const activeCard = mobileCards[0];
  expect(within(activeCard).getByText('Active Manager')).toBeInTheDocument();
  expect(within(activeCard).getByText('@am001')).toBeInTheDocument();
  expect(within(activeCard).getByText('MGR-00002')).toBeInTheDocument();
  expect(within(activeCard).getByText('Manager')).toBeInTheDocument();
  expect(within(activeCard).getByText('Active')).toBeInTheDocument();
  expect(within(activeCard).getByText('Complete')).toBeInTheDocument();
  expect(within(activeCard).getByRole('button', { name: 'Edit Active Manager' })).toBeInTheDocument();
  expect(within(activeCard).getByRole('button', { name: 'Reset password for Active Manager' })).toBeInTheDocument();
  expect(within(activeCard).getByRole('button', { name: 'Deactivate Active Manager' })).toBeInTheDocument();
  expect(within(activeCard).getByRole('button', { name: 'Delete Active Manager' })).toBeInTheDocument();

  // Paused card shows clock icon beside Password pending
  const pausedCard = mobileCards[1];
  expect(pausedCard.querySelector('.first-login.pending svg')).toBeInTheDocument();

  // Clicking Edit inside the mobile card opens the Edit modal
  fireEvent.click(within(activeCard).getByRole('button', { name: 'Edit Active Manager' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('Edit Active Manager');
  fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));

  // Toggling Show deleted reveals the deleted mobile card with dimmed state and clean em-dashes
  mockListUsers.mockResolvedValueOnce({
    items: ownerItems,
    page: 0,
    size: 8,
    totalElements: 3,
    totalPages: 1,
    summary: { active: 1, deactivated: 1, pending: 1, deleted: 1 }
  });
  fireEvent.click(screen.getByRole('switch', { name: 'Show deleted (1)' }));
  await act(async () => {});
  mobileCards = Array.from(container.querySelectorAll('.mobile-card-list .staff-card'));
  expect(mobileCards).toHaveLength(3);
  const deletedCard = mobileCards.find((card) => card.textContent.includes('Deleted Manager'));
  expect(deletedCard).toHaveClass('row-deleted');
  expect(within(deletedCard).getByText('Deleted')).toBeInTheDocument();
  expect(within(deletedCard).queryByText('Password pending')).not.toBeInTheDocument();
  expect(within(deletedCard).queryByRole('button', { name: /^Edit / })).not.toBeInTheDocument();
});

test('debounces search input by 300ms without duplicate mount fetch and resets to page 1 on search or Show deleted toggle', async () => {
  jest.useFakeTimers();
  try {
    const manyActive = Array.from({ length: 10 }, (_, idx) => ({
      userId: 100 + idx,
      employeeId: `MGR-000${10 + idx}`,
      fullName: `Manager ${idx + 1}`,
      username: `mg0${idx}`,
      role: 'MANAGER',
      accountStatus: 'ACTIVE',
      mustChangePassword: false,
      createdAt: '2026-12-09T10:00:00Z'
    }));
    mockListUsers.mockImplementation((params = {}) => {
      const page = params.page || 0;
      const size = params.size || 8;
      return Promise.resolve({
        items: manyActive.slice(page * size, (page + 1) * size),
        page,
        size,
        totalElements: manyActive.length,
        totalPages: Math.ceil(manyActive.length / size),
        summary: { active: 10, deactivated: 0, pending: 0, deleted: 0 }
      });
    });

    render(<AccountsPage />);
    await act(async () => {});
    expect(mockListUsers).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();

    // Waiting past 300ms after mount must NOT fire a duplicate request
    await act(async () => { jest.advanceTimersByTime(500); });
    expect(mockListUsers).toHaveBeenCalledTimes(1);

    // Move to page 2 (index 1) via real server-side pagination
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await act(async () => {});
    expect(mockListUsers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, size: 8, includeDeleted: false }));
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();

    // Toggling Show deleted resets pagination back to page 1
    fireEvent.click(screen.getByRole('switch', { name: 'Show deleted' }));
    await act(async () => {});
    expect(mockListUsers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 0, size: 8, includeDeleted: true }));
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();

    // Move to page 2 again in Show deleted mode and test 300ms search debounce + page 1 reset
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await act(async () => {});
    const callsBeforeTyping = mockListUsers.mock.calls.length;

    const searchInput = screen.getByPlaceholderText('Search name, username, or employee ID');
    fireEvent.change(searchInput, { target: { value: 'a' } });
    await act(async () => { jest.advanceTimersByTime(150); });
    fireEvent.change(searchInput, { target: { value: 'am001' } });
    expect(searchInput).toHaveValue('am001');
    await act(async () => { jest.advanceTimersByTime(299); });
    expect(mockListUsers).toHaveBeenCalledTimes(callsBeforeTyping);

    await act(async () => { jest.advanceTimersByTime(1); });
    expect(mockListUsers).toHaveBeenCalledTimes(callsBeforeTyping + 1);
    expect(mockListUsers).toHaveBeenLastCalledWith(expect.objectContaining({
      search: 'am001',
      page: 0
    }));
  } finally {
    jest.useRealTimers();
  }
});

test('copies Employee ID via clipboard API with visual check feedback, toast, stopPropagation, and 1500ms reset', async () => {
  jest.useFakeTimers();
  const originalClipboard = navigator.clipboard;
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText }
  });
  try {
    mockListUsers.mockResolvedValue({
      items: nonDeletedOwnerItems,
      page: 0,
      size: 8,
      totalElements: 2,
      totalPages: 1,
      summary: { active: 1, deactivated: 1, pending: 1, deleted: 1 }
    });

    const parentClickSpy = jest.fn();
    const { container } = render(<div onClick={parentClickSpy}><AccountsPage /></div>);
    await act(async () => {});

    const activeRow = container.querySelectorAll('tbody tr')[0];
    const copyButton = within(activeRow).getByRole('button', { name: 'Copy Employee ID' });
    expect(copyButton).toHaveAttribute('title', 'Copy Employee ID');
    expect(copyButton).not.toHaveClass('is-copied');

    await act(async () => {
      fireEvent.click(copyButton);
    });

    expect(parentClickSpy).not.toHaveBeenCalled();
    expect(writeText).toHaveBeenCalledWith('MGR-00002');
    expect(copyButton).toHaveClass('is-copied');
    expect(copyButton).toHaveAttribute('title', 'Copied!');
    expect(screen.getByRole('status')).toHaveTextContent('Employee ID copied');

    // Mobile card for the same row also exposes Copy Employee ID and shares copied state
    const activeCard = container.querySelectorAll('.mobile-card-list .staff-card')[0];
    expect(within(activeCard).getByRole('button', { name: 'Copy Employee ID' })).toHaveClass('is-copied');

    // Resets back after 1500ms
    await act(async () => { jest.advanceTimersByTime(1500); });
    expect(copyButton).not.toHaveClass('is-copied');
    expect(copyButton).toHaveAttribute('title', 'Copy Employee ID');
  } finally {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: originalClipboard
    });
    jest.useRealTimers();
  }
});

test('falls back to document.execCommand copy when clipboard API is unavailable on HTTP LAN', async () => {
  const originalClipboard = navigator.clipboard;
  const originalExecCommand = document.execCommand;
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: undefined
  });
  const execCommand = jest.fn().mockReturnValue(true);
  document.execCommand = execCommand;
  try {
    mockListUsers.mockResolvedValue({
      items: nonDeletedOwnerItems,
      page: 0,
      size: 8,
      totalElements: 2,
      totalPages: 1,
      summary: { active: 1, deactivated: 1, pending: 1, deleted: 1 }
    });

    const { container } = render(<AccountsPage />);
    await act(async () => {});

    const activeCard = container.querySelectorAll('.mobile-card-list .staff-card')[0];
    const mobileCopyBtn = within(activeCard).getByRole('button', { name: 'Copy Employee ID' });

    await act(async () => {
      fireEvent.click(mobileCopyBtn);
    });

    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(mobileCopyBtn).toHaveClass('is-copied');
    expect(screen.getByRole('status')).toHaveTextContent('Employee ID copied');
  } finally {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: originalClipboard
    });
    document.execCommand = originalExecCommand;
  }
});

test('supports inline temporary password copy, copy all credentials, and actionable Clear filters empty state', async () => {
  const originalClipboard = navigator.clipboard;
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText }
  });
  try {
    mockListUsers.mockResolvedValue({
      items: [],
      page: 0,
      size: 8,
      totalElements: 0,
      totalPages: 0,
      summary: { active: 0, deactivated: 0, pending: 0, deleted: 0 }
    });
    mockCreateUser.mockResolvedValueOnce({
      user: {
        userId: 50,
        employeeId: 'MGR-00050',
        username: 'zk001',
        fullName: 'Zeyad Khaled',
        role: 'MANAGER',
        accountStatus: 'ACTIVE',
        mustChangePassword: true
      },
      temporaryPassword: 'Temp#Pass2026'
    });

    render(<AccountsPage />);
    await act(async () => {});

    // Apply a filter -> empty state shows actionable Clear filters button
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'ACTIVE' } });
    await act(async () => {});
    const clearButtons = screen.getAllByRole('button', { name: 'Clear filters' });
    expect(clearButtons.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(clearButtons[0]);
    await act(async () => {});
    expect(screen.getByLabelText('Status')).toHaveValue('');

    // Create account -> Generated credentials modal exposes inline password copy and Copy all credentials
    fireEvent.click(screen.getByRole('button', { name: /Create Account/i }));
    fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Zeyad Khaled' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    await act(async () => {});

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Temp#Pass2026');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Copy temporary password' }));
    await act(async () => {});
    expect(writeText).toHaveBeenCalledWith('Temp#Pass2026');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Copy all credentials' }));
    await act(async () => {});
    expect(writeText).toHaveBeenLastCalledWith(expect.stringContaining('Temporary password: Temp#Pass2026'));
    expect(within(dialog).getByRole('button', { name: 'Copied' })).toBeInTheDocument();
  } finally {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: originalClipboard
    });
  }
});
