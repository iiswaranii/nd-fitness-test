/**
 * Knows when a page was reached by going Back (swipe, back button or the phone's back). Pages that come back
 * show at once, without their entrance animations or counting-up numbers, so going back feels instant.
 */
let lastBack = 0;
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    lastBack = Date.now();
    document.documentElement.classList.add('v-back');
    window.setTimeout(() => document.documentElement.classList.remove('v-back'), 900);
  });
}
export const cameBack = () => Date.now() - lastBack < 900;
