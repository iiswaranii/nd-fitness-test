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
    return () => { window.removeEventListener('popstate', onPop); if (asker) asker = null; };
  }, [dirty]);

  // Leaving the page for good (e.g. after "Discard"): forget the extra step.
  useEffect(() => () => { asker = null; }, []);

  const sheet = (
    <Sheet open={!!ask} onClose={() => setAsk(null)} label="Unsaved changes">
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
