import { localized } from './i18n';
import { motionAllowed } from './motion';
import { navigationLayers } from './navigation-layers';

export function initNavigation(signal: AbortSignal) {
  const header = document.querySelector<HTMLElement>('.site-header');
  const nav = document.querySelector<HTMLElement>('#site-nav');
  const toggle = document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
  const dropdown = document.querySelector<HTMLElement>('[data-nav-dropdown]');
  const backdrop = document.querySelector<HTMLElement>('[data-nav-backdrop]');
  const shell = header?.querySelector<HTMLElement>('.nav-shell');
  const tools = header?.querySelector<HTMLElement>('.nav-tools');
  if (!header || !nav || !toggle || !dropdown || !shell || !tools) return;
  const panels = [...header.querySelectorAll<HTMLElement>('[data-nav-panel]')];
  const triggers = [...header.querySelectorAll<HTMLButtonElement>('[data-nav-trigger]')];
  const main = document.createElement('div');
  main.className = 'nav-main-panel';
  main.hidden = true;
  main.inert = true;
  dropdown.prepend(main);
  const layers = navigationLayers(header, dropdown, main, panels, signal);
  const small = matchMedia('(max-width: 760px)');
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  const compact = () => small.matches || document.documentElement.dataset.compactNav === 'true';
  let current = '';
  let mobileOpen = false;
  let keyboardOwned = false;
  let focusFrame = 0;
  let focusRevision = 0;
  let focusCheck: ReturnType<typeof setTimeout> | undefined;
  let pointerInHeader = false;
  let pointerRelease: ReturnType<typeof setTimeout> | undefined;
  let linkClose: ReturnType<typeof setTimeout> | undefined;
  let delay: ReturnType<typeof setTimeout> | undefined;
  let hoverCandidate = '';
  const cancelDelay = () => {
    clearTimeout(delay);
    delay = undefined;
    hoverCandidate = '';
  };
  function focusAfterLayout(element: HTMLElement | undefined | null) {
    cancelAnimationFrame(focusFrame);
    const serial = ++focusRevision;
    focusFrame = requestAnimationFrame(() => {
      focusFrame = 0;
      if (!signal.aborted && serial === focusRevision) element?.focus({ preventScroll: true });
    });
  }
  function sync(immediate = false) {
    if (compact()) {
      if (nav!.parentElement !== main) main.append(nav!);
    } else if (nav!.parentElement !== shell) shell!.insertBefore(nav!, tools!);
    header!.toggleAttribute('data-panel-open', !!current);
    header!.toggleAttribute('data-navigation-open', !!current || mobileOpen);
    backdrop?.toggleAttribute('data-open', !!current || mobileOpen);
    nav!.classList.toggle('is-open', mobileOpen);
    nav!.inert = compact() && (!mobileOpen || !!current);
    toggle!.setAttribute('aria-expanded', String(mobileOpen));
    toggle!.setAttribute(
      'aria-label',
      localized(
        mobileOpen ? '关闭菜单' : '打开菜单',
        mobileOpen ? 'Close navigation' : 'Open navigation',
      ),
    );
    triggers.forEach((button) => {
      button.setAttribute('aria-expanded', String(button.dataset.navTrigger === current));
      button.parentElement?.toggleAttribute(
        'data-active-menu',
        button.dataset.navTrigger === current,
      );
    });
    const target = current
      ? panels.find((panel) => panel.dataset.navPanel === current)
      : mobileOpen && compact()
        ? main
        : undefined;
    layers.render(target, immediate);
  }
  function close(restore = false, immediate = false) {
    const previous = current;
    cancelDelay();
    current = '';
    mobileOpen = false;
    keyboardOwned = false;
    ++focusRevision;
    cancelAnimationFrame(focusFrame);
    focusFrame = 0;
    sync(immediate);
    if (restore) {
      if (compact()) toggle!.focus({ preventScroll: true });
      else
        triggers
          .find((button) => button.dataset.navTrigger === previous)
          ?.focus({ preventScroll: true });
    }
  }
  function open(id: string, focus = false, keyboard = false) {
    const preserveFocus = dropdown!.contains(document.activeElement);
    keyboardOwned = keyboard;
    cancelDelay();
    current = id;
    if (compact()) mobileOpen = true;
    sync();
    if (focus || preserveFocus)
      focusAfterLayout(
        panels.find((panel) => panel.dataset.navPanel === id)?.querySelector<HTMLElement>('a'),
      );
  }
  triggers.forEach((button) => {
    const id = button.dataset.navTrigger!;
    button.addEventListener(
      'pointermove',
      (event) => {
        if (
          compact() ||
          !hover.matches ||
          event.pointerType === 'touch' ||
          current === id ||
          hoverCandidate === id
        )
          return;
        cancelDelay();
        hoverCandidate = id;
        // Only actual movement opens a menu; a route swap under a stationary pointer does not.
        delay = setTimeout(() => open(id), 90);
      },
      { signal },
    );
    button.addEventListener(
      'pointerleave',
      () => {
        if (hoverCandidate === id) cancelDelay();
      },
      { signal },
    );
    button.addEventListener('click', (event) => open(id, true, event.detail === 0), { signal });
    button.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          open(id, true, true);
        }
      },
      { signal },
    );
  });
  toggle.addEventListener(
    'click',
    () => {
      if (mobileOpen) close();
      else {
        mobileOpen = true;
        sync();
        focusAfterLayout(triggers[0]);
      }
    },
    { signal },
  );
  panels.forEach((panel) =>
    panel.querySelector('[data-nav-back]')?.addEventListener(
      'click',
      () => {
        const previous = current;
        current = '';
        sync();
        focusAfterLayout(triggers.find((button) => button.dataset.navTrigger === previous));
      },
      { signal },
    ),
  );
  function leave() {
    if (compact() || !hover.matches) return;
    cancelDelay();
    delay = setTimeout(() => {
      if (!keyboardOwned) close(dropdown!.contains(document.activeElement));
    }, 160);
  }
  header.addEventListener(
    'pointerleave',
    (event) => {
      if (event.pointerType !== 'touch') leave();
    },
    { signal },
  );
  dropdown.addEventListener('pointerenter', cancelDelay, { signal });
  backdrop?.addEventListener('pointerenter', leave, { signal });
  header.addEventListener(
    'focusout',
    () => {
      clearTimeout(focusCheck);
      focusCheck = setTimeout(() => {
        if (
          !signal.aborted &&
          !focusFrame &&
          !pointerInHeader &&
          !header.contains(document.activeElement)
        )
          close();
      }, 0);
    },
    { signal },
  );
  header.querySelectorAll('a').forEach((link) =>
    link.addEventListener(
      'click',
      () => {
        cancelDelay();
        clearTimeout(linkClose);
        // Preserve WebKit default link activation before making the outgoing content inert.
        linkClose = setTimeout(() => close(), 0);
      },
      { signal },
    ),
  );
  document.addEventListener(
    'pointerdown',
    (event) => {
      pointerInHeader = event.target instanceof Node && header.contains(event.target);
      if ((current || mobileOpen) && event.target instanceof Node && !pointerInHeader)
        close(nav.contains(document.activeElement) || dropdown.contains(document.activeElement));
    },
    { signal },
  );
  const releasePointer = () => {
    clearTimeout(pointerRelease);
    pointerRelease = setTimeout(() => {
      pointerInHeader = false;
    }, 0);
  };
  document.addEventListener('pointerup', releasePointer, { signal });
  document.addEventListener('pointercancel', releasePointer, { signal });
  document.addEventListener(
    'keydown',
    (event) => {
      if (!current && !mobileOpen) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        close(true);
      }
      if (event.key === 'Tab') keyboardOwned = true;
      if (event.key === 'Tab' && compact()) {
        const content = layers.presented;
        const items = [...header.querySelectorAll<HTMLElement>('a,button')].filter(
          (el) =>
            !el.closest('[inert]') &&
            el.getClientRects().length &&
            getComputedStyle(el).visibility !== 'hidden',
        );
        const cycle = [
          ...items.filter((el) => content?.contains(el)),
          ...items.filter((el) => tools.contains(el)),
        ];
        if (event.shiftKey && document.activeElement === cycle[0]) {
          event.preventDefault();
          cycle.at(-1)?.focus();
        } else if (!event.shiftKey && document.activeElement === cycle.at(-1)) {
          event.preventDefault();
          cycle[0]?.focus();
        }
      }
    },
    { signal },
  );
  const reset = () =>
    close(nav.contains(document.activeElement) || dropdown.contains(document.activeElement), true);
  small.addEventListener('change', reset, { signal });
  document.addEventListener('site:viewport', reset, { signal });
  document.addEventListener(
    'site:motion',
    () => {
      if (!motionAllowed()) sync(true);
    },
    { signal },
  );
  window.addEventListener('resize', layers.measure, { signal, passive: true });
  window.visualViewport?.addEventListener('resize', layers.measure, { signal, passive: true });
  const syncScrolled = () => header.toggleAttribute('data-scrolled', window.scrollY > 10);
  window.addEventListener('scroll', syncScrolled, { signal, passive: true });
  syncScrolled();
  document.addEventListener('astro:before-preparation', () => close(false, true), { signal });
  signal.addEventListener(
    'abort',
    () => {
      cancelDelay();
      clearTimeout(focusCheck);
      clearTimeout(pointerRelease);
      clearTimeout(linkClose);
      cancelAnimationFrame(focusFrame);
      layers.dispose();
      // Leave original markup reusable if initialization is rerun on the same document.
      if (nav.parentElement === main) shell.insertBefore(nav, tools);
      main.remove();
    },
    { once: true },
  );
  header.setAttribute('data-nav-ready', '');
  sync(true);
}
