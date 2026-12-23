import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Clock, Copy, KeyRound, Pencil, Plus, RotateCcw, ShieldCheck, Trash2, Users, UserX, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import * as api from '../api';
import { useMockApi } from '../api';
import ConfirmDialog from '../components/ConfirmDialog';
import DataTable from '../components/DataTable';
import FormFeedback from '../components/FormFeedback';
import { useAuth } from '../context/AuthContext';
import useDebounce from '../hooks/useDebounce';

const roleLabels = { OWNER: 'Owner', MANAGER: 'Manager', CASHIER: 'Cashier', STOREKEEPER: 'Storekeeper' };
const roleOptions = Object.entries(roleLabels).map(([value, label]) => ({ value, label }));
const statusLabels = { ACTIVE: 'Active', DEACTIVATED: 'Deactivated', DELETED: 'Deleted' };
const statusFilterOptions = [
  { value: 'ACTIVE', label: statusLabels.ACTIVE },
  { value: 'DEACTIVATED', label: statusLabels.DEACTIVATED }
];
const dateLabel = (value) => value ? new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(value)) : '—';

async function copyTextWithFallback(text) {
  if (
    typeof navigator !== 'undefined'
    && navigator.clipboard
    && typeof navigator.clipboard.writeText === 'function'
    && (typeof window === 'undefined' || window.isSecureContext !== false)
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall back to execCommand when clipboard API is blocked (e.g., non-HTTPS LAN).
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  textarea.style.left = '-9999px';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  textarea.setSelectionRange(0, textarea.value.length);
  let copied = false;
  try {
    copied = typeof document.execCommand === 'function' && document.execCommand('copy');
  } finally {
    document.body.removeChild(textarea);
  }
  return copied;
}

function Modal({ title, children, onClose, wide = false }) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className={`dialog-card form-dialog ${wide ? 'wide-dialog' : ''}`} role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <button className="icon-button dialog-close" onClick={onClose} aria-label="Close dialog">×</button>
        <h2 id="modal-title">{title}</h2>
        {children}
      </section>
    </div>
  );
}

function AccountForm({ initial, roles, onSubmit, onCancel, busy, error, submitLabel }) {
  const [values, setValues] = useState(initial);
  return (
    <form className="account-form" onSubmit={(event) => { event.preventDefault(); onSubmit(values); }}>
      <label className="field-label" htmlFor="fullName">Full name</label>
      <input className="form-input" id="fullName" maxLength="150" value={values.fullName} onChange={(event) => setValues({ ...values, fullName: event.target.value })} required />
      {!initial.userId && useMockApi && <>
        <label className="field-label" htmlFor="accountUsername">Username</label>
        <input className="form-input" id="accountUsername" autoComplete="off" value={values.username} onChange={(event) => setValues({ ...values, username: event.target.value })} required />
        <label className="field-label" htmlFor="accountEmployeeId">Employee ID</label>
        <input className="form-input" id="accountEmployeeId" value={values.employeeId} onChange={(event) => setValues({ ...values, employeeId: event.target.value })} required />
      </>}
      <label className="field-label" htmlFor="accountRole">Role</label>
      <select className="form-input" id="accountRole" value={values.role} onChange={(event) => setValues({ ...values, role: event.target.value })}>
        {roles.map((role) => <option value={role.value} key={role.value}>{role.label}</option>)}
      </select>
      <FormFeedback>{error}</FormFeedback>
      <p className="form-hint">{initial.userId ? 'Username and employee ID are identity fields and cannot be changed here.' : 'A temporary password will be generated and displayed once after the account is created.'}</p>
      <div className="dialog-actions">
        <button className="button button-secondary" type="button" onClick={onCancel}>Cancel</button>
        <button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : submitLabel}</button>
      </div>
    </form>
  );
}

export default function AccountsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = searchParams.get('q') || '';
  const [records, setRecords] = useState({ items: [], page: 0, size: 8, totalElements: 0, totalPages: 0, summary: null });
  const [listOptions, setListOptions] = useState({
    page: 0,
    size: 8,
    search: urlQuery,
    role: '',
    status: '',
    sort: 'createdAt',
    direction: 'desc'
  });
  const [showDeleted, setShowDeleted] = useState(false);
  const [searchText, setSearchText] = useState(urlQuery);
  const debouncedSearch = useDebounce(searchText, 300);
  const searchInputRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [formMode, setFormMode] = useState('');
  const [selected, setSelected] = useState(null);
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmation, setConfirmation] = useState(null);
  const [credentials, setCredentials] = useState(null);
  const [toast, setToast] = useState('');
  const [copiedEmployeeRowId, setCopiedEmployeeRowId] = useState(null);
  const copyTimerRef = useRef(null);
  const credentialsCopyTimerRef = useRef(null);
  const passwordCopyTimerRef = useRef(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const result = await api.listUsers({
        page: listOptions.page,
        size: listOptions.size,
        search: listOptions.search,
        role: listOptions.role,
        status: listOptions.status,
        includeDeleted: showDeleted,
        sort: listOptions.sort,
        direction: listOptions.direction
      });
      setRecords(result);
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }, [listOptions.page, listOptions.size, listOptions.search, listOptions.role, listOptions.status, showDeleted, listOptions.sort, listOptions.direction]);

  useEffect(() => {
    setSearchText(urlQuery);
    setListOptions((current) => (
      current.search === urlQuery ? current : { ...current, search: urlQuery, page: 0 }
    ));
  }, [urlQuery]);
  useEffect(() => { loadUsers(); }, [loadUsers]);
  useEffect(() => {
    setListOptions((current) => (
      current.search === debouncedSearch
        ? current
        : { ...current, search: debouncedSearch, page: 0 }
    ));
  }, [debouncedSearch]);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => () => {
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    if (credentialsCopyTimerRef.current) window.clearTimeout(credentialsCopyTimerRef.current);
    if (passwordCopyTimerRef.current) window.clearTimeout(passwordCopyTimerRef.current);
  }, []);
  useEffect(() => {
    function handleSearchShortcut(event) {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    }
    window.addEventListener('keydown', handleSearchShortcut);
    return () => window.removeEventListener('keydown', handleSearchShortcut);
  }, []);

  const rows = records.items || [];
  const directoryTotal = records.totalElements;
  const deletedCount = Number(records.summary?.deleted || 0);

  const hasActiveFilters = Boolean(
    searchText.trim() || listOptions.search || listOptions.role || listOptions.status || showDeleted
  );

  function toggleShowDeleted() {
    setShowDeleted((current) => {
      const next = !current;
      setListOptions((options) => ({
        ...options,
        status: next ? '' : options.status,
        page: 0
      }));
      return next;
    });
  }

  function handleStatusFilterChange(value) {
    if (value) setShowDeleted(false);
    setListOptions((current) => ({ ...current, status: value, page: 0 }));
  }

  function resetFilters() {
    setSearchText('');
    setShowDeleted(false);
    setListOptions((current) => ({
      ...current,
      page: 0,
      search: '',
      role: '',
      status: ''
    }));
    if (urlQuery) setSearchParams({}, { replace: true });
  }
  const active = records.summary?.active ?? '—';
  const deactivated = records.summary?.deactivated ?? '—';
  const pending = records.summary?.pending ?? '—';
  const totalStaffAccounts = records.summary != null
    ? Number(records.summary.active || 0) + Number(records.summary.deactivated || 0)
    : directoryTotal;
  const totalSubtitle = deletedCount > 0
    ? `Active & paused · excludes ${deletedCount} deleted`
    : 'Across all active & paused roles';
  const showMetricSkeleton = loading && records.summary == null && !loadError;

  const allowedCreateRoles = user.role === 'OWNER'
    ? roleOptions.filter((role) => role.value === 'MANAGER')
    : roleOptions.filter((role) => role.value === 'CASHIER' || role.value === 'STOREKEEPER');

  function openCreate() {
    setFormError('');
    setFormMode('create');
    setSelected(null);
  }

  function openEdit(row) {
    setFormError('');
    setSelected(row);
    setFormMode('edit');
  }

  async function submitForm(values) {
    setBusy(true);
    setFormError('');
    try {
      if (formMode === 'create') {
        const result = await api.createUser(values);
        setCredentials({ user: result.user, password: result.temporaryPassword, heading: 'Generated credentials — shown once' });
        setToast('Account created successfully.');
      } else {
        await api.updateUser(selected.userId, values);
        setToast('Account details updated.');
      }
      setFormMode('');
      await loadUsers();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function runAction() {
    const { type, account } = confirmation;
    setBusy(true);
    try {
      if (type === 'status') {
        const next = account.accountStatus === 'ACTIVE' ? 'DEACTIVATED' : 'ACTIVE';
        await api.changeAccountStatus(account.userId, next);
        setToast(next === 'ACTIVE' ? 'Account reactivated.' : 'Account deactivated.');
      } else if (type === 'delete') {
        await api.softDeleteUser(account.userId);
        setToast('Account soft-deleted.');
      } else if (type === 'reset') {
        const result = await api.resetPassword(account.userId);
        setCredentials({ user: { ...account, ...result.user }, password: result.temporaryPassword, heading: 'Reset credentials — shown once' });
      }
      setConfirmation(null);
      await loadUsers();
    } catch (error) {
      setConfirmation({ ...confirmation, error: error.message });
    } finally {
      setBusy(false);
    }
  }

  async function copyCredentials() {
    const text = `Mou'na temporary credentials\nName: ${credentials.user.fullName}\nUsername: ${credentials.user.username}\nEmployee ID: ${credentials.user.employeeId}\nTemporary password: ${credentials.password}`;
    const copied = await copyTextWithFallback(text);
    if (copied) {
      setCredentials((current) => (current ? { ...current, copied: true, copyError: '' } : current));
      setToast('Credentials copied');
      if (credentialsCopyTimerRef.current) window.clearTimeout(credentialsCopyTimerRef.current);
      credentialsCopyTimerRef.current = window.setTimeout(() => {
        setCredentials((current) => (current ? { ...current, copied: false } : current));
        credentialsCopyTimerRef.current = null;
      }, 2000);
    } else {
      setCredentials((current) => (
        current ? { ...current, copyError: 'Clipboard access was unavailable. Select and copy the credentials manually.' } : current
      ));
    }
  }

  async function copyTemporaryPassword() {
    const copied = await copyTextWithFallback(credentials.password);
    if (copied) {
      setCredentials((current) => (current ? { ...current, passwordCopied: true, copyError: '' } : current));
      setToast('Temporary password copied');
      if (passwordCopyTimerRef.current) window.clearTimeout(passwordCopyTimerRef.current);
      passwordCopyTimerRef.current = window.setTimeout(() => {
        setCredentials((current) => (current ? { ...current, passwordCopied: false } : current));
        passwordCopyTimerRef.current = null;
      }, 1500);
    } else {
      setCredentials((current) => (
        current ? { ...current, copyError: 'Clipboard access was unavailable. Select and copy the temporary password manually.' } : current
      ));
    }
  }

  async function handleCopyEmployeeId(event, row) {
    event.stopPropagation();
    const copied = await copyTextWithFallback(row.employeeId);
    if (!copied) return;
    const rowKey = row.userId ?? row.employeeId;
    setCopiedEmployeeRowId(rowKey);
    setToast('Employee ID copied');
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedEmployeeRowId(null);
      copyTimerRef.current = null;
    }, 1500);
  }

  function renderEmployeeIdCell(row) {
    const rowKey = row.userId ?? row.employeeId;
    const isCopied = copiedEmployeeRowId === rowKey;
    return (
      <span className="employee-id-cell">
        <span className="mono-text">{row.employeeId}</span>
        <button
          type="button"
          className={`employee-id-copy-btn${isCopied ? ' is-copied' : ''}`}
          onClick={(event) => handleCopyEmployeeId(event, row)}
          aria-label="Copy Employee ID"
          title={isCopied ? 'Copied!' : 'Copy Employee ID'}
        >
          {isCopied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
        </button>
      </span>
    );
  }

  function renderFirstLogin(row) {
    if (row.accountStatus === 'DELETED') return <span className="muted" aria-label="Not applicable">—</span>;
    return row.mustChangePassword
      ? <span className="first-login pending"><Clock size={14} aria-hidden="true" /> Password pending</span>
      : <span className="first-login complete"><ShieldCheck size={14} aria-hidden="true" /> Complete</span>;
  }

  function renderRowActions(row) {
    const managedRole = user.role === 'OWNER'
      ? row.role === 'MANAGER'
      : ['CASHIER', 'STOREKEEPER'].includes(row.role);
    const canManageAccount = managedRole && row.userId !== user.userId;
    const statusActionLabel = row.accountStatus === 'ACTIVE' ? 'Deactivate' : 'Reactivate';
    return (
      <div className="row-actions">
        {row.accountStatus !== 'DELETED' && canManageAccount && (
          <>
            <button className="icon-button row-action-btn" type="button" onClick={() => openEdit(row)} data-tooltip="Edit" aria-label={`Edit ${row.fullName}`}><Pencil size={15} /></button>
            <button className="icon-button row-action-btn" type="button" onClick={() => setConfirmation({ type: 'reset', account: row })} data-tooltip="Reset password" aria-label={`Reset password for ${row.fullName}`}><RotateCcw size={15} /></button>
            <button className="icon-button row-action-btn amber-hover" type="button" onClick={() => setConfirmation({ type: 'status', account: row })} data-tooltip={statusActionLabel} aria-label={`${statusActionLabel} ${row.fullName}`}><UserX size={15} /></button>
            <span className="row-actions-divider" aria-hidden="true" />
            <button className="icon-button row-action-btn danger-hover" type="button" onClick={() => setConfirmation({ type: 'delete', account: row })} data-tooltip="Delete" aria-label={`Delete ${row.fullName}`}><Trash2 size={15} /></button>
          </>
        )}
        {row.accountStatus === 'DELETED' && <span className="muted" aria-label="No actions available">—</span>}
        {row.accountStatus !== 'DELETED' && !canManageAccount && <span className="muted">—</span>}
      </div>
    );
  }

  function renderStaffMobileCard(row, index) {
    const initials = row.fullName.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase();
    return (
      <article
        key={row.userId ?? index}
        className={`staff-card${row.accountStatus === 'DELETED' ? ' row-deleted' : ''}`}
      >
        <div className="staff-card-header">
          <div className="staff-card-identity">
            <span className="table-avatar">{initials}</span>
            <div className="staff-card-title">
              <strong>{row.fullName}</strong>
              <span className="staff-card-sub">
                <span className="muted">@{row.username}</span>
                <span className="staff-card-dot" aria-hidden="true">·</span>
                {renderEmployeeIdCell(row)}
              </span>
            </div>
          </div>
          <span className={`status-chip status-${row.accountStatus.toLowerCase()}`}>
            <i />{statusLabels[row.accountStatus]}
          </span>
        </div>
        <dl className="staff-card-meta">
          <div>
            <dt>Role</dt>
            <dd><span className={`role-chip role-${row.role.toLowerCase()}`}>{roleLabels[row.role]}</span></dd>
          </div>
          <div>
            <dt>First login</dt>
            <dd>{renderFirstLogin(row)}</dd>
          </div>
          <div>
            <dt>Created</dt>
            <dd className="staff-card-date">{dateLabel(row.createdAt)}</dd>
          </div>
        </dl>
        <div className="staff-card-footer">
          <span className="staff-card-actions-label">Actions</span>
          {renderRowActions(row)}
        </div>
      </article>
    );
  }

  function renderStaffMobileSkeleton(index) {
    return (
      <div className="staff-card staff-card-skeleton" key={`staff-mobile-skeleton-${index}`} aria-hidden="true">
        <div className="staff-card-header">
          <div className="staff-card-identity">
            <span className="skeleton-circle" />
            <div className="staff-card-skeleton-lines">
              <span className={`skeleton-bar ${index % 2 === 0 ? 'w-lg' : 'w-md'}`} />
              <span className="skeleton-bar w-sm" />
            </div>
          </div>
          <span className="skeleton-bar skeleton-pill" />
        </div>
        <div className="staff-card-meta">
          <div>
            <span className="skeleton-bar skeleton-label" />
            <span className="skeleton-bar skeleton-pill" />
          </div>
          <div>
            <span className="skeleton-bar skeleton-label" />
            <span className="skeleton-bar w-sm" />
          </div>
          <div>
            <span className="skeleton-bar skeleton-label" />
            <span className="skeleton-bar w-sm" />
          </div>
        </div>
        <div className="staff-card-footer">
          <span className="skeleton-bar skeleton-label" />
          <span className="skeleton-bar skeleton-actions" />
        </div>
      </div>
    );
  }

  const columns = [
    { key: 'fullName', label: 'Full name', render: (row) => <div className="person-cell"><span className="table-avatar">{row.fullName.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><strong>{row.fullName}</strong></div> },
    { key: 'employeeId', label: 'Employee ID', render: renderEmployeeIdCell },
    { key: 'username', label: 'Username', render: (row) => <span className="muted">@{row.username}</span> },
    { key: 'role', label: 'Role', render: (row) => <span className={`role-chip role-${row.role.toLowerCase()}`}>{roleLabels[row.role]}</span> },
    { key: 'accountStatus', label: 'Status', render: (row) => <span className={`status-chip status-${row.accountStatus.toLowerCase()}`}><i />{statusLabels[row.accountStatus]}</span> },
    { key: 'mustChangePassword', label: 'First login', render: renderFirstLogin },
    { key: 'createdAt', label: 'Created', render: (row) => dateLabel(row.createdAt) },
    { key: 'actions', label: 'Actions', sortable: false, className: 'actions-head', render: renderRowActions }
  ];

  const createInitial = {
    fullName: '',
    ...(useMockApi ? { username: '', employeeId: '' } : {}),
    role: allowedCreateRoles[0]?.value || 'MANAGER'
  };
  const editInitial = selected ? { ...selected, role: selected.role } : createInitial;

  return (
    <div className="page-stack accounts-page">
      <div className="page-heading">
        <div><h1>Staff Accounts</h1><p>Manage your team’s access, roles, and account status.</p></div>
        <button className="button button-primary accounts-create-btn" onClick={openCreate}><Plus size={18} /> Create Account</button>
      </div>
      {toast && <div className="toast-message" role="status"><ShieldCheck size={16} />{toast}</div>}
      <section className="metric-grid" aria-label="Account summary">
        <article className="metric-card"><div className="metric-top"><span>Total staff accounts</span><span className="metric-icon emerald"><Users size={18} /></span></div><strong>{showMetricSkeleton ? <span className="skeleton-kpi" aria-hidden="true" /> : totalStaffAccounts}</strong><small>{totalSubtitle}</small></article>
        <article className="metric-card"><div className="metric-top"><span>Active accounts</span><span className="metric-icon green"><ShieldCheck size={18} /></span></div><strong>{showMetricSkeleton ? <span className="skeleton-kpi" aria-hidden="true" /> : active}</strong><small>Ready to sign in</small></article>
        <article className="metric-card"><div className="metric-top"><span>Deactivated accounts</span><span className="metric-icon amber"><UserX size={18} /></span></div><strong>{showMetricSkeleton ? <span className="skeleton-kpi" aria-hidden="true" /> : deactivated}</strong><small>Access temporarily paused</small></article>
        <article className="metric-card"><div className="metric-top"><span>First-time password change</span><span className="metric-icon blue"><KeyRound size={18} /></span></div><strong>{showMetricSkeleton ? <span className="skeleton-kpi" aria-hidden="true" /> : pending}</strong><small>Pending first sign-in setup</small></article>
      </section>
      <section className="section-title-row"><div><h2>Staff directory</h2><p>Review and manage team accounts.</p></div><span className="table-count">{directoryTotal} {directoryTotal === 1 ? 'result' : 'results'}</span></section>
      <DataTable
        columns={columns}
        rows={rows}
        searchKeys={['fullName', 'username', 'employeeId']}
        initialQuery={searchParams.get('q') || ''}
        searchValue={searchText}
        onSearchChange={setSearchText}
        searchInputRef={searchInputRef}
        searchShortcut="Ctrl K"
        getRowClassName={(row) => (row.accountStatus === 'DELETED' ? 'row-deleted' : '')}
        serverSide
        searchPlaceholder="Search name, username, or employee ID"
        filters={[
          { key: 'role', label: 'Role', value: listOptions.role, onChange: (value) => setListOptions((current) => ({ ...current, role: value, page: 0 })), options: allowedCreateRoles },
          { key: 'accountStatus', label: 'Status', value: listOptions.status, onChange: handleStatusFilterChange, options: statusFilterOptions }
        ]}
        toolbarLeadExtras={hasActiveFilters ? (
          <button type="button" className="text-button filter-reset-btn" onClick={resetFilters}>
            <X size={13} aria-hidden="true" /> Reset
          </button>
        ) : null}
        toolbarExtras={(
          <button
            type="button"
            role="switch"
            aria-checked={showDeleted}
            className={`deleted-toggle-btn${showDeleted ? ' is-active' : ''}`}
            onClick={toggleShowDeleted}
          >
            <span className="deleted-toggle-track" aria-hidden="true"><span className="deleted-toggle-thumb" /></span>
            <span>{deletedCount > 0 ? `Show deleted (${deletedCount})` : 'Show deleted'}</span>
          </button>
        )}
        loading={loading}
        error={loadError}
        emptyMessage="No staff accounts match these filters."
        emptyHint={hasActiveFilters ? 'Try adjusting your search or clearing the active filters.' : 'Create your first staff account to get started.'}
        emptyAction={hasActiveFilters ? { label: 'Clear filters', onClick: resetFilters } : null}
        skeletonRows={5}
        mobileSkeletonCount={4}
        renderMobileCard={renderStaffMobileCard}
        renderMobileSkeleton={renderStaffMobileSkeleton}
        page={records.page}
        pageSize={listOptions.size}
        totalElements={directoryTotal}
        sortKey={listOptions.sort}
        sortDirection={listOptions.direction}
        onSort={(sort, direction) => {
          setListOptions((current) => ({ ...current, sort, direction, page: 0 }));
        }}
        onPageChange={(page) => setListOptions((current) => ({ ...current, page }))}
      />
      {formMode && <Modal title={formMode === 'create' ? 'Create staff account' : `Edit ${selected.fullName}`} onClose={() => setFormMode('')}>
        <AccountForm
          initial={formMode === 'edit' ? editInitial : createInitial}
          roles={allowedCreateRoles}
          onSubmit={submitForm}
          onCancel={() => setFormMode('')}
          busy={busy}
          error={formError}
          submitLabel={formMode === 'create' ? 'Create account' : 'Save changes'}
        />
      </Modal>}
      {credentials && <Modal title={credentials.heading} onClose={() => setCredentials(null)}>
        <div className="credentials-warning"><ShieldCheck size={19} /><span>Share these credentials securely. The temporary password is shown only in this dialog.</span></div>
        <dl className="credentials-list">
          <div><dt>Full name</dt><dd>{credentials.user.fullName}</dd></div>
          <div><dt>Username</dt><dd>{credentials.user.username}</dd></div>
          <div><dt>Employee ID</dt><dd>{credentials.user.employeeId}</dd></div>
          <div><dt>Role</dt><dd>{roleLabels[credentials.user.role]}</dd></div>
          <div className="credential-secret">
            <dt>Temporary password</dt>
            <dd className="credential-secret-value">
              <span>{credentials.password}</span>
              <button
                type="button"
                className={`employee-id-copy-btn credential-copy-btn${credentials.passwordCopied ? ' is-copied' : ''}`}
                onClick={copyTemporaryPassword}
                aria-label="Copy temporary password"
                title={credentials.passwordCopied ? 'Copied!' : 'Copy temporary password'}
              >
                {credentials.passwordCopied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
              </button>
            </dd>
          </div>
        </dl>
        <FormFeedback type="info">{credentials.copyError}</FormFeedback>
        <div className="dialog-actions">
          <button className="button button-secondary" type="button" onClick={() => setCredentials(null)}>Close</button>
          <button className="button button-primary" type="button" onClick={copyCredentials}>
            {credentials.copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            {credentials.copied ? 'Copied' : 'Copy all credentials'}
          </button>
        </div>
      </Modal>}
      <ConfirmDialog
        open={Boolean(confirmation)}
        title={confirmation?.type === 'delete' ? 'Delete this account?' : confirmation?.type === 'reset' ? 'Reset this password?' : confirmation?.account?.accountStatus === 'ACTIVE' ? 'Deactivate this account?' : 'Reactivate this account?'}
        message={confirmation?.type === 'delete'
          ? `${confirmation.account.fullName} will lose access. The account will be retained in audit history.`
          : confirmation?.type === 'reset'
            ? `A new one-time temporary password will be generated for ${confirmation.account.fullName}. Their existing password will stop working.`
            : confirmation?.account?.accountStatus === 'ACTIVE'
              ? `${confirmation.account.fullName} will no longer be able to sign in until reactivated.`
              : `${confirmation?.account?.fullName} will be able to sign in again.`}
        confirmLabel={confirmation?.type === 'delete' ? 'Soft delete' : confirmation?.type === 'reset' ? 'Reset password' : confirmation?.account?.accountStatus === 'ACTIVE' ? 'Deactivate' : 'Reactivate'}
        tone={confirmation?.type === 'status' && confirmation?.account?.accountStatus !== 'ACTIVE' ? 'primary' : 'danger'}
        onConfirm={runAction}
        onClose={() => setConfirmation(null)}
        busy={busy}
      />
      {confirmation?.error && <div className="floating-error"><FormFeedback>{confirmation.error}</FormFeedback></div>}
    </div>
  );
}

