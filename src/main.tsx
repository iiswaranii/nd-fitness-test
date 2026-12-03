import { applyTheme, getTheme } from './lib/theme';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import App from './App';
import { SessionProvider } from './lib/session';
import { ToastProvider } from './components/Toast';
import { blockZoom, keepFocusedFieldVisible, pinWindow, watchKeyboard } from './lib/viewport';
import { captureInstallPrompt } from './lib/platform';
import { InstallGate } from './components/InstallGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import './styles/global.css';
import './v2/v2.css';
import { HASH_ROUTER } from './lib/config';

// Deep link arriving through the site's 404 page (/v2/?p=/c/123): open that page.
{
  const p = new URLSearchParams(location.search).get('p');
  if (p && p.startsWith('/')) history.replaceState(null, '', import.meta.env.BASE_URL.replace(/\/$/, '') + p + location.hash);
}
captureInstallPrompt();
watchKeyboard();
pinWindow();
blockZoom();
keepFocusedFieldVisible();
if (!HASH_ROUTER) import('virtual:pwa-register').then((m) => m.registerSW({ immediate: true })).catch(() => {});
const Router = HASH_ROUTER ? HashRouter : BrowserRouter;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
    <Router {...(HASH_ROUTER ? {} : { basename: import.meta.env.BASE_URL.replace(/\/$/, '') || '/' })}>
      <SessionProvider>
        <ToastProvider>
          <InstallGate>
            <App />
          </InstallGate>
        </ToastProvider>
      </SessionProvider>
    </Router>
    </ErrorBoundary>
  </StrictMode>,
);

applyTheme(getTheme());
