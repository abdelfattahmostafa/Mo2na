# Mou'na Frontend — Sprint 1 Handoff

## Project overview and stack

`Frontend/` is the Mou'na Sprint 1 staff workspace. It is a Create React App project using React 19, React Router 7 (declarative routing APIs), and Lucide React icons. The live Spring API is the default (`REACT_APP_USE_MOCK=false`). A mock adapter remains available for local QA.

Run commands from this directory:

```bash
npm start
npm test -- --watchAll=false
npm run build
```

The CRA launcher scripts invoke `react-scripts` through Node because the current workspace does not preserve executable bits on package binaries. CRA 5 is deprecated upstream; the scaffold's initial dependency audit reported 29 findings. Reassess the build stack and dependency advisories before production deployment.

## Sprint 1 scope

- [x] Responsive Mou'na shell, forest-green visual system, sidebar navigation, global account search, user profile, role badge, logout, and persisted light/dark theme toggle.
- [x] Supplied geometric monogram and wordmark used across login and dashboard; hand-drawn markup removed, monogram recolored green, and circled login decorations removed.
- [x] Notification inbox with unread count, mark-read actions, and per-demo-user mock persistence.
- [x] Login using exactly username, password, and employer ID; includes show/hide password and inline errors. Demo credentials appear only when mock mode is enabled.
- [x] Forced first-login password change, password strength and confirmation checks, session update, and backend-recorded `IDENTITY / PASSWORD_CHANGED` event.
- [x] RBAC route enforcement for Owner and Manager access to Accounts and Audit Log; Cashier and Storekeeper cannot access either route or audit data.
- [x] `DataTable` with loading, empty, error, search, filters, sorting, and pagination; reusable confirmation dialog and form feedback (`UIR-006`, `UIR-009`, `UIR-010`).
- [x] Accounts summary cards and staff directory with server-side search/filter/sort/page controls and create, edit, activate/deactivate/reactivate, password reset, and soft-delete API adapters.
- [x] One-time credential reveal/copy for creation and reset; audit snapshots omit credentials and secrets.
- [x] Read-only audit log API adapter, contract filters, newest-first paging, system-actor indicator, and side-by-side old/new record detail drawer. Backend audit endpoints remain to be implemented.
- [x] Password-change guard and permission route guard (`WF-001`, `WF-002`, `NFR-025`, `UIR-002`); responsive dashboard shell (`NFR-041`).

## Directory and file map

```text
src/
  assets/
    hospitality-background.png  Supplied building sketch, cleaned for the login background.
  api/
    auditSafety.js       Deeply removes password/token/secret fields from audit snapshots and display values.
    httpClient.js        JSON envelope handling, bearer-token attachment, normalized errors, and 401 session-expiry events.
    authApi.js           Login, current-user hydration, password change, and logout endpoints.
    staffApi.js          Staff CRUD/status/reset and server-side list query mappings.
    auditLogsApi.js      Read-only audit list/detail requests, date conversion, and query validation.
    index.js             Selects live adapters or mock adapters using REACT_APP_USE_MOCK.
    mockApi.js           Seeded, latency-simulated mock endpoints and localStorage persistence.
  components/
    BrandMark.jsx        Supplied green geometric monogram and wordmark.
    ThemeToggle.jsx      Accessible light/dark mode toggle.
    ConfirmDialog.jsx    Accessible confirmation dialog for state-changing actions.
    DataTable.jsx        Search/filter/sort/pagination table with loading, empty, and error states.
    FormFeedback.jsx     Inline error, success, and informational feedback.
    ProtectedRoute.jsx   Authentication, forced-password-change, and role route guard.
  context/
    AuthContext.jsx      Login session, current user, password change, and logout state.
    ThemeContext.jsx    Persisted light/dark theme preference.
  layouts/
    DashboardLayout.jsx  Sidebar, header, role navigation, profile, and quick-search shell.
  pages/
    AccountsPage.jsx             Staff summary, filters, data table, account forms and actions.
    AuditLogsPage.jsx            Read-only audit list, filters, and event detail drawer.
    ForcePasswordChangePage.jsx  First-time password replacement flow.
    LoginPage.jsx                Three-field login and demo credential drawer.
  App.css              Component and page styles, responsive breakpoints, and design tokens.
  App.js                Route tree and access-denied state.
  App.test.js           Mock auth/audit/credential safety, notifications, theme, and role-access tests.
  api/httpClient.test.js HTTP envelope, authentication, CRUD DTO, and audit request tests.
  index.css             Global resets, typography, and shared color variables.
  index.js              React root, BrowserRouter, and CRA entry point.
  logo.svg              CRA template asset (not used by the Mou'na interface).
  reportWebVitals.js    CRA template performance helper.
  setupTests.js         Testing Library matcher setup.
public/
  mouna-monogram.png          Clean green geometric monogram derived from the supplied image.
  mouna-wordmark.png          Dark wordmark for light surfaces.
  mouna-wordmark-inverse.png  Light wordmark for dark surfaces.
```

`public/index.html` contains the Mou'na page title, theme color, and description.

## API integration and configuration

Copy `.env.example` to `.env` for local work. `.env` is ignored by Git and CRA reads environment values at build/start time; restart the dev server after changing them.

```env
REACT_APP_API_BASE_URL=http://localhost:8080/api
REACT_APP_USE_MOCK=false
```

`package.json` also configures the CRA development proxy for `http://localhost:8080`; the explicit base URL is used by default. Set `REACT_APP_USE_MOCK=true` and restart CRA to select the mock adapter. Do not rely on changing the flag at runtime.

`src/api/httpClient.js` prefixes paths with `REACT_APP_API_BASE_URL`, sends JSON Accept/Content-Type headers, attaches `Authorization: Bearer <accessToken>` from `mouna.session.v1`, unwraps `{ success, data }`, and turns backend error envelopes into errors with `code`, `details`, and `status`. A 401 `UNAUTHORIZED`/`UNAUTHENTICATED` on an authenticated request clears the saved session and emits `mouna:session-expired`; `AuthContext` resets state and redirects to `/login`. A 403 remains an explicit permission error and does not clear the session. Validation details are included in displayed messages.

`AuthContext` stores `{ accessToken, refreshToken, user }` in localStorage after login and calls `GET /api/auth/me` on reload before protected routes render. Login uses the backend `employeeId` field (the visible label is “Employer ID”). Password change submits `currentPassword`, `newPassword`, and `confirmPassword`; the backend records the audit event. Logout calls `POST /api/auth/logout` best-effort, then clears the local session. The refresh endpoint exists but automatic access-token refresh is not currently enabled; expired access tokens return the user to login.

Live API mappings:

| Frontend operation | Backend endpoint / DTO |
| --- | --- |
| Login / session / password / logout | `POST /api/auth/login` (`username`, `employeeId`, `password`); `GET /api/auth/me`; `POST /api/auth/change-password` (`currentPassword`, `newPassword`, `confirmPassword`); `POST /api/auth/logout` (`refreshToken`) |
| Create staff | `POST /api/users` with `{ fullName, role }`; backend generates username, employee ID, and one-time `temporaryPassword` |
| Edit / status / reset / delete | `PUT /api/users/{userId}` (`fullName`, `role`); `PATCH /api/users/{userId}/status` (`accountStatus`); `POST /api/users/{userId}/reset-password`; `DELETE /api/users/{userId}` |
| Staff list | Adapter calls `GET /api/users` with `page`, `size`, `search`, `role`, `accountStatus`, `sort`, and `direction` and accepts `items`/`content` plus paging metadata |
| Audit list / detail | Read-only `GET /api/audit-logs` with contract filters and `GET /api/audit-logs/{auditLogId}` |

**Backend blockers in the current repository snapshot:** `UserManagementController` has no `GET /api/users` collection endpoint, so the accounts list (including actor options) reports a clear unavailable-endpoint error until that is added. There is no AuditLog entity/controller/service or audit endpoint in `Backend/`; audit list and detail similarly report an unavailable-endpoint error. The frontend adapters are ready for those routes, but those screens cannot show live data until the backend endpoints and their contract DTOs are implemented. The current backend APIs do support auth and staff mutation endpoints above. Notifications also have no backend API; the dashboard inbox is mock-only and reports unavailability in live mode.

Audit requests are strictly read-only; there are no audit write methods in the live API adapter. Date-only filter inputs are serialized as UTC ISO boundaries. Page size is validated at 1–100, and date order is checked before a request.

## Data models and mock API

### User

The mock user record follows the ERD's safe user shape:

```text
userId, employeeId, username, fullName, role,
accountStatus, mustChangePassword, createdAt, createdBy,
updatedAt, updatedBy, deletedAt, deletedBy
```

Roles are `OWNER`, `MANAGER`, `CASHIER`, and `STOREKEEPER`. Account statuses are `ACTIVE`, `DEACTIVATED`, and `DELETED`. The mock includes a regular active demo account for each role and first-login accounts for Manager, Cashier, and Storekeeper. Owner `mustChangePassword` is always false.

### AuditLog

```text
auditLogId, performedBy, moduleName, actionType,
affectedEntityName, affectedEntityId, oldValues, newValues, performedAt
```

`performedBy` comes from the current mock session, or is null for a system event. Audit events are generated by successful mock identity/staff operations; no login-success, login-failure, or logout event is created. There are no mock audit create/update/delete methods. `auditSafety.js` recursively removes credential and secret fields, while preserving safe metadata such as `mustChangePassword`.

### Mock API functions

`src/api/mockApi.js` exports:

- `login({ username, employeeId, password })`
- `changePassword(userId, currentPassword, newPassword)`
- `listUsers()`
- `createUser({ fullName, username, employeeId, role })` → `{ user, temporaryPassword }`
- `updateUser(userId, { fullName, role })`
- `changeAccountStatus(userId, accountStatus)`
- `resetPassword(userId)` → `{ user, temporaryPassword }`
- `softDeleteUser(userId)`
- `listAuditLogs({ page, size, performedBy, moduleName, actionType, affectedEntityName, affectedEntityId, from, to })`
- `getAuditLog(auditLogId)`
- `listNotifications()`, `markNotificationRead(notificationId)`, and `markAllNotificationsRead()` — demo notification inbox operations, scoped to the signed-in user.
- `resetMockApi()` — restores seed accounts and clears the saved mock session.

Mock state is persisted in `localStorage` under `mouna.mock-api.v1`; the session is stored under `mouna.session.v1`. Requests simulate 180 ms latency. Demo passwords and temporary passwords are stored in the mock's local state only to make local sign-in flows repeatable; this is not production authentication and must not be copied to the real client or audit values. Tests call `resetMockApi()` before each case.

The theme preference is persisted separately under `mouna.theme.v1`. The notification inbox is mock-backed and starts with a welcome message for each demo account; it is not connected to a backend notification endpoint.

## Authentication and RBAC

- Owner (`OWNER`) and Manager (`MANAGER`) may open `/accounts` and `/audit-logs`.
- Cashier (`CASHIER`) and Storekeeper (`STOREKEEPER`) are redirected to the access-denied view for these management routes; the mock audit methods independently reject their calls.
- The backend's current hierarchy is narrower than page visibility: Owner manages Manager accounts; Manager manages Cashier and Storekeeper accounts. The mock action controls and mock methods follow that hierarchy. Owners cannot create another Owner through the current backend contract.
- `mustChangePassword === true` sends every non-Owner to `/change-password` before dashboard access. Completing a valid password change clears the flag. Owners never enter this flow.
- Logout revokes the backend refresh-token session best-effort, removes local tokens/user state, and navigates to `/login`.

## Sprint 2 readiness

Add future routes as children of `DashboardLayout` in `App.js`, retaining `ProtectedRoute` as the authentication boundary. Add navigation entries in `DashboardLayout.jsx` and assign each route its intended role set. Suggested next route groups:

- Menu & Recipes: categories, menu items, ingredients, recipes, and recipe ingredients.
- Inventory: receipts, batches, stock movements, expiry events, adjustments, waste, and stocktake.
- Orders: order entry/history, recipe snapshots, ingredient consumption, and payments.
- Approval Requests: shared request registry and request subtypes.
- AI: daily context, forecasts/results, purchase suggestions, discount tiers, and recommendations.

Before each module, agree on the backend DTOs and API contract, preserve the ERD's immutable base-unit and stock-movement rules, and add module-specific services instead of expanding the Sprint 1 mock with guessed server semantics.
