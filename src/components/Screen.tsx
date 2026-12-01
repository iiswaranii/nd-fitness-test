import { useEffect, useRef, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useContext } from 'react';
import { PaneRootContext, usePane } from '../lib/pane';
import { Icon } from './Icon';
import { DEMO_AUTH } from '../lib/config';

/**
 * Page wrapper: keeps content inside the safe area (notch, status bar, home indicator)
 * and adds an iOS-style swipe-from-left-edge to go back, which installed PWAs lack.
 */
export function Screen({
  children, back, onBack, right, center, className = '',
}: { children: ReactNode; back?: boolean; onBack?: () => void; right?: ReactNode; center?: boolean; className?: string }) {
  const nav = useNavigate();
  const loc = useLocation();
  const pane = usePane();
  const paneRoot = useContext(PaneRootContext);
  const ref = useRef<HTMLDivElement>(null);
  // Right pane of a foldable: its first page has nothing to go back to, so no back button there.
  // In the right pane, back always steps back inside that pane.
  if (pane === 'right' && paneRoot && (loc.pathname + loc.search === paneRoot || loc.pathname === paneRoot)) back = false;
  // Back = one step inside the app. If this page was opened straight from a link (nothing in the app to go back
  // to), go to Today instead of leaving the app.
  const goBack = pane === 'right' ? () => nav(-1) : onBack ?? (() => (((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0 ? nav(-1) : nav('/', { replace: true })));

  useEffect(() => {
    if (!back) return;
    const el = ref.current;
    if (!el) return;
    // Browsers (Safari, Chrome) already go back on an edge swipe. Doing it here too went back twice,
    // so this gesture is only for the installed app, which has no swipe of its own.
    const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
    if (!standalone) return;
    let x0 = -1, y0 = 0, dx = 0, popped = false;
    const onPop = () => { popped = true; };
    window.addEventListener('popstate', onPop);
    const start = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t.clientX > 28) { x0 = -1; return; }
      x0 = t.clientX; y0 = t.clientY; dx = 0; popped = false;
    };
    const move = (e: TouchEvent) => {
      if (x0 < 0) return;
      const t = e.touches[0];
      dx = t.clientX - x0;
      if (Math.abs(t.clientY - y0) > 40 && dx < 30) { x0 = -1; el.style.transform = ''; return; }
      if (dx > 0) el.style.transform = `translateX(${Math.min(dx * 0.5, 80)}px)`;
    };
    const end = () => {
      if (x0 < 0) return;
      el.style.transition = 'transform .2s';
      el.style.transform = '';
      setTimeout(() => { el.style.transition = ''; }, 220);
      if (dx > 90 && !popped) goBack();
      x0 = -1;
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: true });
    el.addEventListener('touchend', end);
    return () => { window.removeEventListener('popstate', onPop); el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); };
  });

  return (
    <div ref={ref} className={`screen screen-enter ${center ? 'center' : ''} ${className}`}>
      {back || right ? (
        <div className="topbar">
          {back ? (
            <button className="icon-btn" onClick={goBack} aria-label="Back"><Icon name="back" /></button>
          ) : <span />}
          {right}
        </div>
      ) : null}
      {children}
      {DEMO_AUTH ? <p className="demo-banner" style={{ marginTop: 'auto', paddingTop: 20 }}>Demo mode · no real accounts</p> : null}
    </div>
  );
}
