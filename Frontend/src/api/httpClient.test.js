import { request } from './httpClient';
import { login } from './authApi';
import { createUser, listUsers } from './staffApi';
import { listAuditLogs } from './auditLogsApi';

function jsonResponse(status, payload) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: () => null },
    text: async () => payload == null ? '' : JSON.stringify(payload)
  };
}

beforeEach(() => {
  localStorage.clear();
  global.fetch = jest.fn();
});

afterEach(() => {
  jest.restoreAllMocks();
});

test('authenticated requests attach the saved bearer token and unwrap success envelopes', async () => {
  localStorage.setItem('mouna.session.v1', JSON.stringify({
    accessToken: 'access-token',
    user: { userId: 7, role: 'MANAGER' }
  }));
  global.fetch.mockResolvedValue(jsonResponse(200, { success: true, data: { userId: 7 } }));

  await expect(request('/auth/me')).resolves.toEqual({ userId: 7 });

  expect(global.fetch).toHaveBeenCalledWith(
    expect.stringMatching(/\/api\/auth\/me$/),
    expect.objectContaining({
      headers: expect.objectContaining({
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: 'Bearer access-token'
      })
    })
  );
});

test('login sends the backend employeeId DTO and does not attach an old bearer token', async () => {
  global.fetch.mockResolvedValue(jsonResponse(200, {
    success: true,
    data: { accessToken: 'new-token', refreshToken: 'refresh-token', user: { userId: 1, role: 'OWNER' } }
  }));

  await login({ username: 'owner', employeeId: 'OWN-00001', password: 'secret' });

  expect(global.fetch).toHaveBeenCalledWith(
    expect.stringMatching(/\/api\/auth\/login$/),
    expect.objectContaining({
      method: 'POST',
      body: JSON.stringify({ username: 'owner', employeeId: 'OWN-00001', password: 'secret' }),
      headers: expect.not.objectContaining({ Authorization: expect.anything() })
    })
  );
});

test('staff creation submits only fields accepted by the backend and maps one-time credentials', async () => {
  global.fetch.mockResolvedValue(jsonResponse(201, {
    success: true,
    data: {
      userId: 8,
      employeeId: 'MGR-00008',
      username: 'hana.younis',
      fullName: 'Hana Younis',
      role: 'MANAGER',
      temporaryPassword: 'one-time-password',
      mustChangePassword: true
    }
  }));

  const result = await createUser({
    fullName: 'Hana Younis',
    role: 'MANAGER',
    username: 'ignored',
    employeeId: 'ignored'
  });

  expect(JSON.parse(global.fetch.mock.calls[0][1].body)).toEqual({
    fullName: 'Hana Younis',
    role: 'MANAGER'
  });
  expect(result).toMatchObject({
    user: { userId: 8, username: 'hana.younis', employeeId: 'MGR-00008' },
    temporaryPassword: 'one-time-password'
  });
});

test('forbidden responses expose a structured permission error without clearing the session', async () => {
  localStorage.setItem('mouna.session.v1', JSON.stringify({
    accessToken: 'access-token',
    user: { userId: 4, role: 'CASHIER' }
  }));
  global.fetch.mockResolvedValue(jsonResponse(403, {
    success: false,
    error: { code: 'FORBIDDEN', message: 'You do not have permission to perform this action.' }
  }));

  await expect(request('/users')).rejects.toMatchObject({
    code: 'FORBIDDEN',
    status: 403,
    message: 'You do not have permission to perform this action.'
  });
  expect(localStorage.getItem('mouna.session.v1')).toContain('access-token');
});

test('unauthorized authenticated responses clear tokens and notify AuthContext', async () => {
  localStorage.setItem('mouna.session.v1', JSON.stringify({
    accessToken: 'expired-token',
    user: { userId: 4, role: 'CASHIER' }
  }));
  global.fetch.mockResolvedValue(jsonResponse(401, {
    success: false,
    error: { code: 'UNAUTHORIZED', message: 'Authentication is required.' }
  }));
  const sessionExpired = jest.fn();
  window.addEventListener('mouna:session-expired', sessionExpired);

  await expect(request('/auth/me')).rejects.toMatchObject({ status: 401, code: 'UNAUTHORIZED' });

  expect(localStorage.getItem('mouna.session.v1')).toBeNull();
  expect(sessionExpired).toHaveBeenCalledTimes(1);
  window.removeEventListener('mouna:session-expired', sessionExpired);
});

test('audit filters are validated before sending and list requests use only GET', async () => {
  await expect(listAuditLogs({ from: '2026-12-02', to: '2026-12-01' })).rejects.toThrow(
    'The start date must be before or equal to the end date.'
  );
  expect(global.fetch).not.toHaveBeenCalled();

  global.fetch.mockResolvedValue(jsonResponse(200, {
    success: true,
    data: { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }
  }));
  await listAuditLogs({ page: 0, size: 20, performedBy: 'MGR-00002', moduleName: 'IDENTITY', from: '2026-12-01', search: 'abdo' });

  const [url, options] = global.fetch.mock.calls[0];
  expect(url).toContain('/api/audit-logs?');
  expect(url).toContain('performedBy=MGR-00002');
  expect(url).toContain('moduleName=IDENTITY');
  expect(url).toContain('search=abdo');
  expect(url).toContain('from=2026-12-01T00%3A00%3A00.000Z');
  expect(options.method).toBe('GET');
});

test('listUsers sends paging/filter params and maps items and summary from backend envelope', async () => {
  localStorage.setItem('mouna.session.v1', JSON.stringify({
    accessToken: 'owner-token',
    user: { userId: 1, role: 'OWNER' }
  }));
  global.fetch.mockResolvedValue(jsonResponse(200, {
    success: true,
    data: {
      items: [
        {
          userId: 5,
          employeeId: 'MGR-00001',
          username: 'omar.nabil',
          fullName: 'Omar Nabil',
          role: 'MANAGER',
          accountStatus: 'ACTIVE',
          mustChangePassword: false,
          createdAt: '2026-12-01T10:00:00Z'
        }
      ],
      page: 0,
      size: 8,
      totalElements: 1,
      totalPages: 1,
      summary: { active: 1, deactivated: 0, pending: 0 }
    }
  }));

  const result = await listUsers({
    page: 0,
    size: 8,
    search: 'omar',
    role: 'MANAGER',
    status: 'ACTIVE',
    sort: 'createdAt',
    direction: 'desc'
  });

  const [url] = global.fetch.mock.calls[0];
  expect(url).toContain('/api/users?');
  expect(url).toContain('search=omar');
  expect(url).toContain('role=MANAGER');
  expect(url).toContain('accountStatus=ACTIVE');
  expect(result.items).toHaveLength(1);
  expect(result.items[0]).toMatchObject({ userId: 5, role: 'MANAGER', employeeId: 'MGR-00001' });
  expect(result.totalElements).toBe(1);
  expect(result.summary).toEqual({ active: 1, deactivated: 0, pending: 0 });
});
