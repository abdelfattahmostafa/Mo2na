import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Bell, ClipboardList, LogOut, Menu, Users } from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import BrandMark from '../components/BrandMark';
import ThemeToggle from '../components/ThemeToggle';
import UserProfileMenu from '../components/UserProfileMenu';
import WorkspaceBreadcrumb from '../components/WorkspaceBreadcrumb';
import { useAuth } from '../context/AuthContext';
import { listNotifications, markAllNotificationsRead, markNotificationRead } from '../api';

const WorkspaceShellContext = createContext(null);

export function useWorkspaceShell() {
  return useContext(WorkspaceShellContext);
}

const privilegedRoles = ['OWNER', 'MANAGER'];
const SIDEBAR_KEY = 'mouna.sidebar.v1';

const navSections = [
  {
    id: 'staff',
    label: 'STAFF',
    items: [
      { to: '/accounts', label: 'Accounts', icon: Users, roles: privilegedRoles }
    ]
  },
  {
    id: 'governance',
    label: 'GOVERNANCE',
    items: [
      { to: '/audit-logs', label: 'Audit Log', icon: ClipboardList, roles: privilegedRoles }
    ]
  }
];

function getBreadcrumbSection(pathname) {
  if (pathname.startsWith('/audit-logs')) return 'Governance';
  if (pathname.startsWith('/accounts')) return 'Staff';
  return 'Access';
}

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
  const [notifications, setNotifications] = useState([]);
  const [notificationError, setNotificationError] = useState('');
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSidebarPreference);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const canManage = privilegedRoles.includes(user?.role);
  const unreadCount = notifications.filter((notification) => !notification.read).length;
  const currentSection = getBreadcrumbSection(location.pathname);
  const hasTableSearch = canManage && (
    location.pathname.startsWith('/accounts') || location.pathname.startsWith('/audit-logs')
  );

  const visibleNavSections = useMemo(() => (
    navSections
      .map((section) => ({
        ...section,
        items: section.items.filter((item) => item.roles.includes(user?.role))
      }))
      .filter((section) => section.items.length > 0)
  ), [user?.role]);

  const toggleDesktopSidebar = useCallback(() => {
    setSidebarCollapsed((current) => {
      const next = !current;
      try {
        localStorage.setItem(SIDEBAR_KEY, String(next));
      } catch {
        // Ignore storage write errors when storage is restricted.
      }
      return next;
    });
  }, []);

  useEffect(() => {
    setMobileNavOpen(false);
    setProfileOpen(false);
    setNotificationsOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setMobileNavOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileNavOpen]);

  useEffect(() => {
    function handleShortcut(event) {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        if (window.matchMedia?.('(max-width: 1023px)').matches) {
          setMobileNavOpen((open) => !open);
        } else {
          toggleDesktopSidebar();
        }
      }
    }
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [toggleDesktopSidebar]);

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

  async function signOut() {
    setProfileOpen(false);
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

  const shellContext = useMemo(
    () => ({ sidebarCollapsed, toggleDesktopSidebar }),
    [sidebarCollapsed, toggleDesktopSidebar]
  );

  return (
    <WorkspaceShellContext.Provider value={shellContext}>
      <div className={`app-shell${sidebarCollapsed ? ' is-sidebar-collapsed' : ''}${mobileNavOpen ? ' is-mobile-nav-open' : ''}`}>
        <header className="topbar">
          <div className="topbar-left">
            <button
              className="icon-button mobile-menu-toggle"
              type="button"
              aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileNavOpen}
              aria-controls="workspace-sidebar"
              onClick={() => setMobileNavOpen((open) => !open)}
            >
              <Menu size={20} aria-hidden="true" />
            </button>
            <NavLink to={canManage ? '/accounts' : '/'} className="topbar-brand-link" aria-label="Mou'na home">
              <BrandMark />
            </NavLink>
            <div className="topbar-desktop-breadcrumb">
              <span className="topbar-brand-divider" aria-hidden="true" />
              <WorkspaceBreadcrumb current={currentSection} />
            </div>
          </div>
          <div className="topbar-actions">
            <ThemeToggle />
            <div className="notification-menu">
              <button
                className="icon-button notification-button"
                type="button"
                aria-label={`Notifications, ${unreadCount} unread`}
                aria-expanded={notificationsOpen}
                aria-controls="notification-panel"
                onClick={() => {
                  setProfileOpen(false);
                  setNotificationsOpen((open) => !open);
                }}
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
            <span className="topbar-divider" aria-hidden="true" />
            <UserProfileMenu
              open={profileOpen}
              onOpenChange={(nextOpen) => {
                if (nextOpen) setNotificationsOpen(false);
                setProfileOpen(nextOpen);
              }}
              hasCollapsibleSidebar
              hasTableSearch={hasTableSearch}
            />
          </div>
        </header>
        <div className="sidebar-backdrop" aria-hidden={!mobileNavOpen} onClick={() => setMobileNavOpen(false)} />
        <aside className="sidebar" id="workspace-sidebar">
          <nav className="sidebar-nav" aria-label="Main navigation">
            {visibleNavSections.map((section) => (
              <div className="sidebar-group" key={section.id}>
                <div className="sidebar-section-label">{section.label}</div>
                <div className="sidebar-group-items">
                  {section.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        aria-label={item.label}
                        data-tooltip={item.label}
                        className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                      >
                        <Icon size={18} aria-hidden="true" />
                        <span>{item.label}</span>
                      </NavLink>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <button
              className="nav-item logout-link"
              type="button"
              aria-label="Logout"
              data-tooltip="Logout"
              onClick={signOut}
            >
              <LogOut size={18} aria-hidden="true" />
              <span>Logout</span>
            </button>
          </div>
        </aside>
        <div className="workspace">
          <main className="page-content"><Outlet /></main>
        </div>
      </div>
    </WorkspaceShellContext.Provider>
  );
}
