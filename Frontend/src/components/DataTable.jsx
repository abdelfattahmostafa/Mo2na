import { useEffect, useMemo, useState } from 'react';
import { ArrowUp, ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, Inbox, Search } from 'lucide-react';

function renderSkeletonCell(column, rowIndex, colIndex) {
  if (column.key === 'fullName') {
    return (
      <div className="skeleton-person" aria-hidden="true">
        <span className="skeleton-circle" />
        <span className={`skeleton-bar ${rowIndex % 2 === 0 ? 'w-lg' : 'w-md'}`} />
      </div>
    );
  }
  if (['role', 'accountStatus', 'moduleName'].includes(column.key)) {
    return <span className="skeleton-bar skeleton-pill" aria-hidden="true" />;
  }
  if (['actions', 'details'].includes(column.key)) {
    return <span className="skeleton-bar skeleton-actions" aria-hidden="true" />;
  }
  const widths = ['w-sm', 'w-md', 'w-lg', 'w-md'];
  const widthClass = widths[(rowIndex + colIndex) % widths.length];
  return <span className={`skeleton-bar ${widthClass}`} aria-hidden="true" />;
}

export default function DataTable({
  columns,
  rows = [],
  searchKeys = [],
  showSearch = true,
  initialQuery = '',
  searchPlaceholder = 'Search records…',
  filters = [],
  loading = false,
  error = '',
  emptyMessage = 'No records found.',
  emptyHint = '',
  emptyAction = null,
  page: externalPage,
  pageSize = 8,
  totalElements,
  onPageChange,
  sortKey: externalSortKey,
  sortDirection: externalSortDirection,
  onSort,
  searchValue,
  onSearchChange,
  searchInputRef,
  searchShortcut = '',
  toolbar = null,
  toolbarLeadExtras = null,
  toolbarExtras = null,
  getRowClassName,
  serverSide = false,
  skeletonRows,
  renderMobileCard = null,
  renderMobileSkeleton = null,
  mobileSkeletonCount = 4
}) {
  const [localQuery, setLocalQuery] = useState(initialQuery);
  const query = searchValue ?? localQuery;
  const [localPage, setLocalPage] = useState(0);
  const [localSort, setLocalSort] = useState({ key: '', direction: 'asc' });
  const page = externalPage ?? localPage;

  useEffect(() => {
    setLocalQuery(initialQuery);
    setLocalPage(0);
  }, [initialQuery]);

  const filtered = useMemo(() => rows.filter((row) => {
    const matchesText = serverSide || !query || searchKeys.some((key) => String(row[key] ?? '').toLowerCase().includes(query.toLowerCase()));
    const matchesFilters = filters.every((filter) => {
      if (!filter.value || (Array.isArray(filter.value) && !filter.value.length)) return true;
      const value = row[filter.key];
      return Array.isArray(filter.value) ? filter.value.includes(value) : String(value) === String(filter.value);
    });
    return matchesText && matchesFilters;
  }), [rows, query, searchKeys, filters, serverSide]);

  const sortKey = externalSortKey ?? localSort.key;
  const sortDirection = externalSortDirection ?? localSort.direction;
  const sorted = useMemo(() => {
    if (serverSide) return filtered;
    if (!sortKey || externalSortKey) return filtered;
    const column = columns.find((item) => item.key === sortKey);
    return [...filtered].sort((a, b) => {
      const first = column?.sortValue ? column.sortValue(a) : a[sortKey];
      const second = column?.sortValue ? column.sortValue(b) : b[sortKey];
      const result = typeof first === 'number' && typeof second === 'number'
        ? first - second
        : String(first ?? '').localeCompare(String(second ?? ''), undefined, { numeric: true });
      return sortDirection === 'asc' ? result : -result;
    });
  }, [filtered, sortKey, sortDirection, externalSortKey, columns, serverSide]);

  const resultCount = totalElements ?? sorted.length;
  const pageCount = Math.max(1, Math.ceil(resultCount / pageSize));
  const visibleRows = externalPage === undefined
    ? sorted.slice(page * pageSize, (page + 1) * pageSize)
    : sorted;

  function changeSort(key) {
    if (onSort) {
      const next = sortKey === key && sortDirection === 'asc' ? 'desc' : 'asc';
      onSort(key, next);
      return;
    }
    setLocalSort((current) => ({
      key,
      direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc'
    }));
    setLocalPage(0);
  }

  function changePage(nextPage) {
    if (nextPage < 0 || nextPage >= pageCount) return;
    if (onPageChange) onPageChange(nextPage);
    else setLocalPage(nextPage);
  }

  const hasDefaultToolbar = showSearch || filters.length > 0;
  const desktopSkeletonCount = skeletonRows ?? Math.min(Math.max(pageSize, 1), 6);
  const hasMobileCards = typeof renderMobileCard === 'function';
  const emptyStateContent = (
    <div className="table-empty-state">
      <span className="table-empty-icon" aria-hidden="true"><Inbox size={18} /></span>
      <p className="table-empty-title">{emptyMessage}</p>
      {emptyHint && <p className="table-empty-hint">{emptyHint}</p>}
      {emptyAction && (
        <button
          type="button"
          className="button button-secondary table-empty-action"
          onClick={emptyAction.onClick}
        >
          {emptyAction.label}
        </button>
      )}
    </div>
  );

  return (
    <div className="table-card">
      {toolbar || (hasDefaultToolbar && (
        <div className="table-toolbar">
          {showSearch && <label className="table-search">
            <Search size={17} />
            <input ref={searchInputRef} value={query} onChange={(event) => {
              if (onSearchChange) onSearchChange(event.target.value);
              else setLocalQuery(event.target.value);
              setLocalPage(0);
            }} placeholder={searchPlaceholder} />
            {searchShortcut && <kbd className="table-search-kbd">{searchShortcut}</kbd>}
          </label>}
          <div className="table-filters">
            {toolbarLeadExtras}
            {filters.map((filter) => (
              <label className="filter-select" key={filter.key}>
                <span className="sr-only">{filter.label}</span>
                <select value={filter.value || ''} onChange={(event) => { filter.onChange(event.target.value); setLocalPage(0); }}>
                  <option value="">{filter.label}: All</option>
                  {filter.options.map((option) => (
                    <option value={option.value} key={option.value}>{option.label}</option>
                  ))}
                </select>
                <ChevronDown size={14} />
              </label>
            ))}
            {toolbarExtras}
          </div>
        </div>
      ))}
      <div className={`table-scroll${hasMobileCards ? ' has-mobile-cards' : ''}`}>
        <table>
          <thead><tr>{columns.map((column) => (
            <th key={column.key} className={column.className || ''}>
              {column.sortable === false ? column.label : (
                <button className="sort-button" onClick={() => changeSort(column.key)} aria-label={`Sort by ${column.label}`}>
                  {column.label}
                  {sortKey === column.key
                    ? <span className={`sort-arrow${sortDirection === 'desc' ? ' is-desc' : ''}`} aria-hidden="true"><ArrowUp size={13} /></span>
                    : <ChevronsUpDown size={13} className="sort-muted" aria-hidden="true" />}
                </button>
              )}
            </th>
          ))}</tr></thead>
          <tbody aria-busy={loading}>
            {loading && (
              <>
                <tr className="sr-only"><td colSpan={columns.length}>Loading records…</td></tr>
                {Array.from({ length: desktopSkeletonCount }, (_, rowIndex) => (
                  <tr className="skeleton-row" key={`skeleton-${rowIndex}`} aria-hidden="true">
                    {columns.map((column, colIndex) => (
                      <td key={column.key} className={column.cellClassName || ''}>
                        {renderSkeletonCell(column, rowIndex, colIndex)}
                      </td>
                    ))}
                  </tr>
                ))}
              </>
            )}
            {!loading && error && <tr><td className="table-state error-text" colSpan={columns.length}>{error}</td></tr>}
            {!loading && !error && !visibleRows.length && <tr><td className="table-state" colSpan={columns.length}>{emptyStateContent}</td></tr>}
            {!loading && !error && visibleRows.map((row, index) => (
              <tr key={row.userId ?? row.auditLogId ?? row.id ?? index} className={getRowClassName ? getRowClassName(row) : undefined}>
                {columns.map((column) => (
                  <td key={column.key} className={column.cellClassName || ''}>
                    {column.render ? column.render(row) : row[column.key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hasMobileCards && (
        <div className="mobile-card-list" aria-busy={loading}>
          {loading && (
            <>
              <span className="sr-only">Loading records…</span>
              {Array.from({ length: mobileSkeletonCount }, (_, index) => (
                renderMobileSkeleton
                  ? renderMobileSkeleton(index)
                  : <div className="staff-card staff-card-skeleton" key={`mobile-skeleton-${index}`} aria-hidden="true" />
              ))}
            </>
          )}
          {!loading && error && <div className="mobile-card-state error-text">{error}</div>}
          {!loading && !error && !visibleRows.length && <div className="mobile-card-state">{emptyStateContent}</div>}
          {!loading && !error && visibleRows.map((row, index) => renderMobileCard(row, index))}
        </div>
      )}
      <div className="table-pagination">
        <span>Showing <strong>{resultCount ? page * pageSize + 1 : 0}–{Math.min((page + 1) * pageSize, resultCount)}</strong> of <strong>{resultCount}</strong></span>
        <div className="pagination-controls">
          <button className="icon-button" disabled={page === 0 || loading} onClick={() => changePage(page - 1)} aria-label="Previous page"><ChevronLeft size={17} /></button>
          <span>Page {page + 1} of {pageCount}</span>
          <button className="icon-button" disabled={page >= pageCount - 1 || loading} onClick={() => changePage(page + 1)} aria-label="Next page"><ChevronRight size={17} /></button>
        </div>
      </div>
    </div>
  );
}
