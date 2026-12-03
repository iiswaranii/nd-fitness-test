import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';

/**
 * A full-screen page that slides in over the current one (like opening a screen in a native app).
 * The phone's Back, the back swipe, Escape and the back arrow all close it. It is built fresh each time it opens.
 */
export function FullPage({ title, eyebrow, onClose, children }: { title: string; eyebrow?: string; onClose: () => void; children: ReactNode }) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const armed = useRef(false);

  useEffect(() => {
    // One history step, so Back closes this page instead of leaving the screen under it.
    history.pushState({ ...(history.state ?? {}), ndfFull: true }, '');
    armed.current = true;
    const onPop = () => { if (!armed.current) return; armed.current = false; onCloseRef.current(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.sheet')) history.back(); };
    window.addEventListener('popstate', onPop);
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('popstate', onPop);
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
      // Closed from inside (e.g. after posting): take back the history step too.
      if (armed.current) { armed.current = false; history.back(); }
    };
  }, []);

  return createPortal(
    <div className="fullpage" role="dialog" aria-modal="true" aria-label={title}>
      <div className="fullpage-scroll">
        <header className="fullpage-head">
          <button className="fullpage-back" aria-label="Back" onClick={() => history.back()}><Icon name="back" /></button>
          <div>{eyebrow ? <p className="eyebrow" style={{ margin: 0 }}>{eyebrow}</p> : null}<h1>{title}</h1></div>
        </header>
        <div className="fullpage-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
