import { render, screen } from '@testing-library/react';
import DataTable from './DataTable';
import WorkspaceLoader from './WorkspaceLoader';

jest.mock('../context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: jest.fn() })
}));

test('WorkspaceLoader displays branded Mouna logo and status message', () => {
  render(<WorkspaceLoader />);

  expect(screen.getByRole('status', { name: 'Preparing your workspace…' })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: "Mou'na" })).toBeInTheDocument();
  expect(screen.getByText('Preparing your workspace…')).toBeInTheDocument();
});

test('DataTable renders shimmer skeleton rows while loading', () => {
  const columns = [
    { key: 'employeeId', label: 'Employee ID' },
    { key: 'fullName', label: 'Full name' },
    { key: 'role', label: 'Role' },
    { key: 'actions', label: 'Actions' }
  ];

  const { container } = render(<DataTable columns={columns} rows={[]} loading pageSize={8} />);

  expect(screen.getByText('Loading records…')).toBeInTheDocument();
  expect(container.querySelector('tbody')).toHaveAttribute('aria-busy', 'true');
  expect(container.querySelectorAll('tr.skeleton-row')).toHaveLength(6);
  expect(container.querySelector('.skeleton-person')).toBeInTheDocument();
  expect(container.querySelector('.skeleton-pill')).toBeInTheDocument();
  expect(container.querySelector('.skeleton-actions')).toBeInTheDocument();
});
