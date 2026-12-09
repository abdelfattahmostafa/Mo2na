import { useEffect, useRef, useState } from 'react';
import { Bell, ChevronDown, ClipboardList, LogOut, Search, Users } from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import BrandMark from '../components/BrandMark';
import ThemeToggle from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { listNotifications, markAllNotificationsRead, markNotificationRead } from '../api';

const roleLabels = { OWNER: 'Owner', MANAGER: 'Manager', CASHIER: 'Cashier', STOREKEEPER: 'Storekeeper' };
const privilegedRoles = ['OWNER', 'MANAGER'];
const SIDEBAR_KEY = 'mouna.sidebar.v1';

function readSidebarPreference() {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === 'true';
  } catch {
    return false;
  }
}

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState(new URLSearchParams(location.search).get('q') || '');
  const searchInputRef = useRef(null);
  const [notifications, setNotifications] = useState([]);
  const [notificationError, setNotificationError] = useState('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSidebarPreference);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const canManage = privilegedRoles.includes(user?.role);
  const isAuditLogs = location.pathname.startsWith('/audit-logs');
  const searchTargetPath = isAuditLogs ? '/audit-logs' : '/accounts';
  const unreadCount = notifications.filter((notification) => !notification.read).length;

  useEffect(() => {
    setQuery(new URLSearchParams(location.search).get('q') || '');
  }, [location.search]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileNavOpen]);

  function handleSidebarToggle() {
    if (window.matchMedia?.('(max-width: 800px)').matches) {
      setMobileNavOpen((open) => !open);
      return;
    }
    setSidebarCollapsed((current) => {
      const next = !current;
      try {
        localStorage.setItem(SIDEBAR_KEY, String(next));
      } catch {
        // Ignore storage write errors when storage is restricted.
      }
      return next;
    });
  }

  useEffect(() => {
    if (!canManage || (location.pathname !== '/accounts' && location.pathname !== '/audit-logs')) {
      return undefined;
    }
    const currentParam = new URLSearchParams(location.search).get('q') || '';
    const trimmed = query.trim();
    if (trimmed === currentParam) return undefined;
    const timer = window.setTimeout(() => {
      navigate(`${searchTargetPath}${trimmed ? `?q=${encodeURIComponent(trimmed)}` : ''}`, { replace: true });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [canManage, location.pathname, location.search, navigate, query, searchTargetPath]);

  useEffect(() => {
    if (!canManage) return undefined;
    function handleShortcut(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }
    }
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [canManage]);

  useEffect(() => {
    let active = true;
    listNotifications()
      .then((items) => {
        if (active) setNotifications(items);
      })
      .catch((error) => {
        if (active) setNotificationError(error.message);
      });
    return () => { active = false; };
  }, []);

  function submitSearch(event) {
    event.preventDefault();
    const trimmed = query.trim();
    navigate(`${searchTargetPath}${trimmed ? `?q=${encodeURIComponent(trimmed)}` : ''}`);
  }

  async function signOut() {
    await logout();
    navigate('/login', { replace: true });
  }

  async function markRead(notificationId) {
    try {
      const updated = await markNotificationRead(notificationId);
      setNotifications((current) => current.map((item) => (
        item.notificationId === updated.notificationId ? updated : item
      )));
      setNotificationError('');
    } catch (error) {
      setNotificationError(error.message);
    }
  }

  async function markAllRead() {
    try {
      setNotifications(await markAllNotificationsRead());
      setNotificationError('');
    } catch (error) {
      setNotificationError(error.message);
    }
  }

  return (
    <div className={`app-shell${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}${mobileNavOpen ? ' is-mobile-nav-open' : ''}`}>
      <header className="topbar">
        <div className="topbar-left">
          <button
            className="icon-button sidebar-toggle"
            type="button"
            aria-label={sidebarCollapsed ? 'Expand navigation menu' : 'Collapse navigation menu'}
            aria-expanded={!sidebarCollapsed}
            aria-controls="workspace-sidebar"
            title={sidebarCollapsed ? 'Expand menu' : 'Collapse menu'}
            onClick={handleSidebarToggle}
          >
            <span className="hamburger-lines" aria-hidden="true"><i /><i /><i /></span>
          </button>
          <NavLink to={canManage ? '/accounts' : '/'} className="topbar-brand-link" aria-label="Mou'na home">
            <BrandMark />
          </NavLink>
        </div>
        {canManage && (
          <form className="global-search" onSubmit={submitSearch}>
            <Search size={17} />
            <input
              ref={searchInputRef}
              aria-label="Quick search"
              placeholder={isAuditLogs ? 'Search audit logs...' : 'Search accounts...'}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <kbd>Ctrl K</kbd>
          </form>
        )}
        <div className="topbar-actions">
          <ThemeToggle />
          <div className="notification-menu">
            <button
              className="icon-button notification-button"
              type="button"
              aria-label={`Notifications, ${unreadCount} unread`}
              aria-expanded={notificationsOpen}
              aria-controls="notification-panel"
              onClick={() => setNotificationsOpen((open) => !open)}
            >
              <Bell size={18} />
              {unreadCount > 0 && <span className="notification-count">{unreadCount}</span>}
            </button>
            {notificationsOpen && (
              <section className="notification-panel" id="notification-panel" aria-label="Notifications">
                <header className="notification-heading">
                  <div><strong>Notifications</strong><span>{unreadCount} unread</span></div>
                  <button className="text-button" type="button" onClick={markAllRead} disabled={unreadCount === 0}>Mark all read</button>
                </header>
                {notificationError && <p className="notification-error" role="alert">{notificationError}</p>}
                {!notificationError && notifications.length === 0 && <p className="notification-empty">You’re all caught up.</p>}
                <div className="notification-list">
                  {notifications.map((notification) => (
                    <button
                      className={`notification-item ${notification.read ? 'read' : 'unread'}`}
                      key={notification.notificationId}
                      type="button"
                      disabled={notification.read}
                      aria-label={`${notification.read ? 'Read' : 'Mark as read'}: ${notification.title}`}
                      onClick={() => markRead(notification.notificationId)}
                    >
                      <span className="notification-indicator" />
                      <span><strong>{notification.title}</strong><small>{notification.message}</small></span>
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
          <div className="profile-pill">
            <div className="avatar">{(user?.fullName || 'U').split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()}</div>
            <div className="profile-copy"><strong>{user?.fullName}</strong><span>{user?.employeeId}</span></div>
            <span className={`role-chip role-${user?.role?.toLowerCase()}`}>{roleLabels[user?.role]}</span>
            <ChevronDown size={15} className="profile-chevron" />
          </div>
        </div>
      </header>
      <div className="sidebar-backdrop" aria-hidden={!mobileNavOpen} onClick={() => setMobileNavOpen(false)} />
      <aside className="sidebar" id="workspace-sidebar">
        <div className="sidebar-section-label">MENU</div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {canManage && (
            <>
              <NavLink to="/accounts" aria-label="Accounts" title="Accounts" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <Users size={19} /><span>Accounts</span>
              </NavLink>
              <NavLink to="/audit-logs" aria-label="Audit Log" title="Audit Log" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <ClipboardList size={19} /><span>Audit Log</span>
              </NavLink>
            </>
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-section-label">GENERAL</div>
          <button className="nav-item logout-link" type="button" aria-label="Logout" title="Logout" onClick={signOut}>
            <LogOut size={19} /><span>Logout</span>
          </button>
        </div>
      </aside>
      <div className="workspace">
        <main className="page-content"><Outlet /></main>
      </div>
    </div>
  );
}
