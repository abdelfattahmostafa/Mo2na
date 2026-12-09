import { useEffect, useMemo, useState } from 'react';
import { Clock3, Download, RefreshCw, Shield, UserRound, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import * as api from '../api';
import DataTable from '../components/DataTable';
import FormFeedback from '../components/FormFeedback';
import { sanitizeAuditValues } from '../api/auditSafety';
import { useAuth } from '../context/AuthContext';

const actionTypes = [
  'PASSWORD_CHANGED', 'PASSWORD_RESET', 'USER_CREATED', 'USER_UPDATED',
  'USER_ACTIVATED', 'USER_DEACTIVATED', 'USER_REACTIVATED', 'USER_SOFT_DELETED'
];
const moduleLabels = { IDENTITY: 'Identity', STAFF: 'Staff' };
const actionLabel = (value) => value.toLowerCase().split('_').map((part) => part[0].toUpperCase() + part.slice(1)).join(' ');
const prettyKey = (value) => value.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase());
const formatDate = (value) => new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
const resolveActorEmployeeId = (actors, performedBy) => {
  const match = actors.find((actor) => actor.employeeId === performedBy || String(actor.userId) === String(performedBy));
  return match?.employeeId || String(performedBy);
};

function escapeCsvCell(value) {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function DetailsModal({ record, actors, onClose, loading, error }) {
  if (!record && !loading && !error) return null;
  return (
    <div className="modal-backdrop drawer-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <aside className="details-drawer" role="dialog" aria-modal="true" aria-labelledby="detail-title">
        <header className="drawer-header"><div><span className="eyebrow">AUDIT RECORD</span><h2 id="detail-title">Event details</h2></div><button className="icon-button" onClick={onClose} aria-label="Close details"><X size={19} /></button></header>
        {loading && <div className="drawer-loading"><span className="spinner small" /> Loading record…</div>}
        {error && <FormFeedback>{error}</FormFeedback>}
        {record && <div className="drawer-body">
          <div className="detail-meta">
            <div><span>Action</span><strong>{actionLabel(record.actionType)}</strong></div>
            <div><span>Time</span><strong>{formatDate(record.performedAt)}</strong></div>
            <div><span>Performed by</span><strong>{record.performedBy == null ? <span className="system-badge"><Shield size={13} />System</span> : resolveActorEmployeeId(actors, record.performedBy)}</strong></div>
            <div><span>Entity</span><strong>{record.affectedEntityName} · {record.affectedEntityId}</strong></div>
          </div>
          <div className="diff-heading"><h3>Change summary</h3><span>Read-only</span></div>
          <div className="diff-grid">
            <section className="diff-panel old"><h4>Previous values</h4><ValueList values={record.oldValues} empty="No previous values for this event." /></section>
            <section className="diff-panel new"><h4>New values</h4><ValueList values={record.newValues} empty="No new values for this event." /></section>
          </div>
          <p className="audit-privacy"><Shield size={14} /> Secret values are excluded from audit snapshots.</p>
        </div>}
      </aside>
    </div>
  );
}

function ValueList({ values, empty }) {
  const safeEntries = Object.entries(sanitizeAuditValues(values || {}));
  if (!safeEntries.length) return <p className="empty-values">{empty}</p>;
  return <dl className="value-list">{safeEntries.map(([key, value]) => (
    <div key={key}><dt>{prettyKey(key)}</dt><dd>{typeof value === 'object' && value !== null ? JSON.stringify(value, null, 2) : String(value ?? '—')}</dd></div>
  ))}</dl>;
}

export default function AuditLogsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const urlQuery = searchParams.get('q') || '';
  const [actors, setActors] = useState([]);
  const [filters, setFilters] = useState({ performedBy: '', moduleName: '', actionType: '', affectedEntityName: '', affectedEntityId: '', from: '', to: '' });
  const [records, setRecords] = useState({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 });
  const [page, setPage] = useState(0);
  const [refreshTick, setRefreshTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const dateRangeInvalid = Boolean(filters.from && filters.to && filters.from > filters.to);

  useEffect(() => {
    setPage(0);
  }, [urlQuery]);

  useEffect(() => {
    api.listUsers({ page: 0, size: 100 })
      .then((result) => {
        const list = result.items || [];
        const hasCurrentUser = user && list.some((actor) => actor.userId === user.userId || actor.employeeId === user.employeeId);
        setActors(user && !hasCurrentUser ? [user, ...list] : list);
      })
      .catch((requestError) => setError(requestError.message));
  }, [user]);

  useEffect(() => {
    if (dateRangeInvalid) {
      setError('');
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    setError('');
    const query = {
      page,
      size: 20,
      ...(urlQuery ? { search: urlQuery } : {}),
      ...Object.fromEntries(Object.entries(filters).filter(([, value]) => value))
    };
    api.listAuditLogs(query).then((result) => {
      if (active) setRecords(result);
    }).catch((requestError) => {
      if (active) setError(requestError.message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [filters, page, urlQuery, dateRangeInvalid, refreshTick]);

  useEffect(() => {
    if (!selectedId) return undefined;
    let active = true;
    setDetail(null);
    setDetailError('');
    setDetailLoading(true);
    api.getAuditLog(selectedId).then((value) => {
      if (active) setDetail(value);
    }).catch((requestError) => {
      if (active) setDetailError(requestError.message);
    }).finally(() => {
      if (active) setDetailLoading(false);
    });
    return () => { active = false; };
  }, [selectedId]);

  const actorOptions = useMemo(() => actors.map((actor) => ({
    value: actor.employeeId,
    label: `${actor.fullName} (${actor.employeeId})`
  })), [actors]);

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(0);
  }

  function exportCsv() {
    if (!records.items.length) return;
    const headers = ['Audit ID', 'Timestamp', 'Performed By', 'Module', 'Action', 'Affected Entity', 'Entity ID'];
    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...records.items.map((row) => [
        row.auditLogId,
        row.performedAt,
        row.performedBy == null ? 'System' : resolveActorEmployeeId(actors, row.performedBy),
        moduleLabels[row.moduleName] || row.moduleName,
        actionLabel(row.actionType),
        row.affectedEntityName,
        row.affectedEntityId
      ].map(escapeCsvCell).join(','))
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mouna-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const columns = [
    { key: 'performedAt', label: 'Timestamp', sortable: false, render: (row) => <span className="timestamp-cell"><Clock3 size={14} />{formatDate(row.performedAt)}</span> },
    { key: 'performedBy', label: 'Performed by', sortable: false, render: (row) => row.performedBy == null ? <span className="system-badge"><Shield size={13} />System</span> : <span className="actor-cell"><span className="tiny-avatar"><UserRound size={13} /></span>{resolveActorEmployeeId(actors, row.performedBy)}</span> },
    { key: 'moduleName', label: 'Module', sortable: false, render: (row) => <span className={`module-chip module-${row.moduleName.toLowerCase()}`}>{moduleLabels[row.moduleName] || row.moduleName}</span> },
    { key: 'actionType', label: 'Action', sortable: false, render: (row) => <span className="action-name">{actionLabel(row.actionType)}</span> },
    { key: 'affectedEntityName', label: 'Affected entity', sortable: false },
    { key: 'affectedEntityId', label: 'Entity ID', sortable: false, render: (row) => <span className="mono-text">{row.affectedEntityId}</span> },
    { key: 'details', label: '', sortable: false, render: (row) => <button className="text-button detail-button" onClick={() => setSelectedId(row.auditLogId)}>View details <span>→</span></button> }
  ];

  return (
    <div className="page-stack">
      <div className="page-heading audit-heading">
        <div><div className="breadcrumb">Workspace <span>/</span> Governance</div><h1>Audit Log</h1><p>Immutable history of identity and staff account changes.</p></div>
        <div className="audit-heading-actions">
          <span
            className="read-only-label"
            title="Records are generated automatically for successful staff and identity actions. Passwords and tokens are never recorded."
          >
            <Shield size={15} /> Read only · Secrets excluded
          </span>
          <button
            className="button button-secondary audit-action-btn"
            type="button"
            onClick={() => setRefreshTick((tick) => tick + 1)}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? 'spin-icon' : ''} /> Refresh
          </button>
          <button
            className="button button-secondary audit-action-btn"
            type="button"
            onClick={exportCsv}
            disabled={loading || !records.items.length}
          >
            <Download size={15} /> Export CSV
          </button>
        </div>
      </div>
      <section className="filter-card">
        <div className="filter-card-heading"><div><h2>Filter records</h2><p>Combine filters to narrow the history.</p></div><button className="text-button" onClick={() => { setFilters({ performedBy: '', moduleName: '', actionType: '', affectedEntityName: '', affectedEntityId: '', from: '', to: '' }); if (urlQuery) setSearchParams({}, { replace: true }); setPage(0); }}>Clear all</button></div>
        <div className="audit-filter-grid">
          <label><span>Actor</span><select value={filters.performedBy} onChange={(event) => updateFilter('performedBy', event.target.value)}><option value="">All actors</option>{actorOptions.map((actor) => <option key={actor.value} value={actor.value}>{actor.label}</option>)}</select></label>
          <label><span>Module</span><select value={filters.moduleName} onChange={(event) => updateFilter('moduleName', event.target.value)}><option value="">All modules</option><option value="IDENTITY">Identity</option><option value="STAFF">Staff</option></select></label>
          <label><span>Action type</span><select value={filters.actionType} onChange={(event) => updateFilter('actionType', event.target.value)}><option value="">All actions</option>{actionTypes.map((action) => <option key={action} value={action}>{actionLabel(action)}</option>)}</select></label>
          <label><span>Affected entity</span><input value={filters.affectedEntityName} onChange={(event) => updateFilter('affectedEntityName', event.target.value)} placeholder="e.g. User" /></label>
          <label><span>Entity ID</span><input value={filters.affectedEntityId} onChange={(event) => updateFilter('affectedEntityId', event.target.value)} placeholder="Search ID" /></label>
          <label><span>From</span><input type="date" value={filters.from} onChange={(event) => updateFilter('from', event.target.value)} /></label>
          <label><span>To</span><input type="date" value={filters.to} onChange={(event) => updateFilter('to', event.target.value)} /></label>
        </div>
        {dateRangeInvalid && <FormFeedback className="date-range-error">Start date must be before or equal to end date.</FormFeedback>}
      </section>
      <section className="section-title-row audit-table-title"><div><h2>Event history</h2><p>Newest records appear first.</p></div><span className="table-count">{records.totalElements} records</span></section>
      <DataTable
        columns={columns}
        rows={records.items}
        searchKeys={[]}
        showSearch={false}
        loading={loading}
        error={error}
        emptyMessage="No audit events match the selected filters."
        page={page}
        pageSize={records.size}
        totalElements={records.totalElements}
        onPageChange={setPage}
      />
      {selectedId && <DetailsModal record={detail} actors={actors} loading={detailLoading} error={detailError} onClose={() => { setSelectedId(null); setDetail(null); }} />}
    </div>
  );
}
