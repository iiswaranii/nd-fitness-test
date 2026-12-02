import { useEffect, useRef, useState } from 'react';
import { Sheet } from '../components/Sheet';
import { Button } from '../components/Form';

/**
 * "You have unsaved changes": when a page has edits that aren't saved yet, going back (button, swipe or the
 * phone's back), or tapping a tab, first asks. With nothing changed, nothing is asked.
 */
type Asker = (go: () => void) => void;
let asker: Asker | null = null;

/** For links and tabs: go now, or ask first if something isn't saved. */
export function guardedGo(go: () => void) { if (asker) asker(go); else go(); }

export function useLeaveGuard(dirty: boolean, discard: () => void) {
  const [ask, setAsk] = useState<null | (() => void)>(null);
  const armed = useRef(false);
  const discardRef = useRef(discard);
  discardRef.current = discard;

  useEffect(() => {
    if (!dirty) {
      // Saved or undone: take back the extra history step so Back works normally again.
      if (armed.current) { armed.current = false; history.back(); }
      asker = null;
      return;
    }
    if (!armed.current) { history.pushState({ ...(history.state ?? {}), ndfGuard: true }, ''); armed.current = true; }
    asker = (go) => setAsk(() => go);
    const onPop = () => {
      if (!armed.current) return;
      // Back was pressed: stay on the page and ask.
      history.pushState({ ...(history.state ?? {}), ndfGuard: true }, '');
      setAsk(() => () => history.go(-2));
    };
    window.addEventListener('popstate', onPop);

    // Edge swipe while there are unsaved changes: stop the phone's own back-swipe (it would slide the page away
    // and leave it stuck), let the page follow the finger a little, spring it back, and ask right away.
    const page = () => (document.querySelector('.screen') ?? document.querySelector('.app')) as HTMLElement | null;
    let x0 = -1, y0 = 0, dx = 0, el: HTMLElement | null = null;
    const start = (e: TouchEvent) => {
      const t = e.touches[0];
      if (t.clientX > 22) { x0 = -1; return; }
      e.preventDefault(); // blocks the system back gesture
      if (openRef.current) { x0 = -1; return; } // the question is already showing: no swiping at all
      x0 = t.clientX; y0 = t.clientY; dx = 0; el = page();
      if (el) el.style.transition = 'none';
    };
    const move = (e: TouchEvent) => {
      if (x0 < 0) return;
      const t = e.touches[0];
      dx = Math.max(0, t.clientX - x0);
      if (Math.abs(t.clientY - y0) > dx + 12) { x0 = -1; if (el) el.style.transform = ''; return; }
      e.preventDefault();
      if (el) el.style.transform = `translate3d(${Math.min(dx * .55, 140)}px,0,0)`;
    };
    const end = () => {
      if (x0 < 0) return;
      x0 = -1;
      if (el) { el.style.transition = 'transform .28s cubic-bezier(.2,.9,.3,1.2)'; el.style.transform = ''; const e2 = el; setTimeout(() => { e2.style.transition = ''; }, 300); }
      if (dx > 40) setAsk(() => () => history.go(-2));
    };
    document.addEventListener('touchstart', start, { passive: false, capture: true });
    document.addEventListener('touchmove', move, { passive: false, capture: true });
    document.addEventListener('touchend', end, true);
    document.addEventListener('touchcancel', end, true);
    return () => {
      window.removeEventListener('popstate', onPop); if (asker) asker = null;
      document.removeEventListener('touchstart', start, true); document.removeEventListener('touchmove', move, true);
      document.removeEventListener('touchend', end, true); document.removeEventListener('touchcancel', end, true);
      if (el) el.style.transform = '';
    };
  }, [dirty]);
  const openRef = useRef(false);
  openRef.current = !!ask;

  // Leaving the page for good (e.g. after "Discard"): forget the extra step.
  useEffect(() => () => { asker = null; }, []);

  const sheet = (
    <Sheet open={!!ask} onClose={() => setAsk(null)} label="Unsaved changes" dismissible={false}>
      <h2 className="h1" style={{ fontSize: 24 }}>Discard your changes?</h2>
      <p className="lead">You changed some days but didn’t save them yet.</p>
      <div className="stack tight">
        <Button onClick={() => setAsk(null)}>Keep editing</Button>
        <Button variant="danger" onClick={() => {
          const go = ask; setAsk(null);
          armed.current = false; asker = null;
          discardRef.current();
          setTimeout(() => go?.(), 0);
        }}>Discard changes</Button>
      </div>
    </Sheet>
  );
  return sheet;
}
