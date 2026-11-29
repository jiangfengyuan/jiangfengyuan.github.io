import { changeView } from './motion';
import { localized } from './i18n';
import { hapticTap } from './haptics';

let temporaryTheme: string | undefined;

function syncThemeColorMeta() {
  const meta = document.querySelector<HTMLMetaElement>(
    'meta[name="theme-color"]:not([data-fixed])',
  );
  if (meta)
    meta.content = document.documentElement.dataset.theme === 'dark' ? '#191c19' : '#f6f4ef';
}

// ClientRouter swaps <html> attributes with the server-rendered defaults on
// navigation; restore the user's stored theme before paint.
document.addEventListener('astro:after-swap', () => {
  // The swap copies the new page's <html> attributes, which never include data-js.
  document.documentElement.dataset.js = '';
  let stored: string | null = null;
  try {
    stored = localStorage.getItem('site-theme');
  } catch {}
  document.documentElement.dataset.theme =
    temporaryTheme ??
    (stored === 'light' || stored === 'dark'
      ? stored
      : matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light');
  syncThemeColorMeta();
});

export function initTheme(signal: AbortSignal) {
  const themeButton = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');
  function syncTheme() {
    const dark = document.documentElement.dataset.theme === 'dark';
    themeButton?.setAttribute('aria-pressed', String(dark));
    themeButton?.setAttribute(
      'aria-label',
      dark
        ? localized('切换为浅色主题', 'Switch to light theme')
        : localized('切换为深色主题', 'Switch to dark theme'),
    );
    syncThemeColorMeta();
  }
  let desiredTheme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  themeButton?.addEventListener(
    'click',
    () => {
      desiredTheme = desiredTheme === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem('site-theme', desiredTheme);
        temporaryTheme = undefined;
      } catch {
        temporaryTheme = desiredTheme;
      }
      changeView(
        'theme',
        () => {
          document.documentElement.dataset.theme = desiredTheme;
          syncTheme();
        },
        themeButton || undefined,
      );
      hapticTap();
    },
    { signal },
  );
  matchMedia('(prefers-color-scheme: dark)').addEventListener(
    'change',
    (e) => {
      let saved = null;
      try {
        saved = localStorage.getItem('site-theme');
      } catch {}
      if (!saved && !temporaryTheme) {
        desiredTheme = e.matches ? 'dark' : 'light';
        document.documentElement.classList.add('theme-fade');
        document.documentElement.dataset.theme = desiredTheme;
        syncTheme();
        setTimeout(() => document.documentElement.classList.remove('theme-fade'), 280);
      }
    },
    { signal },
  );
  syncTheme();
}
