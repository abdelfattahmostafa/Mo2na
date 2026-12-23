import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, Download, RefreshCw, Search, Shield, X } from 'lucide-react';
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
const quickDatePresets = [
  { key: 'today', label: 'Today', daysBack: 0 },
  { key: 'last7', label: 'Last 7 Days', daysBack: 6 },
  { key: 'last30', label: 'Last 30 Days', daysBack: 29 }
];

function formatDateInputValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getQuickDateRange(daysBack) {
  const end = new Date();
  const start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - daysBack);
  return {
    from: formatDateInputValue(start),
    to: formatDateInputValue(end)
  };
}
const moduleLabels = { IDENTITY: 'Identity', STAFF: 'Staff' };
const actionLabel = (value) => value.toLowerCase().split('_').map((part) => part[0].toUpperCase() + part.slice(1)).join(' ');
const getActionTone = (actionType) => {
  const value = String(actionType || '').toUpperCase();
  if (/(DELETED|DEACTIVATED|LOCKED|REVOKED)/.test(value)) return 'danger';
  if (/(CREATED|ACTIVATED|REACTIVATED|RESTORED)/.test(value)) return 'success';
  if (/RESET/.test(value)) return 'amber';
  if (/(PASSWORD|UPDATED|CHANGED)/.test(value)) return 'info';
  return 'neutral';
};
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

const statusLabels = { ACTIVE: 'Active', DEACTIVATED: 'Deactivated', DELETED: 'Deleted' };
const roleLabels = { OWNER: 'Owner', MANAGER: 'Manager', CASHIER: 'Cashier', STOREKEEPER: 'Storekeeper' };

function renderAuditValue(key, value) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') return JSON.stringify(value, null, 2);
  const str = String(value);
  const upper = str.toUpperCase();
  if (/status$/i.test(key) && statusLabels[upper]) {
    return (
      <span className={`status-chip audit-value-pill status-${upper.toLowerCase()}`}>
        <i />{statusLabels[upper]}
      </span>
    );
  }
  if (/role$/i.test(key) && roleLabels[upper]) {
    return roleLabels[upper];
  }
  return str;
}

function DetailsModal({ record, actors, onClose, loading, error }) {
  if (!record && !loading && !error) return null;
  const moduleKey = record?.moduleName ? record.moduleName.toLowerCase() : '';
  return (
    <div className="modal-backdrop drawer-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <aside className="details-drawer" role="dialog" aria-modal="true" aria-labelledby="detail-title">
        <header className="drawer-header">
          <div>
            <span className="eyebrow">AUDIT RECORD</span>
            <div className="drawer-title-row">
              <h2 id="detail-title">Event details</h2>
              {record?.moduleName && (
                <span className={`module-chip module-${moduleKey}`}>
                  {moduleLabels[record.moduleName] || record.moduleName}
                </span>
              )}
            </div>
          </div>
          <button className="icon-button" onClick={onClose} aria-label="Close details"><X size={19} /></button>
        </header>
        {loading && <div className="drawer-loading"><span className="spinner small" /> Loading record…</div>}
        {error && <FormFeedback>{error}</FormFeedback>}
        {record && <div className="drawer-body">
          <div className="detail-meta">
            <div className="detail-meta-item">
              <span className="detail-meta-label">Action</span>
              <span className={`action-name action-${getActionTone(record.actionType)}`}>
                <i className="action-dot" aria-hidden="true" />
                {actionLabel(record.actionType)}
              </span>
            </div>
            <div className="detail-meta-item">
              <span className="detail-meta-label">Time</span>
              <span className="detail-meta-value">{formatDate(record.performedAt)}</span>
            </div>
            <div className="detail-meta-item">
              <span className="detail-meta-label">Performed by</span>
              <span className="detail-meta-value">
                {record.performedBy == null
                  ? <span className="system-badge"><Shield size={12} aria-hidden="true" />System</span>
                  : resolveActorEmployeeId(actors, record.performedBy)}
              </span>
            </div>
            <div className="detail-meta-item">
              <span className="detail-meta-label">Entity</span>
              <span className="detail-meta-value">{record.affectedEntityName} · {record.affectedEntityId}</span>
            </div>
          </div>
          <div className="diff-heading"><h3>Change summary</h3><span>Read-only</span></div>
          <div className="diff-grid">
            <section className="diff-panel old"><h4>Previous values</h4><ValueList values={record.oldValues} empty="No previous values for this event." /></section>
            <div className="diff-arrow" aria-hidden="true"><ArrowRight size={15} /></div>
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
    <div key={key}><dt>{prettyKey(key)}</dt><dd>{renderAuditValue(key, value)}</dd></div>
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
  const entityIdInputRef = useRef(null);
  const dateRangeInvalid = Boolean(filters.from && filters.to && filters.from > filters.to);
  const hasActiveFilters = Boolean(urlQuery || Object.values(filters).some(Boolean));
  const activeQuickDateKey = quickDatePresets.find((preset) => {
    const range = getQuickDateRange(preset.daysBack);
    return filters.from === range.from && filters.to === range.to;
  })?.key || '';

  useEffect(() => {
    setPage(0);
  }, [urlQuery]);

  useEffect(() => {
    function handleSearchShortcut(event) {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        entityIdInputRef.current?.focus();
        entityIdInputRef.current?.select();
      }
    }
    window.addEventListener('keydown', handleSearchShortcut);
    return () => window.removeEventListener('keydown', handleSearchShortcut);
  }, []);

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
    const normalizedFilters = {
      ...filters,
      affectedEntityId: filters.affectedEntityId.trim().toUpperCase()
    };
    const query = {
      page,
      size: 20,
      ...(urlQuery ? { search: urlQuery } : {}),
      ...Object.fromEntries(Object.entries(normalizedFilters).filter(([, value]) => value))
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

  function toggleQuickDate(preset) {
    if (activeQuickDateKey === preset.key) {
      setFilters((current) => ({ ...current, from: '', to: '' }));
    } else {
      const range = getQuickDateRange(preset.daysBack);
      setFilters((current) => ({ ...current, from: range.from, to: range.to }));
    }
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

  function clearAllFilters() {
    setFilters({ performedBy: '', moduleName: '', actionType: '', affectedEntityName: '', affectedEntityId: '', from: '', to: '' });
    if (urlQuery) setSearchParams({}, { replace: true });
    setPage(0);
  }

  function renderAuditMobileCard(row, index) {
    return (
      <article key={row.auditLogId ?? index} className="staff-card audit-card">
        <div className="staff-card-header">
          <span className={`action-name action-${getActionTone(row.actionType)}`}>
            <i className="action-dot" aria-hidden="true" />
            {actionLabel(row.actionType)}
          </span>
          <span className={`module-chip module-${row.moduleName.toLowerCase()}`}>
            {moduleLabels[row.moduleName] || row.moduleName}
          </span>
        </div>
        <dl className="staff-card-meta audit-card-meta">
          <div>
            <dt>Performed by</dt>
            <dd>
              {row.performedBy == null
                ? <span className="system-badge"><Shield size={12} aria-hidden="true" />System</span>
                : <span className="actor-cell">{resolveActorEmployeeId(actors, row.performedBy)}</span>}
            </dd>
          </div>
          <div>
            <dt>Entity</dt>
            <dd className="audit-card-entity">
              <span>{row.affectedEntityName}</span>
              <span className="staff-card-dot" aria-hidden="true">·</span>
              <span className="mono-text">{row.affectedEntityId}</span>
            </dd>
          </div>
          <div>
            <dt>Timestamp</dt>
            <dd className="timestamp-cell">{formatDate(row.performedAt)}</dd>
          </div>
        </dl>
        <div className="staff-card-footer audit-card-footer">
          <button className="text-button detail-button" type="button" onClick={() => setSelectedId(row.auditLogId)}>
            View details <span aria-hidden="true">→</span>
          </button>
        </div>
      </article>
    );
  }

  function renderAuditMobileSkeleton(index) {
    return (
      <div className="staff-card staff-card-skeleton audit-card-skeleton" key={`audit-mobile-skeleton-${index}`} aria-hidden="true">
        <div className="staff-card-header">
          <span className={`skeleton-bar ${index % 2 === 0 ? 'w-lg' : 'w-md'}`} />
          <span className="skeleton-bar skeleton-pill" />
        </div>
        <div className="staff-card-meta audit-card-meta">
          <div>
            <span className="skeleton-bar skeleton-label" />
            <span className="skeleton-bar w-sm" />
          </div>
          <div>
            <span className="skeleton-bar skeleton-label" />
            <span className="skeleton-bar w-md" />
          </div>
          <div>
            <span className="skeleton-bar skeleton-label" />
            <span className="skeleton-bar w-md" />
          </div>
        </div>
        <div className="staff-card-footer audit-card-footer">
          <span className="skeleton-bar skeleton-actions" />
        </div>
      </div>
    );
  }

  const columns = [
    { key: 'performedAt', label: 'Timestamp', sortable: false, render: (row) => <span className="timestamp-cell">{formatDate(row.performedAt)}</span> },
    { key: 'performedBy', label: 'Performed by', sortable: false, render: (row) => row.performedBy == null ? <span className="system-badge"><Shield size={12} aria-hidden="true" />System</span> : <span className="actor-cell">{resolveActorEmployeeId(actors, row.performedBy)}</span> },
    { key: 'moduleName', label: 'Module', sortable: false, render: (row) => <span className={`module-chip module-${row.moduleName.toLowerCase()}`}>{moduleLabels[row.moduleName] || row.moduleName}</span> },
    { key: 'actionType', label: 'Action', sortable: false, render: (row) => <span className={`action-name action-${getActionTone(row.actionType)}`}><i className="action-dot" aria-hidden="true" />{actionLabel(row.actionType)}</span> },
    { key: 'affectedEntityName', label: 'Affected entity', sortable: false },
    { key: 'affectedEntityId', label: 'Entity ID', sortable: false, render: (row) => <span className="mono-text">{row.affectedEntityId}</span> },
    { key: 'details', label: 'Details', sortable: false, className: 'details-head', cellClassName: 'details-cell', render: (row) => <button className="text-button detail-button" type="button" onClick={() => setSelectedId(row.auditLogId)}>View details <span aria-hidden="true">→</span></button> }
  ];

  const filterToolbar = (
    <div className="audit-filter-bar" role="region" aria-label="Filter audit records">
      <div className="audit-filter-row audit-filter-primary">
        <label className="audit-id-search">
          <Search size={15} aria-hidden="true" />
          <input
            ref={entityIdInputRef}
            aria-label="Entity ID"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            style={filters.affectedEntityId ? { textTransform: 'uppercase' } : undefined}
            value={filters.affectedEntityId}
            onChange={(event) => updateFilter('affectedEntityId', event.target.value)}
            onBlur={() => setFilters((current) => {
              const normalized = current.affectedEntityId.trim().toUpperCase();
              return normalized === current.affectedEntityId
                ? current
                : { ...current, affectedEntityId: normalized };
            })}
            placeholder="Search Entity ID"
          />
          <kbd className="table-search-kbd">Ctrl K</kbd>
        </label>
        <label className="audit-select">
          <span className="sr-only">Actor</span>
          <select aria-label="Actor" value={filters.performedBy} onChange={(event) => updateFilter('performedBy', event.target.value)}>
            <option value="">Actor: All</option>
            {actorOptions.map((actor) => <option key={actor.value} value={actor.value}>{actor.label}</option>)}
          </select>
          <ChevronDown size={14} aria-hidden="true" />
        </label>
        <label className="audit-select">
          <span className="sr-only">Module</span>
          <select aria-label="Module" value={filters.moduleName} onChange={(event) => updateFilter('moduleName', event.target.value)}>
            <option value="">Module: All</option>
            <option value="IDENTITY">Identity</option>
            <option value="STAFF">Staff</option>
          </select>
          <ChevronDown size={14} aria-hidden="true" />
        </label>
        <label className="audit-select">
          <span className="sr-only">Action type</span>
          <select aria-label="Action type" value={filters.actionType} onChange={(event) => updateFilter('actionType', event.target.value)}>
            <option value="">Action: All</option>
            {actionTypes.map((action) => <option key={action} value={action}>{actionLabel(action)}</option>)}
          </select>
          <ChevronDown size={14} aria-hidden="true" />
        </label>
      </div>
      <div className="audit-filter-row audit-filter-secondary">
        <label className="audit-inline-field">
          <span>Entity</span>
          <input
            aria-label="Affected entity"
            value={filters.affectedEntityName}
            onChange={(event) => updateFilter('affectedEntityName', event.target.value)}
            placeholder="e.g. User"
          />
        </label>
        <div className="audit-date-group">
          <label className="audit-inline-field audit-date-field">
            <span>From</span>
            <input type="date" aria-label="From" value={filters.from} onChange={(event) => updateFilter('from', event.target.value)} />
          </label>
          <span className="audit-date-sep" aria-hidden="true">–</span>
          <label className="audit-inline-field audit-date-field">
            <span>To</span>
            <input type="date" aria-label="To" value={filters.to} onChange={(event) => updateFilter('to', event.target.value)} />
          </label>
        </div>
        <div className="audit-date-presets" role="group" aria-label="Quick date ranges">
          {quickDatePresets.map((preset) => {
            const isActive = activeQuickDateKey === preset.key;
            return (
              <button
                key={preset.key}
                type="button"
                className={`audit-date-chip${isActive ? ' is-active' : ''}`}
                aria-pressed={isActive}
                onClick={() => toggleQuickDate(preset)}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
        {hasActiveFilters && (
          <button className="text-button audit-clear-btn" type="button" onClick={clearAllFilters}>
            <X size={13} aria-hidden="true" /> Clear all
          </button>
        )}
      </div>
      {dateRangeInvalid && <FormFeedback className="date-range-error">Start date must be before or equal to end date.</FormFeedback>}
    </div>
  );

  return (
    <div className="page-stack audit-page">
      <div className="page-heading audit-heading">
        <div>
          <h1>Audit Log</h1>
          <p>Immutable history of identity and staff account changes.</p>
        </div>
        <div className="audit-heading-actions">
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
      <section className="section-title-row audit-table-title"><div><h2>Event history</h2><p>Newest records appear first.</p></div><span className="table-count">{records.totalElements} records</span></section>
      <DataTable
        columns={columns}
        rows={records.items}
        searchKeys={[]}
        showSearch={false}
        toolbar={filterToolbar}
        loading={loading}
        error={error}
        emptyMessage="No audit events match the selected filters."
        emptyHint={hasActiveFilters ? 'Try broadening your date range or clearing active filters.' : 'Events will appear here as staff and identity actions occur.'}
        emptyAction={hasActiveFilters ? { label: 'Clear filters', onClick: clearAllFilters } : null}
        skeletonRows={5}
        mobileSkeletonCount={4}
        renderMobileCard={renderAuditMobileCard}
        renderMobileSkeleton={renderAuditMobileSkeleton}
        page={page}
        pageSize={records.size}
        totalElements={records.totalElements}
        onPageChange={setPage}
      />
      {selectedId && <DetailsModal record={detail} actors={actors} loading={detailLoading} error={detailError} onClose={() => { setSelectedId(null); setDetail(null); }} />}
    </div>
  );
}
