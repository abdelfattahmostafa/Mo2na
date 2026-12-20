import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Copy, KeyRound, Keyboard, LogOut, ShieldCheck } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import ChangePasswordModal from './ChangePasswordModal';
import KeyboardShortcutsDialog from './KeyboardShortcutsDialog';
import { useAuth } from '../context/AuthContext';

const roleLabels = {
  OWNER: 'Owner',
  MANAGER: 'Manager',
  CASHIER: 'Cashier',
  STOREKEEPER: 'Storekeeper'
};

export default function UserProfileMenu({
  open: controlledOpen,
  onOpenChange,
  hasCollapsibleSidebar = true,
  hasTableSearch = true
}) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [internalOpen, setInternalOpen] = useState(false);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [toast, setToast] = useState('');
  const menuRef = useRef(null);
  const copyTimerRef = useRef(null);
  const toastTimerRef = useRef(null);
  const loggingOutRef = useRef(false);

  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : internalOpen;

  function setOpen(nextValue) {
    const resolved = typeof nextValue === 'function' ? nextValue(open) : nextValue;
    if (!isControlled) setInternalOpen(resolved);
    onOpenChange?.(resolved);
  }

  useEffect(() => {
    setOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname]);

  useEffect(() => {
    if (!open) return undefined;
    const handleMouseDown = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => () => {
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
  }, []);

  if (!user) return null;

  const initials = (user.fullName || 'U')
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const roleKey = String(user.role || '').toLowerCase();
  const roleLabel = roleLabels[user.role] || user.role;

  async function handleCopyEmployeeId() {
    if (!user.employeeId) return;
    try {
      await navigator.clipboard?.writeText(user.employeeId);
      setCopiedId(true);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedId(false), 1500);
    } catch {
      // Ignore clipboard permission errors cleanly.
    }
  }

  async function handleLogout(event) {
    event?.stopPropagation();
    if (loggingOutRef.current) return;
    loggingOutRef.current = true;
    setOpen(false);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      loggingOutRef.current = false;
    }
  }

  function handlePasswordSuccess(message) {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 3500);
  }

  return (
    <>
      <div className="profile-menu" ref={menuRef}>
        <button
          className={`profile-pill profile-trigger${open ? ' is-open' : ''}`}
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls="profile-dropdown-menu"
          onClick={() => setOpen((current) => !current)}
        >
          <div className="avatar">{initials}</div>
          <div className="profile-copy">
            <strong>{user.fullName}</strong>
            <span>{user.employeeId}</span>
          </div>
          {roleLabel && <span className={`role-chip role-${roleKey}`}>{roleLabel}</span>}
          <ChevronDown size={15} className={`profile-chevron${open ? ' is-open' : ''}`} aria-hidden="true" />
        </button>

        {open && (
          <div className="profile-dropdown" id="profile-dropdown-menu" role="menu" aria-label="Account menu">
            <div className="profile-dropdown-header">
              <strong className="profile-dropdown-name">{user.fullName}</strong>
              {user.username && <span className="profile-dropdown-username">@{user.username}</span>}
              {user.employeeId && (
                <div className="profile-dropdown-id-row">
                  <span className="profile-dropdown-id">{user.employeeId}</span>
                  <button
                    className={`profile-copy-btn${copiedId ? ' is-copied' : ''}`}
                    type="button"
                    onClick={handleCopyEmployeeId}
                    aria-label={copiedId ? 'Employee ID copied' : 'Copy employee ID'}
                    title={copiedId ? 'Copied' : 'Copy employee ID'}
                  >
                    {copiedId
                      ? <><Check size={12} aria-hidden="true" /><span>Copied</span></>
                      : <Copy size={12} aria-hidden="true" />}
                  </button>
                </div>
              )}
            </div>
            <div className="profile-dropdown-group">
              <button
                className="profile-dropdown-item"
                type="button"
                role="menuitem"
                onClick={(event) => {
                  event.stopPropagation();
                  setOpen(false);
                  setPasswordModalOpen(true);
                }}
              >
                <KeyRound size={15} aria-hidden="true" />
                <span>Change password</span>
              </button>
              <button
                className="profile-dropdown-item"
                type="button"
                role="menuitem"
                onClick={(event) => {
                  event.stopPropagation();
                  setOpen(false);
                  setShortcutsOpen(true);
                }}
              >
                <Keyboard size={15} aria-hidden="true" />
                <span>Keyboard shortcuts</span>
              </button>
            </div>
            <div className="profile-dropdown-group profile-dropdown-footer">
              <button
                className="profile-dropdown-item profile-dropdown-logout"
                type="button"
                role="menuitem"
                onClick={handleLogout}
              >
                <LogOut size={15} aria-hidden="true" />
                <span>Logout</span>
              </button>
            </div>
          </div>
        )}
      </div>

      <ChangePasswordModal
        open={passwordModalOpen}
        onClose={() => setPasswordModalOpen(false)}
        onSuccess={handlePasswordSuccess}
      />

      <KeyboardShortcutsDialog
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        showSidebarShortcut={hasCollapsibleSidebar}
        showSearchShortcut={hasTableSearch}
      />

      {toast && (typeof document !== 'undefined'
        ? createPortal(
          <div className="toast-message" role="status">
            <ShieldCheck size={16} aria-hidden="true" />
            {toast}
          </div>,
          document.body
        )
        : (
          <div className="toast-message" role="status">
            <ShieldCheck size={16} aria-hidden="true" />
            {toast}
          </div>
        ))}
    </>
  );
}
