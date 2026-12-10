import {
  changePassword,
  createUser,
  demoAccounts,
  listAuditLogs,
  listNotifications,
  login,
  markNotificationRead,
  resetMockApi
} from './api/mockApi';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import BrandMark from './components/BrandMark';
import { ThemeProvider, useTheme } from './context/ThemeContext';

beforeEach(() => {
  localStorage.clear();
  resetMockApi();
});

test('pre-seeded credentials cover each role and first-login flow', () => {
  expect(new Set(demoAccounts.map((account) => account.role))).toEqual(
    new Set(['OWNER', 'MANAGER', 'CASHIER', 'STOREKEEPER'])
  );
  expect(demoAccounts.filter((account) => account.mustChangePassword).map((account) => account.role)).toEqual([
    'MANAGER', 'CASHIER', 'STOREKEEPER'
  ]);
});

test('password change writes safe audit metadata without logging credential values', async () => {
  const account = demoAccounts.find((item) => item.username === 'manager.new');
  const user = await login(account);
  localStorage.setItem('mouna.session.v1', JSON.stringify({ user }));

  await changePassword(user.userId, account.password, 'NewPassphrase2026!');
  const result = await listAuditLogs();

  expect(result.items).toHaveLength(1);
  expect(result.items[0]).toMatchObject({
    moduleName: 'IDENTITY',
    actionType: 'PASSWORD_CHANGED',
    performedBy: user.userId,
    oldValues: null,
    newValues: { mustChangePassword: false }
  });
  expect(JSON.stringify(result.items[0])).not.toContain(account.password);
  expect(JSON.stringify(result.items[0])).not.toContain('NewPassphrase2026!');
  expect(Object.keys(result.items[0].newValues)).not.toEqual(
    expect.arrayContaining(['password', 'passwordHash', 'accessToken', 'refreshToken'])
  );
});

test('staff creation returns one-time credentials but only safe account values enter audit history', async () => {
  if (!window.crypto?.getRandomValues) {
    Object.defineProperty(window, 'crypto', {
      configurable: true,
      value: { getRandomValues: (array) => { array.fill(42); return array; } }
    });
  }
  const account = demoAccounts.find((item) => item.username === 'owner');
  const user = await login(account);
  localStorage.setItem('mouna.session.v1', JSON.stringify({ user }));

  const created = await createUser({
    fullName: 'Hana Younis',
    username: 'hana.younis',
    employeeId: 'MGR-00008',
    role: 'MANAGER'
  });
  const result = await listAuditLogs();

  expect(created.temporaryPassword).toBeTruthy();
  expect(result.items[0]).toMatchObject({
    moduleName: 'STAFF',
    actionType: 'USER_CREATED',
    newValues: { username: 'hana.younis', role: 'MANAGER' }
  });
  expect(JSON.stringify(result.items[0])).not.toContain(created.temporaryPassword);
});

test('cashier accounts cannot read audit history', async () => {
  const account = demoAccounts.find((item) => item.username === 'cashier');
  const user = await login(account);
  localStorage.setItem('mouna.session.v1', JSON.stringify({ user }));

  await expect(listAuditLogs()).rejects.toMatchObject({ code: 'FORBIDDEN' });
});

test('notification mock inbox starts unread and persists read state', async () => {
  const account = demoAccounts.find((item) => item.username === 'owner');
  const user = await login(account);
  localStorage.setItem('mouna.session.v1', JSON.stringify({ user }));

  const notifications = await listNotifications();
  expect(notifications).toHaveLength(1);
  expect(notifications[0]).toMatchObject({ title: 'Welcome to Mou’na', read: false });

  await markNotificationRead(notifications[0].notificationId);
  await expect(listNotifications()).resolves.toMatchObject([{ read: true }]);
});

test('theme toggle switches to dark mode and persists the preference', async () => {
  function ThemeTestControl() {
    const { theme, toggleTheme } = useTheme();
    return (
      <>
        <BrandMark />
        <button type="button" onClick={toggleTheme}>{theme}</button>
      </>
    );
  }

  render(<ThemeProvider><ThemeTestControl /></ThemeProvider>);

  const brand = screen.getByRole('img', { name: "Mou'na" });
  const lightLogo = brand.querySelector('.brand-logo-light');
  const darkLogo = brand.querySelector('.brand-logo-dark');
  expect(brand).not.toHaveClass('is-dark');
  expect(lightLogo.getAttribute('src')).toContain('mouna_logo_upscaled_4x.png');
  expect(darkLogo.getAttribute('src')).toContain('Mou’na Dark Mode Logo.png');
  expect(lightLogo).toHaveAttribute('aria-hidden', 'false');
  expect(darkLogo).toHaveAttribute('aria-hidden', 'true');
  expect(brand.querySelector('.brand-contour-svg')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'light' }));
  await waitFor(() => {
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
    expect(localStorage.getItem('mouna.theme.v1')).toBe('dark');
    expect(brand).toHaveClass('is-dark');
    expect(lightLogo).toHaveAttribute('aria-hidden', 'true');
    expect(darkLogo).toHaveAttribute('aria-hidden', 'false');
  });
});

test('BrandMark renders animated symbol contour glow only when animateOutline is enabled', async () => {
  function AnimatedBrandControl() {
    const { toggleTheme } = useTheme();
    return (
      <>
        <BrandMark animateOutline />
        <button type="button" onClick={toggleTheme}>switch</button>
      </>
    );
  }

  render(<ThemeProvider><AnimatedBrandControl /></ThemeProvider>);

  const brand = screen.getByRole('img', { name: "Mou'na" });
  const lightContour = brand.querySelector('.brand-contour-light');
  const darkContour = brand.querySelector('.brand-contour-dark');
  expect(brand).toHaveClass('has-contour-glow');
  expect(lightContour).toHaveClass('is-active');
  expect(darkContour).not.toHaveClass('is-active');

  fireEvent.click(screen.getByRole('button', { name: 'switch' }));
  await waitFor(() => {
    expect(lightContour).not.toHaveClass('is-active');
    expect(darkContour).toHaveClass('is-active');
  });
});
