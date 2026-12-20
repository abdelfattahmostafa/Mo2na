import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, EyeOff, KeyRound, LockKeyhole, ShieldCheck, X } from 'lucide-react';
import FormFeedback from './FormFeedback';
import { useAuth } from '../context/AuthContext';

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_BYTES = 72;

function utf8ByteLength(value) {
  return typeof TextEncoder === 'function' ? new TextEncoder().encode(value).length : value.length;
}

function passwordScore(password) {
  return [
    password.length >= MIN_PASSWORD_LENGTH,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password)
  ].filter(Boolean).length;
}

export default function ChangePasswordModal({ open, onClose, onSuccess }) {
  const { changePassword } = useAuth();
  const idPrefix = useId();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const score = passwordScore(newPassword);
  const confirmMismatch = Boolean(confirmPassword && newPassword !== confirmPassword);

  useEffect(() => {
    if (!open) {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrent(false);
      setShowNew(false);
      setShowConfirm(false);
      setError('');
      setBusy(false);
      return undefined;
    }
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !busy) {
        event.preventDefault();
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  function resetAndClose() {
    if (busy) return;
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowCurrent(false);
    setShowNew(false);
    setShowConfirm(false);
    setError('');
    onClose();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (busy) return;
    if (!currentPassword.trim() || !newPassword.trim() || !confirmPassword.trim()) {
      return setError('Complete all fields before continuing.');
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return setError(`New password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
    }
    if (newPassword.length > MAX_PASSWORD_BYTES || utf8ByteLength(newPassword) > MAX_PASSWORD_BYTES) {
      return setError(`New password must not exceed ${MAX_PASSWORD_BYTES} characters.`);
    }
    if (newPassword !== confirmPassword) {
      return setError('The new passwords do not match.');
    }
    if (newPassword === currentPassword) {
      return setError('New password must be different from your current password.');
    }

    setBusy(true);
    setError('');
    try {
      await changePassword(currentPassword, newPassword, confirmPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setShowCurrent(false);
      setShowNew(false);
      setShowConfirm(false);
      setBusy(false);
      onClose();
      onSuccess?.('Password updated successfully.');
    } catch (requestError) {
      setError(requestError?.message || 'Unable to update your password. Please try again.');
      setBusy(false);
    }
  }

  const currentId = `${idPrefix}-current`;
  const newId = `${idPrefix}-new`;
  const confirmId = `${idPrefix}-confirm`;
  const titleId = `${idPrefix}-title`;

  const modal = (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) resetAndClose();
      }}
    >
      <section className="dialog-card password-modal" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="password-modal-header">
          <div className="password-modal-heading">
            <span className="shortcuts-dialog-icon" aria-hidden="true"><LockKeyhole size={17} /></span>
            <div>
              <h2 id={titleId}>Change password</h2>
              <p>Update your account password. You&apos;ll use the new password on your next sign-in.</p>
            </div>
          </div>
          <button
            className="icon-button shortcuts-dialog-close"
            type="button"
            onClick={resetAndClose}
            disabled={busy}
            aria-label="Close change password dialog"
          >
            <X size={17} aria-hidden="true" />
          </button>
        </header>

        <form className="password-modal-form" onSubmit={handleSubmit} noValidate>
          <label className="field-label" htmlFor={currentId}>Current password</label>
          <div className="input-wrap">
            <KeyRound size={16} aria-hidden="true" />
            <input
              id={currentId}
              type={showCurrent ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your current password"
              value={currentPassword}
              disabled={busy}
              onChange={(event) => {
                setCurrentPassword(event.target.value);
                if (error) setError('');
              }}
            />
            <button
              className="input-action"
              type="button"
              disabled={busy}
              onClick={() => setShowCurrent((value) => !value)}
              aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
            >
              {showCurrent ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            </button>
          </div>

          <label className="field-label" htmlFor={newId}>New password</label>
          <div className="input-wrap">
            <KeyRound size={16} aria-hidden="true" />
            <input
              id={newId}
              type={showNew ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={newPassword}
              disabled={busy}
              onChange={(event) => {
                setNewPassword(event.target.value);
                if (error) setError('');
              }}
            />
            <button
              className="input-action"
              type="button"
              disabled={busy}
              onClick={() => setShowNew((value) => !value)}
              aria-label={showNew ? 'Hide new password' : 'Show new password'}
            >
              {showNew ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            </button>
          </div>
          <div className="strength-meter" data-score={score} aria-label={`Password strength ${score} out of 4`}>
            {[1, 2, 3, 4].map((part) => <span className={score >= part ? 'filled' : ''} key={part} />)}
            <small>
              {!newPassword
                ? 'Use 8+ characters'
                : newPassword.length < MIN_PASSWORD_LENGTH
                  ? 'At least 8 characters required'
                  : score >= 3
                    ? 'Good strength'
                    : 'Meets minimum — add variety to strengthen'}
            </small>
          </div>

          <label className="field-label" htmlFor={confirmId}>Confirm new password</label>
          <div className={`input-wrap${confirmMismatch ? ' is-invalid' : ''}`}>
            <ShieldCheck size={16} aria-hidden="true" />
            <input
              id={confirmId}
              type={showConfirm ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Re-enter your new password"
              value={confirmPassword}
              disabled={busy}
              onChange={(event) => {
                setConfirmPassword(event.target.value);
                if (error) setError('');
              }}
            />
            <button
              className="input-action"
              type="button"
              disabled={busy}
              onClick={() => setShowConfirm((value) => !value)}
              aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
            >
              {showConfirm ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
            </button>
          </div>
          {confirmMismatch && (
            <p className="field-inline-error" role="status">New passwords do not match.</p>
          )}

          <FormFeedback className="password-modal-feedback">{error}</FormFeedback>

          <div className="dialog-actions password-modal-actions">
            <button className="button button-secondary" type="button" onClick={resetAndClose} disabled={busy}>
              Cancel
            </button>
            <button className="button button-primary modal-emerald-submit" type="submit" disabled={busy}>
              {busy ? <><span className="spinner" /> Updating…</> : 'Update password'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
