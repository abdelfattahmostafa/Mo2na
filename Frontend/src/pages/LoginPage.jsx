import { useEffect, useId, useState } from 'react';
import { ArrowBigUp, ArrowRight, ChevronDown, Clock3, Eye, EyeOff, IdCard, KeyRound, UserRound } from 'lucide-react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import BrandMark from '../components/BrandMark';
import FormFeedback from '../components/FormFeedback';
import ThemeToggle from '../components/ThemeToggle';
import { useAuth } from '../context/AuthContext';
import { demoAccounts, useMockApi } from '../api';

const roleNames = { OWNER: 'Owner', MANAGER: 'Manager', CASHIER: 'Cashier', STOREKEEPER: 'Storekeeper' };
const DEFAULT_LOCKOUT_SECONDS = 300;
const LOCKOUT_STORAGE_KEY = 'mouna.login.lockout.v1';

function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const minutes = String(Math.floor(safe / 60)).padStart(2, '0');
  const seconds = String(safe % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function readStoredLockout() {
  try {
    const raw = sessionStorage.getItem(LOCKOUT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const remaining = Math.ceil((Number(parsed?.unlockAt) - Date.now()) / 1000);
    if (!parsed?.username || !parsed?.employeeId || !Number.isFinite(remaining) || remaining <= 0) {
      sessionStorage.removeItem(LOCKOUT_STORAGE_KEY);
      return null;
    }
    return {
      username: String(parsed.username),
      employeeId: String(parsed.employeeId),
      unlockAt: Number(parsed.unlockAt),
      remaining
    };
  } catch {
    sessionStorage.removeItem(LOCKOUT_STORAGE_KEY);
    return null;
  }
}

function saveStoredLockout(username, employeeId, remainingSeconds) {
  try {
    sessionStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify({
      username,
      employeeId,
      unlockAt: Date.now() + remainingSeconds * 1000
    }));
  } catch {
    // Ignore storage write errors when sessionStorage is restricted.
  }
}

function HospitalityIllustration() {
  const uid = useId().replace(/:/g, '');
  const lampGlowId = `mouna-lamp-glow-${uid}`;

  return (
    <svg className="hospitality-art" viewBox="0 0 540 310" role="img" aria-label="Illustration of a chef kitchen pass and pantry">
      <defs>
        <linearGradient id={lampGlowId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#c28b39" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#c28b39" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Warm pendant light cones (active in dark mode only) */}
      <polygon className="art-lamp-cone" points="168,49 98,228 238,228" fill={`url(#${lampGlowId})`} />
      <polygon className="art-lamp-cone" points="372,49 302,228 442,228" fill={`url(#${lampGlowId})`} />

      {/* Pantry shelf & brackets */}
      <path d="M98 134v16M442 134v16" className="art-line" />
      <rect x="70" y="128" width="400" height="6" rx="3" className="art-shelf" />

      {/* Left pantry jars & stacked bowls */}
      <rect x="92" y="88" width="26" height="40" rx="5" className="art-surface" />
      <rect x="95" y="83" width="20" height="5" rx="2" className="art-brass" />
      <rect x="96" y="106" width="18" height="18" rx="3" className="art-leaf" />

      <rect x="126" y="80" width="30" height="48" rx="5" className="art-surface" />
      <rect x="130" y="75" width="22" height="5" rx="2" className="art-brass" />
      <circle cx="141" cy="105" r="6" className="art-leaf" />

      <path d="M166 116q14 12 28 0Z" className="art-surface" />
      <path d="M168 122q12 12 24 0Z" className="art-shelf" />

      {/* Right pantry olive-oil bottle & grain canisters */}
      <path d="M352 128v-24c0-7 6-9 7-16v-9h8v9c1 7 7 9 7 16v24Z" className="art-surface" />
      <rect x="358" y="75" width="10" height="4" rx="1.5" className="art-brass" />
      <circle cx="363" cy="109" r="5" className="art-brass-dot" />

      <rect x="384" y="86" width="28" height="42" rx="5" className="art-surface" />
      <rect x="388" y="81" width="20" height="5" rx="2" className="art-brass" />
      <path d="M390 104h16M390 112h12" className="art-line" />

      <rect x="420" y="94" width="24" height="34" rx="4" className="art-surface" />
      <rect x="423" y="89" width="18" height="5" rx="2" className="art-brass" />

      {/* Suspended brass pendant lamps */}
      <path d="M168 8v28.5M372 8v28.5" className="art-line" />
      <circle cx="168" cy="50" r="5" className="art-lamp-bulb" />
      <path d="M140 49c0-17 56-17 56 0Z" className="art-shelf" />
      <path d="M140 49h56" className="art-lamp-rim" />

      <circle cx="372" cy="50" r="5" className="art-lamp-bulb" />
      <path d="M344 49c0-17 56-17 56 0Z" className="art-shelf" />
      <path d="M344 49h56" className="art-lamp-rim" />

      {/* Gentle rising warm steam above chef's cloche */}
      <path d="M252 172c-4-9 5-15 1-24" className="art-steam art-steam-1" />
      <path d="M270 168c-4-9 5-15 1-24" className="art-steam-alt art-steam-2" />
      <path d="M288 172c-4-9 5-15 1-24" className="art-steam art-steam-1" />

      {/* Centerpiece chef cloche & service platter */}
      <circle cx="270" cy="181" r="5.5" className="art-brass" />
      <path d="M216 222c0-36 108-36 108 0Z" className="art-cloche" />
      <path d="M204 223h132" className="art-ground" />
      <rect x="212" y="223" width="116" height="5" rx="2.5" className="art-surface" />

      {/* Fresh mortar & herb bowl on left of pass */}
      <path d="M126 214c-5-13-17-14-13-3" className="art-leaf" />
      <path d="M136 214c2-16 17-15 12-2" className="art-leaf" />
      <path d="M131 214c-1-17-10-20-3-6" className="art-leaf" />
      <rect x="122" y="225" width="20" height="3" rx="1" className="art-shelf" />
      <path d="M108 214q24 24 48 0Z" className="art-surface" />
      <rect x="166" y="218" width="26" height="10" rx="3" className="art-shelf" />

      {/* Stacked service plates & potted basil/olive on right of pass */}
      <rect x="348" y="224" width="36" height="4" rx="2" className="art-surface" />
      <rect x="351" y="220" width="30" height="4" rx="2" className="art-surface" />

      <circle cx="408" cy="196" r="9" className="art-leaf" />
      <circle cx="422" cy="198" r="8" className="art-leaf" />
      <circle cx="415" cy="188" r="8" className="art-leaf" />
      <path d="M401 206l5 22h20l5-22Z" className="art-surface" />

      {/* Kitchen pass counter slab & 3 paneled cabinet bays */}
      <rect x="56" y="228" width="428" height="12" rx="5" className="art-shelf" />
      <rect x="76" y="240" width="388" height="55" className="art-surface" />
      <path d="M205 240v55M335 240v55" className="art-line" />
      <rect x="92" y="250" width="97" height="35" rx="3" className="art-panel-inset" />
      <rect x="222" y="250" width="96" height="35" rx="3" className="art-panel-inset" />
      <rect x="351" y="250" width="97" height="35" rx="3" className="art-panel-inset" />
      <circle cx="140.5" cy="267.5" r="3.5" className="art-brass-dot" />
      <circle cx="270" cy="267.5" r="3.5" className="art-brass-dot" />
      <circle cx="399.5" cy="267.5" r="3.5" className="art-brass-dot" />

      {/* Ground baseline */}
      <path d="M25 295h490" className="art-ground" />
    </svg>
  );
}

export default function LoginPage() {
  const { login, isAuthenticated, user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [form, setForm] = useState(() => {
    const stored = readStoredLockout();
    return {
      username: stored?.username || '',
      password: '',
      employeeId: stored?.employeeId || ''
    };
  });
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(location.state?.sessionMessage || '');
  const [busy, setBusy] = useState(false);
  const [showDemos, setShowDemos] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [lockoutSeconds, setLockoutSeconds] = useState(() => readStoredLockout()?.remaining || 0);
  const isLocked = lockoutSeconds > 0;

  useEffect(() => {
    if (lockoutSeconds <= 0) return undefined;
    const timer = window.setInterval(() => {
      setLockoutSeconds((current) => {
        if (current <= 1) {
          sessionStorage.removeItem(LOCKOUT_STORAGE_KEY);
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSeconds]);

  if (isAuthenticated) {
    return <Navigate to={user.mustChangePassword && user.role !== 'OWNER' ? '/change-password' : '/accounts'} replace />;
  }

  function normalizeEmployeeId(value) {
    return value.replace(/\s+/g, '').toUpperCase();
  }

  function syncLockoutForInputs(nextForm) {
    const stored = readStoredLockout();
    if (
      stored
      && nextForm.username.trim().toLowerCase() === stored.username
      && normalizeEmployeeId(nextForm.employeeId) === stored.employeeId
    ) {
      setLockoutSeconds(stored.remaining);
    } else {
      setLockoutSeconds(0);
    }
  }

  function update(field, value) {
    const nextForm = { ...form, [field]: value };
    setForm(nextForm);
    setError('');
    if (field === 'username' || field === 'employeeId') {
      syncLockoutForInputs(nextForm);
    }
  }

  function checkCapsLock(event) {
    if (typeof event.getModifierState === 'function') {
      setCapsLockOn(Boolean(event.getModifierState('CapsLock')));
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (isLocked) return;
    const normalizedUsername = form.username.trim().toLowerCase();
    const normalizedEmployeeId = normalizeEmployeeId(form.employeeId);
    if (!normalizedUsername || !normalizedEmployeeId || !form.password) {
      setError('Enter your username, employee ID, and password to continue.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const authenticatedUser = await login({
        username: normalizedUsername,
        employeeId: normalizedEmployeeId,
        password: form.password
      });
      sessionStorage.removeItem(LOCKOUT_STORAGE_KEY);
      navigate(authenticatedUser.mustChangePassword && authenticatedUser.role !== 'OWNER' ? '/change-password' : '/accounts', { replace: true });
    } catch (requestError) {
      if (requestError?.status === 423 || requestError?.code === 'ACCOUNT_LOCKED') {
        const remaining = Math.max(
          1,
          Math.ceil(Number(requestError.details?.remainingSeconds) || DEFAULT_LOCKOUT_SECONDS)
        );
        saveStoredLockout(normalizedUsername, normalizedEmployeeId, remaining);
        setLockoutSeconds(remaining);
        setError('');
      } else {
        setError(requestError.message);
      }
    } finally {
      setBusy(false);
    }
  }

  function selectDemoAccount(account) {
    const nextForm = { username: account.username, employeeId: account.employeeId, password: account.password };
    setForm(nextForm);
    setError('');
    syncLockoutForInputs(nextForm);
  }

  return (
    <main className="login-screen">
      <div className="login-theme-toggle"><ThemeToggle /></div>
      <div className="login-card">
        <section className="login-form-panel">
          <div className="login-brand-row"><BrandMark animateOutline /></div>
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
                <input
                  id="username"
                  name="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder="e.g. ab001"
                  value={form.username}
                  onChange={(event) => update('username', event.target.value)}
                  onBlur={() => setForm((current) => ({ ...current, username: current.username.trim() }))}
                />
              </div>
              <label className="field-label" htmlFor="employeeId">Employee ID</label>
              <div className="input-wrap">
                <IdCard size={17} />
                <input
                  id="employeeId"
                  name="employeeId"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="e.g. MGR-00000"
                  style={form.employeeId ? { textTransform: 'uppercase' } : undefined}
                  value={form.employeeId}
                  onChange={(event) => update('employeeId', event.target.value)}
                  onBlur={() => setForm((current) => ({ ...current, employeeId: normalizeEmployeeId(current.employeeId) }))}
                />
              </div>
              <div className="field-label-row">
                <label className="field-label" htmlFor="password">Password</label>
                {capsLockOn && (
                  <span className="caps-lock-pill" role="status">
                    <ArrowBigUp size={13} aria-hidden="true" /> Caps Lock is on
                  </span>
                )}
              </div>
              <div className="input-wrap">
                <KeyRound size={17} />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={form.password}
                  onChange={(event) => update('password', event.target.value)}
                  onKeyDown={checkCapsLock}
                  onKeyUp={checkCapsLock}
                  onClick={checkCapsLock}
                  onBlur={() => setCapsLockOn(false)}
                />
                <button className="input-action" type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
              </div>
              {isLocked && (
                <div className="login-lockout" role="alert">
                  <Clock3 size={17} aria-hidden="true" />
                  <div>
                    <strong>Account temporarily locked</strong>
                    <span>Too many failed attempts. Try again in <b className="lockout-timer">{formatCountdown(lockoutSeconds)}</b>.</span>
                  </div>
                </div>
              )}
              <FormFeedback className="login-error">{error}</FormFeedback>
              <button className="button button-primary login-submit" type="submit" disabled={busy || isLocked}>
                {busy
                  ? <><span className="spinner" /> Signing in…</>
                  : isLocked
                    ? <>Locked · {formatCountdown(lockoutSeconds)}</>
                    : <>Sign In <ArrowRight size={17} /></>}
              </button>
              <p className="login-forgot-note">Forgot your password? <span>Contact your manager.</span></p>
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
            <h2>Every ingredient has a story.<br></br>
              Let’s make sure none of it goes to waste.</h2>
          </div>
          <HospitalityIllustration />
        </aside>
      </div>
    </main>
  );
}
