import mounaLogo from '../assets/mouna_logo_upscaled_4x.png';
import mounaDarkLogo from '../assets/Mou’na Dark Mode Logo.png';
import { useTheme } from '../context/ThemeContext';

if (typeof window !== 'undefined' && typeof Image === 'function') {
  [mounaLogo, mounaDarkLogo].forEach((src) => {
    const img = new Image();
    img.src = src;
    if (typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
  });
}

export default function BrandMark({ inverse = false }) {
  const { theme } = useTheme();
  const useDarkLogo = inverse || theme === 'dark';

  return (
    <div className={`brand-mark${useDarkLogo ? ' is-dark' : ''}`} role="img" aria-label="Mou'na">
      <img
        className="brand-logo brand-logo-light"
        src={mounaLogo}
        alt=""
        aria-hidden={useDarkLogo}
        decoding="sync"
        loading="eager"
      />
      <img
        className="brand-logo brand-logo-dark"
        src={mounaDarkLogo}
        alt=""
        aria-hidden={!useDarkLogo}
        decoding="sync"
        loading="eager"
      />
    </div>
  );
}
