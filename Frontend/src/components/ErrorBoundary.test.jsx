import { fireEvent, render, screen } from '@testing-library/react';
import ErrorBoundary from './ErrorBoundary';

jest.mock('../context/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: jest.fn() })
}));

function UnstableChild({ shouldThrow }) {
  if (shouldThrow) {
    throw new Error('Simulated render crash');
  }
  return <div>Healthy screen content</div>;
}

test('renders children normally when no render error occurs', () => {
  render(
    <ErrorBoundary>
      <UnstableChild shouldThrow={false} />
    </ErrorBoundary>
  );

  expect(screen.getByText('Healthy screen content')).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('catches render errors, shows recovery UI, and supports retry, reload, and route reset', () => {
  const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  const onReload = jest.fn();

  try {
    const { rerender } = render(
      <ErrorBoundary resetKey="/accounts" onReload={onReload}>
        <UnstableChild shouldThrow />
      </ErrorBoundary>
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /reload page/i }));
    expect(onReload).toHaveBeenCalledTimes(1);

    // Route change via resetKey automatically clears the error state
    rerender(
      <ErrorBoundary resetKey="/audit-logs" onReload={onReload}>
        <UnstableChild shouldThrow={false} />
      </ErrorBoundary>
    );
    expect(screen.getByText('Healthy screen content')).toBeInTheDocument();

    // Trigger another crash and verify manual Try again recovery
    rerender(
      <ErrorBoundary resetKey="/audit-logs" onReload={onReload}>
        <UnstableChild shouldThrow />
      </ErrorBoundary>
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();

    rerender(
      <ErrorBoundary resetKey="/audit-logs" onReload={onReload}>
        <UnstableChild shouldThrow={false} />
      </ErrorBoundary>
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Healthy screen content')).toBeInTheDocument();
  } finally {
    consoleSpy.mockRestore();
  }
});
