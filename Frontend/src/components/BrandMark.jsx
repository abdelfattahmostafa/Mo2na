import { useTheme } from '../context/ThemeContext';

export default function BrandMark({ inverse = false }) {
  const { theme } = useTheme();
  const lightWordmark = inverse || theme === 'dark';

  return (
    <div className="brand-mark" role="img" aria-label="Mou'na">
      <img className="brand-symbol" src="/mouna-monogram.png" alt="" />
      <img className="brand-wordmark" src={lightWordmark ? '/mouna-wordmark-inverse.png' : '/mouna-wordmark.png'} alt="" />
    </div>
  );
}
