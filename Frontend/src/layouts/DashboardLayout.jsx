import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ClipboardList, LogOut, Menu, Users } from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import BrandMark from '../components/BrandMark';
import ThemeToggle from '../components/ThemeToggle';
import UserProfileMenu from '../components/UserProfileMenu';
import WorkspaceBreadcrumb from '../components/WorkspaceBreadcrumb';
import { useAuth } from '../context/AuthContext';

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
  const [profileOpen, setProfileOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSidebarPreference);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const canManage = privilegedRoles.includes(user?.role);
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

  async function signOut() {
    setProfileOpen(false);
    await logout();
    navigate('/login', { replace: true });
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
            <span className="topbar-divider" aria-hidden="true" />
            <UserProfileMenu
              open={profileOpen}
              onOpenChange={setProfileOpen}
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
