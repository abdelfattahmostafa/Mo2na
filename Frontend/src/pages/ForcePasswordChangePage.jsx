import { useState } from 'react';
import { Eye, EyeOff, KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react';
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
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const score = passwordScore(password);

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
    if (password === currentPassword) return setError('Your new password must be different from your temporary password.');
    setBusy(true);
    setError('');
    try {
      await changePassword(currentPassword, password);
      navigate('/accounts', { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="password-screen">
      <div className="password-top">
        <BrandMark inverse />
        <div className="password-top-actions">
          <ThemeToggle />
          <button className="text-button light-text" onClick={async () => { await logout(); navigate('/login'); }}>Sign out</button>
        </div>
      </div>
      <section className="password-card">
        <div className="password-icon"><LockKeyhole size={23} /></div>
        <span className="eyebrow">SECURE YOUR ACCOUNT</span>
        <h1>Create a new password</h1>
        <p className="password-lede">This is your first sign in, {user.fullName.split(' ')[0]}. Choose a new password to continue to Mou'na.</p>
        <form onSubmit={submit} noValidate>
          <label className="field-label" htmlFor="currentPassword">Temporary password</label>
          <div className="input-wrap"><KeyRound size={17} /><input id="currentPassword" type={visible ? 'text' : 'password'} autoComplete="current-password" value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} placeholder="Enter your temporary password" /></div>
          <label className="field-label" htmlFor="newPassword">New password</label>
          <div className="input-wrap"><KeyRound size={17} /><input id="newPassword" type={visible ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" /><button className="input-action" type="button" onClick={() => setVisible((value) => !value)} aria-label={visible ? 'Hide passwords' : 'Show passwords'}>{visible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div>
          <div className="strength-meter" aria-label={`Password strength ${score} out of 4`}>
            {[1, 2, 3, 4].map((part) => <span className={score >= part ? 'filled' : ''} key={part} />)}
            <small>{!password ? 'Use 8+ characters' : password.length < MIN_PASSWORD_LENGTH ? 'At least 8 characters required' : score >= 3 ? 'Good strength' : 'Meets minimum — add variety to strengthen'}</small>
          </div>
          <label className="field-label" htmlFor="confirmPassword">Confirm new password</label>
          <div className="input-wrap"><ShieldCheck size={17} /><input id="confirmPassword" type={visible ? 'text' : 'password'} autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} placeholder="Re-enter your new password" /></div>
          <FormFeedback>{error}</FormFeedback>
          <button className="button button-primary full-width" type="submit" disabled={busy}>{busy ? <><span className="spinner" /> Saving…</> : 'Save new password'}</button>
        </form>
        <p className="secure-note"><LockKeyhole size={14} /> Your password is stored securely and never included in audit records.</p>
      </section>
    </main>
  );
}
