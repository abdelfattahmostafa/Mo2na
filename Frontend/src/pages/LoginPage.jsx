import { useRef, useState } from 'react';
import { Eye, EyeOff, KeyRound, UserRound, UsersRound, ChevronDown, ArrowRight } from 'lucide-react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import BrandMark from '../components/BrandMark';
import FormFeedback from '../components/FormFeedback';
import ThemeToggle from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { demoAccounts, useMockApi } from '../api';

const roleNames = { OWNER: 'Owner', MANAGER: 'Manager', CASHIER: 'Cashier', STOREKEEPER: 'Storekeeper' };

function HospitalityIllustration() {
  return (
    <svg className="hospitality-art" viewBox="0 0 540 310" role="img" aria-label="Illustration of a welcoming restaurant">
      <path d="M25 295h490" className="art-ground" />
      <path d="M74 295V158l75-53 76 53v137" className="art-building" />
      <path d="M225 295V110l91-63 91 63v185" className="art-building" />
      <path d="M315 49V24h50v60" className="art-roof" />
      <path d="M408 295V169l58-33 48 28v131" className="art-building" />
      <path d="M53 158h193M204 158v-19M76 190h148M226 110h181M227 146h179M228 183h179M229 220h178M229 257h178" className="art-line" />
      <path d="M100 178v24m29-24v24m29-24v24m-58 20v24m29-24v24m29-24v24m77-150v24m31-44v22m29-42v23m30-23v24m29-3v25m-148 20v25m31-25v25m30-25v25m30-25v25m30-25v25m-121 13v25m30-25v25m30-25v25m30-25v25m30-25v25m-121 14v25m30-25v25m30-25v25m30-25v25m30-25v25m56-74v25m27-25v25m27-8v22m-80 22v25m27-25v25m27-8v25m-80 12v23" className="art-window" />
      <path d="M335 295v-43c0-25 16-43 38-43s38 18 38 43v43M352 295v-32h42v32" className="art-door" />
      <path d="M26 295c16-34 31-50 47-50 20 0 33 21 41 50M438 295c13-34 27-48 41-48 16 0 26 15 36 48" className="art-plant" />
      <circle cx="72" cy="237" r="13" className="art-leaf" /><circle cx="490" cy="239" r="13" className="art-leaf" />
      <path d="M47 296v-45m-10 15 10-10m16 13-16-13m425 40v-44m-12 15 12-10m14 14-14-14" className="art-plant-line" />
    </svg>
  );
}

export default function LoginPage() {
  const { login, isAuthenticated, user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [form, setForm] = useState({ username: '', password: '', employeeId: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(location.state?.sessionMessage || '');
  const [busy, setBusy] = useState(false);
  const [showDemos, setShowDemos] = useState(false);
  const [logoPulseKey, setLogoPulseKey] = useState(0);
  const lastPulseAtRef = useRef(0);

  function triggerLogoPulse() {
    const now = Date.now();
    if (now - lastPulseAtRef.current < 250) return;
    lastPulseAtRef.current = now;
    setLogoPulseKey((key) => key + 1);
  }

  if (isAuthenticated) {
    return <Navigate to={user.mustChangePassword && user.role !== 'OWNER' ? '/change-password' : '/accounts'} replace />;
  }

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
    setError('');
  }

  async function submit(event) {
    event.preventDefault();
    if (!form.username.trim() || !form.employeeId.trim() || !form.password) {
      setError('Enter your username, employee ID, and password to continue.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const authenticatedUser = await login(form);
      navigate(authenticatedUser.mustChangePassword && authenticatedUser.role !== 'OWNER' ? '/change-password' : '/accounts', { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  function selectDemoAccount(account) {
    setForm({ username: account.username, employeeId: account.employeeId, password: account.password });
    setError('');
  }

  return (
    <main className="login-screen">
      <div className="login-card">
        <section className="login-form-panel">
          <div className="login-brand-row"><BrandMark animateOutline pulseKey={logoPulseKey} /><ThemeToggle /></div>
          <div className="login-form-wrap">
            <div className="login-intro">
              <span className="eyebrow">STAFF WORKSPACE</span>
              <h1>Welcome back</h1>
              <p>Sign in to manage your restaurant operations.</p>
            </div>
            <form onSubmit={submit} noValidate>
              <label className="field-label" htmlFor="username">Username</label>
              <div className="input-wrap">
                <UserRound size={17} />
                <input id="username" name="username" autoComplete="username" placeholder="Enter your username" value={form.username} onFocus={triggerLogoPulse} onClick={triggerLogoPulse} onChange={(event) => update('username', event.target.value)} />
              </div>
              <label className="field-label" htmlFor="employeeId">Employee ID</label>
              <div className="input-wrap">
                <UsersRound size={17} />
                <input id="employeeId" name="employeeId" autoComplete="username" placeholder="e.g. MGR-00002" value={form.employeeId} onFocus={triggerLogoPulse} onClick={triggerLogoPulse} onChange={(event) => update('employeeId', event.target.value)} />
              </div>
              <label className="field-label" htmlFor="password">Password</label>
              <div className="input-wrap">
                <KeyRound size={17} />
                <input id="password" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" value={form.password} onFocus={triggerLogoPulse} onClick={triggerLogoPulse} onChange={(event) => update('password', event.target.value)} />
                <button className="input-action" type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
              </div>
              <FormFeedback className="login-error">{error}</FormFeedback>
              <button className="button button-primary login-submit" type="submit" disabled={busy}>
                {busy ? <><span className="spinner" /> Signing in…</> : <>Sign In <ArrowRight size={17} /></>}
              </button>
            </form>
            {useMockApi && <div className="demo-drawer">
              <button className="demo-toggle" onClick={() => setShowDemos((value) => !value)} aria-expanded={showDemos}>
                <span>Demo credentials</span><ChevronDown size={16} className={showDemos ? 'rotate-icon' : ''} />
              </button>
              {showDemos && <div className="demo-list">
                <p>Choose an account to fill the sign-in form. Demo passwords are for local testing only.</p>
                {demoAccounts.map((account) => (
                  <button className="demo-account" key={account.username} onClick={() => selectDemoAccount(account)}>
                    <span><strong>{roleNames[account.role]}</strong><small>{account.employeeId} · {account.username}</small></span>
                    <span className={`demo-state ${account.mustChangePassword ? 'pending' : ''}`}>{account.mustChangePassword ? 'First login' : 'Active'}</span>
                  </button>
                ))}
                <p className="demo-password-hint">Password is pre-filled when you select an account.</p>
              </div>}
            </div>}
          </div>
          <p className="login-legal">Authorized team members only · Mou'na Operations</p>
        </section>
        <aside className="login-visual">
          <div className="visual-copy">
            <span className="quote-mark">“</span>
            <h2>Every ingredient has a story. Let’s make sure none of it goes to waste.</h2>
            <p>A calmer way to care for your kitchen, your team, and what you serve.</p>
          </div>
          <HospitalityIllustration />
        </aside>
      </div>
    </main>
  );
}
