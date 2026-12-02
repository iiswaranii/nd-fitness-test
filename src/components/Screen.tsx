import { useEffect, useRef, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useContext } from 'react';
import { PaneRootContext, usePane } from '../lib/pane';
import { Icon } from './Icon';
import { DEMO_AUTH } from '../lib/config';
import { cameBack } from '../v2/navdir';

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
    // iOS-style: the page follows your finger. Let go past half the screen, or flick quickly, to go back;
    // otherwise it springs back into place.
    let x0 = -1, y0 = 0, dx = 0, t0 = 0, lastX = 0, lastT = 0, v = 0, popped = false, locked = false;
    const onPop = () => { popped = true; };
    window.addEventListener('popstate', onPop);
    const start = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t.clientX > 30) { x0 = -1; return; }
      x0 = t.clientX; y0 = t.clientY; dx = 0; v = 0; popped = false; locked = false;
      t0 = lastT = performance.now(); lastX = t.clientX;
      el.style.transition = 'none';
    };
    const move = (e: TouchEvent) => {
      if (x0 < 0) return;
      const t = e.touches[0];
      dx = Math.max(0, t.clientX - x0);
      if (!locked) {
        if (Math.abs(t.clientY - y0) > 12 && Math.abs(t.clientY - y0) > dx) { x0 = -1; el.style.transform = ''; return; } // scrolling, not swiping
        if (dx > 8) locked = true;
      }
      const now = performance.now();
      v = (t.clientX - lastX) / Math.max(1, now - lastT); lastX = t.clientX; lastT = now;
      el.style.transform = `translate3d(${dx}px,0,0)`;
      el.style.boxShadow = '-12px 0 30px rgba(0,0,0,.12)';
    };
    const end = () => {
      if (x0 < 0) return;
      x0 = -1;
      const w = el.clientWidth || window.innerWidth;
      const go = !popped && locked && (dx > w * .5 || (v > .6 && dx > 40));
      el.style.transition = 'transform .22s cubic-bezier(.2,.8,.2,1), box-shadow .22s';
      if (go) {
        el.style.transform = `translate3d(${w}px,0,0)`;
        window.setTimeout(() => goBack(), 170);
      } else {
        el.style.transform = '';
        el.style.boxShadow = '';
        window.setTimeout(() => { el.style.transition = ''; }, 240);
      }
      void t0;
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: true });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => { window.removeEventListener('popstate', onPop); el.removeEventListener('touchstart', start); el.removeEventListener('touchmove', move); el.removeEventListener('touchend', end); el.removeEventListener('touchcancel', end); };
  });

  return (
    <div ref={ref} className={`screen ${cameBack() ? '' : 'screen-enter'} ${center ? 'center' : ''} ${className}`}>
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
