import { useEffect, useState } from 'react';
import { Bell, ChevronDown, ClipboardList, LogOut, Search, Users } from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import BrandMark from '../components/BrandMark';
import ThemeToggle from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { listNotifications, markAllNotificationsRead, markNotificationRead } from '../api';

const roleLabels = { OWNER: 'Owner', MANAGER: 'Manager', CASHIER: 'Cashier', STOREKEEPER: 'Storekeeper' };
const privilegedRoles = ['OWNER', 'MANAGER'];

export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState(new URLSearchParams(location.search).get('q') || '');
  const [notifications, setNotifications] = useState([]);
  const [notificationError, setNotificationError] = useState('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const canManage = privilegedRoles.includes(user?.role);
  const unreadCount = notifications.filter((notification) => !notification.read).length;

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
    navigate(`/accounts${query ? `?q=${encodeURIComponent(query)}` : ''}`);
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
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand"><BrandMark /></div>
        <div className="sidebar-section-label">MENU</div>
        <nav className="sidebar-nav" aria-label="Main navigation">
          {canManage && (
            <>
              <NavLink to="/accounts" aria-label="Accounts" title="Accounts" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <Users size={18} /><span>Accounts</span>
              </NavLink>
              <NavLink to="/audit-logs" aria-label="Audit Log" title="Audit Log" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <ClipboardList size={18} /><span>Audit Log</span>
              </NavLink>
            </>
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-section-label">GENERAL</div>
          <button className="nav-item logout-link" onClick={signOut}><LogOut size={18} /><span>Logout</span></button>
          <div className="sidebar-footnote"><span className="online-dot" />Workspace is up to date</div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <form className="global-search" onSubmit={submitSearch}>
            <Search size={17} />
            <input aria-label="Quick search" placeholder="Search accounts..." value={query} onChange={(event) => setQuery(event.target.value)} />
            <kbd>⌘ K</kbd>
          </form>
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
        <main className="page-content"><Outlet /></main>
      </div>
    </div>
  );
}
