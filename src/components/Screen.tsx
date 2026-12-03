import { useRef, type ReactNode } from 'react';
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

  // No custom swipe: iPhone (browser and installed app) and Android have their own back gesture, and doing
  // it here as well showed two pages sliding at once. Their gesture goes back one step, like the Back button.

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
