import mounaLogo from '../assets/mouna_logo_upscaled_4x.png';
import mounaDarkLogo from '../assets/Mou’na Dark Mode Logo.png';
import { useTheme } from '../context/ThemeContext';
import LogoContourGlow from './LogoContourGlow';

if (typeof window !== 'undefined' && typeof Image === 'function') {
  [mounaLogo, mounaDarkLogo].forEach((src) => {
    const img = new Image();
    img.src = src;
    if (typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
  });
}

export default function BrandMark({ inverse = false, animateOutline = false, pulseKey = 0 }) {
  const { theme } = useTheme();
  const useDarkLogo = inverse || theme === 'dark';

  return (
    <div
      className={`brand-mark${useDarkLogo ? ' is-dark' : ''}${animateOutline ? ' has-contour-glow' : ''}`}
      role="img"
      aria-label="Mou'na"
    >
      <span className="brand-layer brand-layer-light">
        <img
          className="brand-logo brand-logo-light"
          src={mounaLogo}
          alt=""
          aria-hidden={useDarkLogo}
          decoding="sync"
          loading="eager"
        />
        {animateOutline && <LogoContourGlow tone="light" active={!useDarkLogo} pulseKey={pulseKey} />}
      </span>
      <span className="brand-layer brand-layer-dark">
        <img
          className="brand-logo brand-logo-dark"
          src={mounaDarkLogo}
          alt=""
          aria-hidden={!useDarkLogo}
          decoding="sync"
          loading="eager"
        />
        {animateOutline && <LogoContourGlow tone="dark" active={useDarkLogo} pulseKey={pulseKey} />}
      </span>
    </div>
  );
}
