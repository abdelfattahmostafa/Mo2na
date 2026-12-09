import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

const PROGRESS_DURATION_MS = 480;

export default function RouteProgressBar() {
  const { pathname } = useLocation();
  const previousPathRef = useRef(pathname);
  const [transitionKey, setTransitionKey] = useState(0);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (previousPathRef.current === pathname) return undefined;
    previousPathRef.current = pathname;

    setTransitionKey((current) => current + 1);
    setActive(true);

    const timer = window.setTimeout(() => {
      setActive(false);
    }, PROGRESS_DURATION_MS);

    return () => window.clearTimeout(timer);
  }, [pathname]);

  if (!active) return null;

  return (
    <div className="route-progress" role="progressbar" aria-label="Loading page" aria-valuetext="Navigating">
      <span key={transitionKey} className="route-progress-bar" />
    </div>
  );
}
