import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, KeyRound, Pencil, Plus, RotateCcw, ShieldCheck, Trash2, Users, UserX } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import * as api from '../api';
import { useMockApi } from '../api';
import ConfirmDialog from '../components/ConfirmDialog';
import DataTable from '../components/DataTable';
import FormFeedback from '../components/FormFeedback';
import { useAuth } from '../context/AuthContext';

const roleLabels = { OWNER: 'Owner', MANAGER: 'Manager', CASHIER: 'Cashier', STOREKEEPER: 'Storekeeper' };
const roleOptions = Object.entries(roleLabels).map(([value, label]) => ({ value, label }));
const statusLabels = { ACTIVE: 'Active', DEACTIVATED: 'Deactivated', DELETED: 'Deleted' };
const dateLabel = (value) => value ? new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(new Date(value)) : '—';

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
  const [searchParams] = useSearchParams();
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
  const [searchText, setSearchText] = useState(urlQuery);
  const [userSorted, setUserSorted] = useState(false);
  const [deletedCount, setDeletedCount] = useState(0);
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

  const loadUsers = useCallback(async (options = listOptions) => {
    setLoading(true);
    setLoadError('');
    try {
      const result = await api.listUsers(options);
      setRecords(result);
      if (!options.search && !options.role && !options.status && result.summary != null) {
        const nonDeleted = Number(result.summary.active || 0) + Number(result.summary.deactivated || 0);
        setDeletedCount(Math.max(0, Number(result.totalElements || 0) - nonDeleted));
      }
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }, [listOptions]);

  useEffect(() => {
    setSearchText(urlQuery);
    setListOptions((current) => (
      current.search === urlQuery ? current : { ...current, search: urlQuery, page: 0 }
    ));
  }, [urlQuery]);
  useEffect(() => { loadUsers(); }, [loadUsers]);
  useEffect(() => {
    if (searchText === listOptions.search) return undefined;
    const timer = window.setTimeout(() => {
      setListOptions((current) => ({ ...current, search: searchText, page: 0 }));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchText, listOptions.search]);
  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(''), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);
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

  const rows = useMemo(() => {
    const items = records.items || [];
    if (listOptions.status || userSorted) return items;
    const activeOrPaused = [];
    const softDeleted = [];
    items.forEach((row) => {
      if (row.accountStatus === 'DELETED') softDeleted.push(row);
      else activeOrPaused.push(row);
    });
    return [...activeOrPaused, ...softDeleted];
  }, [records.items, listOptions.status, userSorted]);

  const directoryTotal = records.totalElements;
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
    try {
      await navigator.clipboard.writeText(text);
      setCredentials({ ...credentials, copied: true });
    } catch {
      setCredentials({ ...credentials, copyError: 'Clipboard access was unavailable. Select and copy the credentials manually.' });
    }
  }

  const columns = [
    { key: 'employeeId', label: 'Employee ID', render: (row) => <span className="mono-text">{row.employeeId}</span> },
    { key: 'fullName', label: 'Full name', render: (row) => <div className="person-cell"><span className="table-avatar">{row.fullName.split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</span><strong>{row.fullName}</strong></div> },
    { key: 'username', label: 'Username', render: (row) => <span className="muted">@{row.username}</span> },
    { key: 'role', label: 'Role', render: (row) => <span className={`role-chip role-${row.role.toLowerCase()}`}>{roleLabels[row.role]}</span> },
    { key: 'accountStatus', label: 'Status', render: (row) => <span className={`status-chip status-${row.accountStatus.toLowerCase()}`}><i />{statusLabels[row.accountStatus]}</span> },
    { key: 'mustChangePassword', label: 'First login', render: (row) => {
      if (row.accountStatus === 'DELETED') return <span className="muted" aria-label="Not applicable">—</span>;
      return row.mustChangePassword
        ? <span className="first-login pending">Password pending</span>
        : <span className="first-login complete"><ShieldCheck size={14} /> Complete</span>;
    } },
    { key: 'createdAt', label: 'Created', render: (row) => dateLabel(row.createdAt) },
    { key: 'actions', label: 'Actions', sortable: false, className: 'actions-head', render: (row) => {
      const managedRole = user.role === 'OWNER'
        ? row.role === 'MANAGER'
        : ['CASHIER', 'STOREKEEPER'].includes(row.role);
      const canManageAccount = managedRole && row.userId !== user.userId;
      return (
      <div className="row-actions">
        {row.accountStatus !== 'DELETED' && canManageAccount && (
          <>
            <button className="icon-button row-action-btn" onClick={() => openEdit(row)} title="Edit" aria-label={`Edit ${row.fullName}`}><Pencil size={15} /></button>
            <button className="icon-button row-action-btn" onClick={() => setConfirmation({ type: 'reset', account: row })} title="Reset password" aria-label={`Reset password for ${row.fullName}`}><RotateCcw size={15} /></button>
            <button className="icon-button row-action-btn" onClick={() => setConfirmation({ type: 'status', account: row })} title={row.accountStatus === 'ACTIVE' ? 'Deactivate' : 'Reactivate'} aria-label={`${row.accountStatus === 'ACTIVE' ? 'Deactivate' : 'Reactivate'} ${row.fullName}`}><UserX size={15} /></button>
            <span className="row-actions-divider" aria-hidden="true" />
            <button className="icon-button row-action-btn danger-hover" onClick={() => setConfirmation({ type: 'delete', account: row })} title="Delete" aria-label={`Delete ${row.fullName}`}><Trash2 size={15} /></button>
          </>
        )}
        {row.accountStatus === 'DELETED' && <span className="muted" aria-label="No actions available">—</span>}
        {row.accountStatus !== 'DELETED' && !canManageAccount && <span className="muted">—</span>}
      </div>
    ); } }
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
        <div><h1>Accounts</h1><p>Manage your team’s access, roles, and account status.</p></div>
        <button className="button button-primary accounts-create-btn" onClick={openCreate}><Plus size={18} /> Create Account</button>
      </div>
      {toast && <div className="toast-message" role="status"><ShieldCheck size={16} />{toast}</div>}
      <section className="metric-grid" aria-label="Account summary">
        <article className="metric-card metric-lead"><div className="metric-top"><span>Total staff accounts</span><span className="metric-icon emerald"><Users size={18} /></span></div><strong>{showMetricSkeleton ? <span className="skeleton-kpi" aria-hidden="true" /> : totalStaffAccounts}</strong><small>{totalSubtitle}</small></article>
        <article className="metric-card"><div className="metric-top"><span>Active accounts</span><span className="metric-icon green"><ShieldCheck size={18} /></span></div><strong>{showMetricSkeleton ? <span className="skeleton-kpi" aria-hidden="true" /> : active}</strong><small>Ready to sign in</small></article>
        <article className="metric-card"><div className="metric-top"><span>Deactivated accounts</span><span className="metric-icon amber"><UserX size={18} /></span></div><strong>{showMetricSkeleton ? <span className="skeleton-kpi" aria-hidden="true" /> : deactivated}</strong><small>Access temporarily paused</small></article>
        <article className="metric-card"><div className="metric-top"><span>First-time password change</span><span className="metric-icon blue"><KeyRound size={18} /></span></div><strong>{showMetricSkeleton ? <span className="skeleton-kpi" aria-hidden="true" /> : pending}</strong><small>Pending first sign-in setup</small></article>
      </section>
      <section className="section-title-row"><div><h2>Staff directory</h2><p>Review and manage team accounts.</p></div><span className="table-count">{directoryTotal} staff members</span></section>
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
          { key: 'accountStatus', label: 'Status', value: listOptions.status, onChange: (value) => setListOptions((current) => ({ ...current, status: value, page: 0 })), options: Object.entries(statusLabels).map(([value, label]) => ({ value, label })) }
        ]}
        loading={loading}
        error={loadError}
        emptyMessage="No staff accounts match these filters."
        page={records.page}
        pageSize={records.size}
        totalElements={records.totalElements}
        sortKey={listOptions.sort}
        sortDirection={listOptions.direction}
        onSort={(sort, direction) => {
          setUserSorted(true);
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
          <div className="credential-secret"><dt>Temporary password</dt><dd>{credentials.password}</dd></div>
        </dl>
        <FormFeedback type="info">{credentials.copyError}</FormFeedback>
        <div className="dialog-actions">
          <button className="button button-secondary" onClick={() => setCredentials(null)}>Close</button>
          <button className="button button-primary" onClick={copyCredentials}><Copy size={16} />{credentials.copied ? 'Copied' : 'Copy credentials'}</button>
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

