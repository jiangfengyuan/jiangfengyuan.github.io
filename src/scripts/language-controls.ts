import type { TransitionBeforeSwapEvent } from 'astro:transitions/client';
import { pathForLocale, type Locale } from '../i18n';

function syncLanguageHint(doc: Document) {
  const hint = doc.querySelector<HTMLElement>('[data-lang-hint]');
  if (!hint) return;
  let dismissed = false;
  try {
    dismissed = localStorage.getItem('site-lang-hint') === 'dismissed';
  } catch {}
  const prefersChinese = (navigator.languages || [navigator.language]).some((l) =>
    /^zh\b/i.test(l),
  );
  hint.hidden = dismissed || prefersChinese;
  return hint;
}

// 在浏览器恢复滚动位置、截取新页面之前给语言提示留出空间，避免返回时卡片跳动。
document.addEventListener('astro:before-swap', (event) => {
  syncLanguageHint((event as TransitionBeforeSwapEvent).newDocument);
});

export function initLanguageControls(signal: AbortSignal) {
  // The server-rendered language link only knows the pathname (query/hash are
  // empty during static builds); rewrite it client-side so they are preserved.
  function setTarget(langLink: HTMLAnchorElement) {
    if (langLink.hasAttribute('data-lang-static')) return;
    const target = (langLink.dataset.langTarget ??
      (document.documentElement.dataset.lang === 'en' ? 'zh' : 'en')) as Locale;
    langLink.href = pathForLocale(location.pathname + location.search + location.hash, target);
  }
  document.querySelectorAll<HTMLAnchorElement>('a[data-lang-link]').forEach((link) => {
    setTarget(link);
    // The reader may follow an in-page anchor or change a filter between page loads.
    link.addEventListener('focus', () => setTarget(link), { signal });
    link.addEventListener('click', () => setTarget(link), { signal });
    window.addEventListener('hashchange', () => setTarget(link), { signal });
  });

  // The language menu is a plain <details>; add the dismissals a menu is expected to have.
  const langMenu = document.querySelector<HTMLDetailsElement>('[data-lang-menu]');
  if (langMenu) {
    document.addEventListener(
      'click',
      (event) => {
        if (langMenu.open && !langMenu.contains(event.target as Node)) langMenu.open = false;
      },
      { signal },
    );
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Escape' || !langMenu.open) return;
        langMenu.open = false;
        langMenu.querySelector('summary')?.focus();
      },
      { signal },
    );
  }

  // Suggest the English site to visitors whose browser prefers no Chinese, until they dismiss it.
  const hint = syncLanguageHint(document);
  if (hint) {
    const hintLink = hint.querySelector<HTMLAnchorElement>('[data-lang-hint-link]');
    if (hintLink)
      hintLink.href = pathForLocale(location.pathname + location.search + location.hash, 'en');
    hint.querySelector('[data-lang-hint-close]')?.addEventListener(
      'click',
      () => {
        hint.hidden = true;
        try {
          localStorage.setItem('site-lang-hint', 'dismissed');
        } catch {}
      },
      { signal },
    );
  }
}
