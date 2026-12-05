import mounaLogo from '../assets/mouna_logo_upscaled_4x.png';
import mounaDarkLogo from '../assets/Mou’na Dark Mode Logo.png';
import { useTheme } from '../context/ThemeContext';

export default function BrandMark({ inverse = false }) {
  const { theme } = useTheme();
  const useDarkLogo = inverse || theme === 'dark';

  return (
    <div className={`brand-mark${useDarkLogo ? ' is-dark' : ''}`} role="img" aria-label="Mou'na">
      <img className="brand-logo" src={useDarkLogo ? mounaDarkLogo : mounaLogo} alt="" />
    </div>
  );
}
