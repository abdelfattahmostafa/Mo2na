import { useEffect, useId, useRef, useState } from 'react';
import { ArrowBigUp, ArrowRight, ChevronDown, Clock3, Eye, EyeOff, IdCard, KeyRound, UserRound } from 'lucide-react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import BrandMark from '../components/BrandMark';
import FormFeedback from '../components/FormFeedback';
import ThemeToggle from '../components/ThemeToggle';
import WorkspaceLoader from '../components/WorkspaceLoader';
import { useAuth } from '../context/AuthContext';
import { demoAccounts, useMockApi } from '../api';

const roleNames = { OWNER: 'Owner', MANAGER: 'Manager', CASHIER: 'Cashier', STOREKEEPER: 'Storekeeper' };
const DEFAULT_LOCKOUT_SECONDS = 300;
const LOCKOUT_STORAGE_KEY = 'mouna.login.lockout.v1';
const REFRESH_LOADER_MS = 350;
let hasConsumedInitialReload = false;

function isFreshPageReload() {
  if (hasConsumedInitialReload || typeof window === 'undefined') return false;
  const navEntry = window.performance?.getEntriesByType?.('navigation')?.[0];
  return navEntry?.type === 'reload';
}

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
  const darkLightBeamId = `kitchen-dark-light-beam-${uid}`;
  const darkLightRimGlowId = `kitchen-dark-light-rim-${uid}`;
  const darkLightHaloId = `kitchen-dark-light-halo-${uid}`;
  const darkLightShelfClipId = `kitchen-dark-light-shelf-clip-${uid}`;
  const darkLightBlurId = `kitchen-dark-light-blur-${uid}`;
  const darkLightShelfCatchId = `kitchen-dark-light-shelf-catch-${uid}`;
  const darkLightBounceId = `kitchen-dark-light-bounce-${uid}`;
  const cordFadeId = `kitchen-cord-fade-${uid}`;
  const castShadowId = `kitchen-cast-shadow-${uid}`;
  const potVolId = `kitchen-pot-vol-${uid}`;
  const ceramicVolId = `kitchen-ceramic-vol-${uid}`;
  const slabVolId = `kitchen-slab-vol-${uid}`;
  const drawerRecessId = `kitchen-drawer-recess-${uid}`;

  return (
    <svg className="hospitality-art" viewBox="0 0 480 318" role="img" aria-label="Illustration of a chef kitchen pass and pantry">
      <defs>
        {/* Dark Mode pendant lighting: feathered upper pools clipped strictly at solid shelf top (y=136) */}
        <linearGradient id={darkLightBeamId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#efb962" stopOpacity="0.26" />
          <stop offset="38%" stopColor="#df9e3f" stopOpacity="0.14" />
          <stop offset="78%" stopColor="#d39234" stopOpacity="0.065" />
          <stop offset="100%" stopColor="#c9882c" stopOpacity="0.03" />
        </linearGradient>
        <radialGradient id={darkLightRimGlowId} cx="50%" cy="35%" r="55%">
          <stop offset="0%" stopColor="#f8cc77" stopOpacity="0.34" />
          <stop offset="60%" stopColor="#e5a746" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#d99b38" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={darkLightHaloId} cx="50%" cy="22%" r="72%">
          <stop offset="0%" stopColor="#edb65c" stopOpacity="0.24" />
          <stop offset="60%" stopColor="#d99b38" stopOpacity="0.07" />
          <stop offset="100%" stopColor="#d99b38" stopOpacity="0" />
        </radialGradient>
        <filter id={darkLightBlurId} x="-35%" y="-25%" width="170%" height="160%">
          <feGaussianBlur stdDeviation="8" />
        </filter>
        <clipPath id={darkLightShelfClipId}>
          <rect x="0" y="56" width="480" height="80" />
        </clipPath>
        <linearGradient id={darkLightShelfCatchId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#f2c069" stopOpacity="0" />
          <stop offset="28%" stopColor="#f2c069" stopOpacity="0.45" />
          <stop offset="50%" stopColor="#f7cf82" stopOpacity="0.92" />
          <stop offset="72%" stopColor="#f2c069" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#f2c069" stopOpacity="0" />
        </linearGradient>
        <radialGradient id={darkLightBounceId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#e5aa4e" stopOpacity="0.06" />
          <stop offset="52%" stopColor="#d99b3e" stopOpacity="0.028" />
          <stop offset="100%" stopColor="#d99b3e" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={cordFadeId} x1="0" y1="0" x2="0" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0" />
          <stop offset="45%" stopColor="currentColor" stopOpacity="0.5" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="1" />
        </linearGradient>

        {/* Soft directional ambient occlusion gradient */}
        <linearGradient id={castShadowId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--art-shadow)" stopOpacity="1" />
          <stop offset="42%" stopColor="var(--art-shadow)" stopOpacity="0.38" />
          <stop offset="100%" stopColor="var(--art-shadow)" stopOpacity="0" />
        </linearGradient>

        {/* Subtle cylindrical volume & surface bevel gradients */}
        <linearGradient id={potVolId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="var(--art-pot-hi)" />
          <stop offset="28%" stopColor="var(--art-pot-mid)" />
          <stop offset="70%" stopColor="var(--art-pot-base)" />
          <stop offset="100%" stopColor="var(--art-pot-lo)" />
        </linearGradient>
        <linearGradient id={ceramicVolId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="var(--art-ceramic-hi)" />
          <stop offset="32%" stopColor="var(--art-ceramic-mid)" />
          <stop offset="74%" stopColor="var(--art-ceramic-base)" />
          <stop offset="100%" stopColor="var(--art-ceramic-lo)" />
        </linearGradient>
        <linearGradient id={slabVolId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--art-slab-hi)" />
          <stop offset="100%" stopColor="var(--art-slab-lo)" />
        </linearGradient>
        <linearGradient id={drawerRecessId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--art-drawer-hi)" />
          <stop offset="100%" stopColor="var(--art-drawer-lo)" />
        </linearGradient>
      </defs>

      {/* Layer 1: Physically grounded Dark Mode lighting (strictly occluded at shelf top y=136; Light Mode OFF) */}
      <g className="art-layer-lighting" data-layer="lighting">
        <g clipPath={`url(#${darkLightShelfClipId})`}>
          <polygon
            className="art-lamp-pool"
            points="113,57 163,57 220,136 56,136"
            fill={`url(#${darkLightBeamId})`}
            filter={`url(#${darkLightBlurId})`}
          />
          <polygon
            className="art-lamp-pool"
            points="317,57 367,57 424,136 260,136"
            fill={`url(#${darkLightBeamId})`}
            filter={`url(#${darkLightBlurId})`}
          />
          <ellipse className="art-lamp-rim-glow" cx="138" cy="59" rx="28" ry="7" fill={`url(#${darkLightRimGlowId})`} />
          <ellipse className="art-lamp-rim-glow" cx="342" cy="59" rx="28" ry="7" fill={`url(#${darkLightRimGlowId})`} />
          <ellipse className="art-lamp-halo" cx="138" cy="67" rx="38" ry="20" fill={`url(#${darkLightHaloId})`} />
          <ellipse className="art-lamp-halo" cx="342" cy="67" rx="38" ry="20" fill={`url(#${darkLightHaloId})`} />
        </g>
        {/* Gentle borderless ambient bounce below shelf warming the simmering pot, steam & center pass */}
        <ellipse className="art-ambient-bounce" cx="240" cy="202" rx="176" ry="50" fill={`url(#${darkLightBounceId})`} />
      </g>

      {/* Layer 2: Midground wall shelf, pantry jars & suspended pendant lamps */}
      <g className="art-layer-midground" data-layer="midground-shelf">
        {/* Soft cast shadow beneath floating shelf & brackets */}
        <rect x="28" y="142" width="424" height="14" rx="2" fill={`url(#${castShadowId})`} className="art-cast-shelf" />
        <rect x="55" y="142" width="4" height="15" rx="1" fill={`url(#${castShadowId})`} className="art-cast-bracket" />
        <rect x="427" y="142" width="4" height="15" rx="1" fill={`url(#${castShadowId})`} className="art-cast-bracket" />

        {/* Pantry shelf & brackets (flush at y=136..142) */}
        <path d="M54 142v16M426 142v16" className="art-line" />
        <rect x="24" y="136" width="432" height="6" rx="3" fill={`url(#${slabVolId})`} className="art-shelf-vol" />
        <path d="M28 137.2h424" className="art-bevel-highlight" />
        <rect x="44" y="135.2" width="188" height="2" rx="1" fill={`url(#${darkLightShelfCatchId})`} className="art-shelf-catchlight" />
        <rect x="248" y="135.2" width="188" height="2" rx="1" fill={`url(#${darkLightShelfCatchId})`} className="art-shelf-catchlight" />

        {/* Tight contact shadows under each pantry jar & bottle */}
        <ellipse cx="61" cy="136" rx="13.5" ry="1.6" className="art-contact-shadow" />
        <ellipse cx="97" cy="136" rx="15.5" ry="1.6" className="art-contact-shadow" />
        <ellipse cx="136" cy="136" rx="9.5" ry="1.4" className="art-contact-shadow" />
        <ellipse cx="337" cy="136" rx="11.5" ry="1.6" className="art-contact-shadow" />
        <ellipse cx="372" cy="136" rx="14.5" ry="1.6" className="art-contact-shadow" />
        <ellipse cx="406" cy="136" rx="12.5" ry="1.6" className="art-contact-shadow" />

        {/* Left pantry jars & stacked bowls (all resting flush on y=136) */}
        <rect x="48" y="96" width="26" height="40" rx="5" fill={`url(#${ceramicVolId})`} className="art-surface-vol" />
        <rect x="51" y="91" width="20" height="5" rx="2" className="art-brass" />
        <rect x="52" y="114" width="18" height="16" rx="3" className="art-leaf" />

        <rect x="82" y="88" width="30" height="48" rx="5" fill={`url(#${ceramicVolId})`} className="art-surface-vol" />
        <rect x="86" y="83" width="22" height="5" rx="2" className="art-brass" />
        <circle cx="97" cy="112" r="6" className="art-leaf" />

        <rect x="128" y="133" width="16" height="3" rx="1" fill={`url(#${slabVolId})`} className="art-shelf-vol" />
        <path d="M122 123q14 20 28 0Z" fill={`url(#${ceramicVolId})`} className="art-surface-vol" />
        <path d="M125 117q11 12 22 0Z" fill={`url(#${slabVolId})`} className="art-shelf-vol" />

        {/* Right pantry olive-oil bottle & grain canisters (all resting flush on y=136) */}
        <path d="M326 136v-24c0-7 6-9 7-16v-9h8v9c1 7 7 9 7 16v24Z" fill={`url(#${ceramicVolId})`} className="art-surface-vol" />
        <rect x="332" y="83" width="10" height="4" rx="1.5" className="art-brass" />
        <circle cx="337" cy="117" r="4.5" className="art-brass-dot" />

        <rect x="358" y="94" width="28" height="42" rx="5" fill={`url(#${ceramicVolId})`} className="art-surface-vol" />
        <rect x="362" y="89" width="20" height="5" rx="2" className="art-brass" />
        <path d="M364 112h16M364 120h12" className="art-line" />

        <rect x="394" y="102" width="24" height="34" rx="4" fill={`url(#${ceramicVolId})`} className="art-surface-vol" />
        <rect x="397" y="97" width="18" height="5" rx="2" className="art-brass" />

        {/* Subtle warm top-edge specular catchlights on jar/bottle lids inside each light pool */}
        <path d="M53 91h16M88 83h18M127 117h18M333 83h8M364 89h16M399 97h14" className="art-jar-catchlight" />

        {/* Suspended brass pendant lamps with top-fading cords */}
        <g className="art-cord">
          <path d="M138 0v45" stroke={`url(#${cordFadeId})`} />
          <path d="M342 0v45" stroke={`url(#${cordFadeId})`} />
        </g>
        <circle cx="138" cy="58" r="5" className="art-lamp-bulb" />
        <path d="M110 57c0-17 56-17 56 0Z" fill={`url(#${slabVolId})`} className="art-shelf-vol" />
        <path d="M110 57h56" className="art-lamp-rim" />

        <circle cx="342" cy="58" r="5" className="art-lamp-bulb" />
        <path d="M314 57c0-17 56-17 56 0Z" fill={`url(#${slabVolId})`} className="art-shelf-vol" />
        <path d="M314 57h56" className="art-lamp-rim" />
      </g>

      {/* Layer 3: Foreground kitchen pass counter, simmering cookware & prep props */}
      <g className="art-layer-foreground" data-layer="foreground-counter">
        {/* Calm, living steam rising naturally from the open simmering pot */}
        <path d="M222 184c-4-9 5-15 1-24" className="art-steam art-steam-1" />
        <path d="M240 182c-4-10 5-16 1-26" className="art-steam-alt art-steam-2" />
        <path d="M258 184c-4-9 5-15 1-24" className="art-steam art-steam-3" />

        {/* Kitchen pass counter slab & 3 recessed cabinet bays (flush on y=304) */}
        <rect x="32" y="248" width="416" height="56" className="art-surface" />
        <rect x="33" y="248" width="414" height="13" fill={`url(#${castShadowId})`} className="art-cast-counter" />
        <path d="M171 248v56M309 248v56" className="art-line" />

        {/* Recessed drawer faces with subtle top inner shadow & knob depth */}
        <rect x="48" y="259" width="107" height="34" rx="3" fill={`url(#${drawerRecessId})`} className="art-drawer-recess" />
        <rect x="186.5" y="259" width="107" height="34" rx="3" fill={`url(#${drawerRecessId})`} className="art-drawer-recess" />
        <rect x="325" y="259" width="107" height="34" rx="3" fill={`url(#${drawerRecessId})`} className="art-drawer-recess" />
        <path d="M50 260.4h103M188.5 260.4h103M327 260.4h103" className="art-drawer-inner-shadow" />
        <path d="M50 292.1h103M188.5 292.1h103M327 292.1h103" className="art-drawer-catch" />
        <circle cx="101.5" cy="277.7" r="3.6" className="art-knob-shadow" />
        <circle cx="240" cy="277.7" r="3.6" className="art-knob-shadow" />
        <circle cx="378.5" cy="277.7" r="3.6" className="art-knob-shadow" />
        <circle cx="101.5" cy="276" r="3.5" className="art-brass-dot" />
        <circle cx="240" cy="276" r="3.5" className="art-brass-dot" />
        <circle cx="378.5" cy="276" r="3.5" className="art-brass-dot" />

        {/* Countertop overhang slab with 1px top-edge bevel highlight */}
        <rect x="12" y="236" width="456" height="12" rx="5" fill={`url(#${slabVolId})`} className="art-shelf-vol" />
        <path d="M18 237.3h444" className="art-bevel-highlight" />

        {/* Grounded countertop contact shadows beneath cookware & prep props */}
        <ellipse cx="101" cy="236.2" rx="48" ry="2.2" className="art-contact-shadow" />
        <ellipse cx="240" cy="236.2" rx="52" ry="2.4" className="art-contact-shadow" />
        <ellipse cx="378" cy="236.2" rx="22" ry="2.1" className="art-contact-shadow" />

        {/* Centerpiece open commercial simmering stockpot / rondeau (flush on counter y=236) */}
        <path d="M190 203h-10c-5 0-5 12 0 12h10" className="art-pot-handle" />
        <path d="M290 203h10c5 0 5 12 0 12h-10" className="art-pot-handle" />
        <path d="M190 196h100v30q0 10-10 10h-80q-10 0-10-10Z" fill={`url(#${potVolId})`} className="art-pot-vol" />
        <rect x="184" y="191" width="112" height="5" rx="2.5" fill={`url(#${ceramicVolId})`} className="art-surface-vol" />
        <path d="M202 206v18" className="art-panel-inset" />
        <circle cx="195" cy="209" r="1.8" className="art-brass-dot" />
        <circle cx="285" cy="209" r="1.8" className="art-brass-dot" />

        {/* Prep mixing bowl on slim wooden board on left of pass (flush on counter y=236) */}
        <path d="M92 201c-5-10-14-11-11-2" className="art-leaf" />
        <path d="M103 201c1-13 13-13 10-2" className="art-leaf" />
        <path d="M98 201c-1-12-7-15-2-4" className="art-leaf" />
        <rect x="54" y="231" width="94" height="5" rx="2.5" fill={`url(#${slabVolId})`} className="art-shelf-vol" />
        <ellipse cx="101" cy="231.1" rx="17" ry="1.4" className="art-contact-shadow" />
        <rect x="85" y="227" width="32" height="4" rx="1.5" fill={`url(#${ceramicVolId})`} className="art-surface-vol" />
        <path d="M69 205h64c-1 16-11 22-16 22H85c-5 0-15-6-16-22Z" fill={`url(#${ceramicVolId})`} className="art-surface-vol" />
        <rect x="65" y="201" width="72" height="4" rx="2" fill={`url(#${slabVolId})`} className="art-shelf-vol" />
        <path d="M78 212c2 5 6 8 10 9" className="art-panel-inset" />

        {/* Kitchen utensil crock with wooden spoon & spatula on right of pass (flush on counter y=236) */}
        <path d="M371 196l-10-23" className="art-brass-stroke" />
        <ellipse cx="358" cy="167" rx="6.5" ry="9" transform="rotate(-22 358 167)" className="art-brass" />
        <path d="M385 196l7-22" className="art-pot-handle" />
        <path d="M387 174h10l5-16c.5-2-1-3-3-3h-11c-2 0-3 1-3 3Z" className="art-leaf" />
        <path d="M391 161l-1 8M395 161l-1 8" className="art-panel-inset" />
        <path d="M358 201h40v30q0 5-5 5h-30q-5 0-5-5Z" fill={`url(#${ceramicVolId})`} className="art-surface-vol" />
        <rect x="355" y="196" width="46" height="5" rx="2.5" fill={`url(#${slabVolId})`} className="art-shelf-vol" />
        <path d="M365 219h26" className="art-panel-inset" />
        <circle cx="378" cy="211" r="2.2" className="art-brass-dot" />

        {/* Ground baseline & delicate cabinet base shadow */}
        <rect x="32" y="304.5" width="416" height="4" fill={`url(#${castShadowId})`} className="art-cast-ground" />
        <path d="M4 304h472" className="art-ground" />
      </g>
    </svg>
  );
}

export default function LoginPage() {
  const { login, isAuthenticated, user, authLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [refreshLoading, setRefreshLoading] = useState(() => isFreshPageReload());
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
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showDemos, setShowDemos] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [lockoutSeconds, setLockoutSeconds] = useState(() => readStoredLockout()?.remaining || 0);
  const submittingRef = useRef(false);
  const usernameRef = useRef(null);
  const employeeIdRef = useRef(null);
  const passwordRef = useRef(null);
  const isLocked = lockoutSeconds > 0;

  useEffect(() => {
    if (!refreshLoading) return undefined;
    hasConsumedInitialReload = true;
    const timer = window.setTimeout(() => {
      setRefreshLoading(false);
    }, REFRESH_LOADER_MS);
    return () => window.clearTimeout(timer);
  }, [refreshLoading]);

  useEffect(() => {
    if (!isAuthenticated && !authLoading && !refreshLoading) {
      usernameRef.current?.focus();
    }
  }, [isAuthenticated, authLoading, refreshLoading]);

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

  if (authLoading || refreshLoading) {
    return <WorkspaceLoader />;
  }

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
    if (submittingRef.current || isSubmitting || isLocked) return;
    const normalizedUsername = form.username.trim().toLowerCase();
    const normalizedEmployeeId = normalizeEmployeeId(form.employeeId);
    if (!normalizedUsername || !normalizedEmployeeId || !form.password) {
      setError('Enter your username, employee ID, and password to continue.');
      return;
    }
    submittingRef.current = true;
    setIsSubmitting(true);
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
      submittingRef.current = false;
      setIsSubmitting(false);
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
          <div className="login-brand-row"><BrandMark /></div>
          <div className="login-form-wrap">
            <div className="login-intro">
              <span className="eyebrow">STAFF WORKSPACE</span>
              <h1>Welcome back</h1>
              <p>Sign in to manage your restaurant operations.</p>
            </div>
            <form onSubmit={submit} noValidate>
              <label className="field-label" htmlFor="username">Username</label>
              <div className={`input-wrap${isSubmitting ? ' is-disabled' : ''}`}>
                <UserRound size={17} />
                <input
                  ref={usernameRef}
                  id="username"
                  name="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="next"
                  placeholder="e.g. ab001"
                  disabled={isSubmitting}
                  value={form.username}
                  onChange={(event) => update('username', event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      employeeIdRef.current?.focus();
                    }
                  }}
                  onBlur={() => setForm((current) => ({ ...current, username: current.username.trim() }))}
                />
              </div>
              <label className="field-label" htmlFor="employeeId">Employee ID</label>
              <div className={`input-wrap${isSubmitting ? ' is-disabled' : ''}`}>
                <IdCard size={17} />
                <input
                  ref={employeeIdRef}
                  id="employeeId"
                  name="employeeId"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  enterKeyHint="next"
                  placeholder="e.g. MGR-00000"
                  disabled={isSubmitting}
                  style={form.employeeId ? { textTransform: 'uppercase' } : undefined}
                  value={form.employeeId}
                  onChange={(event) => update('employeeId', event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      passwordRef.current?.focus();
                    }
                  }}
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
              <div className={`input-wrap${isSubmitting ? ' is-disabled' : ''}`}>
                <KeyRound size={17} />
                <input
                  ref={passwordRef}
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  enterKeyHint="go"
                  placeholder="Enter your password"
                  disabled={isSubmitting}
                  value={form.password}
                  onChange={(event) => update('password', event.target.value)}
                  onKeyDown={checkCapsLock}
                  onKeyUp={checkCapsLock}
                  onClick={checkCapsLock}
                  onBlur={() => setCapsLockOn(false)}
                />
                <button
                  className="input-action"
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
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
              <button
                className={`button button-primary login-submit${isSubmitting ? ' is-submitting' : ''}`}
                type="submit"
                disabled={isSubmitting || isLocked}
                aria-busy={isSubmitting}
              >
                {isSubmitting
                  ? <><span className="spinner login-spinner" aria-hidden="true" /> Signing in...</>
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
                  <button className="demo-account" key={account.username} type="button" disabled={isSubmitting} onClick={() => selectDemoAccount(account)}>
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
          <div className="login-visual-inner">
            <div className="visual-copy">
              <span className="quote-mark">“</span>
              <h2>Every ingredient has a story.<br />
                Let’s make sure none of it <br />goes to&nbsp;waste.</h2>
            </div>
            <div className="visual-art-stage">
              <HospitalityIllustration />
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
