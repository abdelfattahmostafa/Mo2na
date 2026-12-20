import { useState } from 'react';
import { Eye, EyeOff, KeyRound, LockKeyhole, LogOut, ShieldCheck } from 'lucide-react';
import { Navigate, useNavigate } from 'react-router-dom';
import BrandMark from '../components/BrandMark';
import FormFeedback from '../components/FormFeedback';
import ThemeToggle from '../components/ThemeToggle';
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

export default function ForcePasswordChangePage() {
  const { user, changePassword, logout } = useAuth();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const score = passwordScore(password);
  const confirmMismatch = Boolean(confirmation && password !== confirmation);

  if (!user) return <Navigate to="/login" replace />;
  if (!user.mustChangePassword || user.role === 'OWNER') return <Navigate to="/accounts" replace />;

  async function submit(event) {
    event.preventDefault();
    if (!currentPassword.trim() || !password.trim() || !confirmation.trim()) {
      return setError('Complete all fields before continuing.');
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      return setError(`New password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
    }
    if (password.length > MAX_PASSWORD_BYTES || utf8ByteLength(password) > MAX_PASSWORD_BYTES) {
      return setError(`New password must not exceed ${MAX_PASSWORD_BYTES} characters.`);
    }
    if (password !== confirmation) return setError('The new passwords do not match.');
    if (password === currentPassword) return setError('Your new password must be different from your current password.');
    setBusy(true);
    setError('');
    try {
      await changePassword(currentPassword, password, confirmation);
      navigate('/accounts', { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="password-screen">
      <header className="password-top">
        <BrandMark />
        <div className="password-top-actions">
          <ThemeToggle />
          <button
            className="password-signout-btn"
            type="button"
            onClick={async () => { await logout(); navigate('/login', { replace: true }); }}
          >
            <LogOut size={15} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </header>
      <div className="password-main">
        <section className="password-card">
          <div className="password-icon" aria-hidden="true"><LockKeyhole size={19} /></div>
          <span className="eyebrow">SECURE YOUR ACCOUNT</span>
          <h1>Create a new password</h1>
          <p className="password-lede">Set a permanent password to finish securing your Mou’na account.</p>
          <form onSubmit={submit} noValidate>
            <label className="field-label" htmlFor="currentPassword">Current password</label>
            <div className="input-wrap">
              <KeyRound size={16} aria-hidden="true" />
              <input
                id="currentPassword"
                type={showCurrent ? 'text' : 'password'}
                autoComplete="current-password"
                value={currentPassword}
                disabled={busy}
                onChange={(event) => {
                  setCurrentPassword(event.target.value);
                  if (error) setError('');
                }}
                placeholder="Enter your temporary password"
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

            <label className="field-label" htmlFor="newPassword">New password</label>
            <div className="input-wrap">
              <KeyRound size={16} aria-hidden="true" />
              <input
                id="newPassword"
                type={showNew ? 'text' : 'password'}
                autoComplete="new-password"
                value={password}
                disabled={busy}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (error) setError('');
                }}
                placeholder="At least 8 characters"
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
                {!password
                  ? 'Use 8+ characters'
                  : password.length < MIN_PASSWORD_LENGTH
                    ? 'At least 8 characters required'
                    : score >= 3
                      ? 'Good strength'
                      : 'Meets minimum — add variety to strengthen'}
              </small>
            </div>

            <label className="field-label" htmlFor="confirmPassword">Confirm new password</label>
            <div className={`input-wrap${confirmMismatch ? ' is-invalid' : ''}`}>
              <ShieldCheck size={16} aria-hidden="true" />
              <input
                id="confirmPassword"
                type={showConfirm ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmation}
                disabled={busy}
                onChange={(event) => {
                  setConfirmation(event.target.value);
                  if (error) setError('');
                }}
                placeholder="Re-enter your new password"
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
            <button className="button button-primary modal-emerald-submit full-width" type="submit" disabled={busy}>
              {busy ? <><span className="spinner" /> Updating…</> : 'Update password'}
            </button>
          </form>
          <p className="secure-note"><LockKeyhole size={13} aria-hidden="true" /> Your password is stored securely and never included in audit logs.</p>
        </section>
      </div>
    </main>
  );
}
