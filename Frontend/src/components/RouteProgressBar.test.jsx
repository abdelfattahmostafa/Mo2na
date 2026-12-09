import { act, render, screen } from '@testing-library/react';
import RouteProgressBar from './RouteProgressBar';

let mockLocation = { pathname: '/accounts', search: '' };

jest.mock('react-router-dom', () => ({
  useLocation: () => mockLocation
}), { virtual: true });

beforeEach(() => {
  jest.useFakeTimers();
  mockLocation = { pathname: '/accounts', search: '' };
});

afterEach(() => {
  jest.useRealTimers();
});

test('shows thin progress bar when pathname changes and hides when transition completes', () => {
  const { rerender } = render(<RouteProgressBar />);
  expect(screen.queryByRole('progressbar', { name: 'Loading page' })).not.toBeInTheDocument();

  // Search query changes on the same page should not trigger a page transition bar
  mockLocation = { pathname: '/accounts', search: '?q=abdo' };
  rerender(<RouteProgressBar />);
  expect(screen.queryByRole('progressbar', { name: 'Loading page' })).not.toBeInTheDocument();

  // Route change triggers the thin top progress bar
  mockLocation = { pathname: '/audit-logs', search: '' };
  rerender(<RouteProgressBar />);
  expect(screen.getByRole('progressbar', { name: 'Loading page' })).toBeInTheDocument();

  act(() => {
    jest.advanceTimersByTime(500);
  });

  expect(screen.queryByRole('progressbar', { name: 'Loading page' })).not.toBeInTheDocument();
});
