import type {
  TransitionBeforePreparationEvent,
  TransitionBeforeSwapEvent,
} from 'astro:transitions/client';

import { pathForLocale } from '../i18n';

const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const running = new Set<Animation>();
let view: ViewTransition | undefined;
let revision = 0;
let navigating = false;
let named: HTMLElement[] = [];
let pendingUpdate: (() => void) | undefined;
export const motionAllowed = () =>
  !reduce.matches &&
  !document.hidden &&
  !navigating &&
  typeof Element.prototype.animate === 'function';
export function animate(el: Element, frames: Keyframe[], options: KeyframeAnimationOptions = {}) {
  if (!motionAllowed()) return undefined;
  const a = el.animate(frames, {
    duration: 320,
    easing: 'cubic-bezier(.22,.61,.21,1)',
    ...options,
  });
  running.add(a);
  a.finished.catch(() => {}).finally(() => running.delete(a));
  return a;
}
function cancel() {
  const pending = pendingUpdate;
  pendingUpdate = undefined;
  pending?.();
  revision++;
  view?.skipTransition();
  view = undefined;
  running.forEach((a) => a.cancel());
  running.clear();
  named.forEach((el) => el.style.removeProperty('view-transition-name'));
  named = [];
  document.documentElement.classList.remove('theme-fade');
  delete document.documentElement.dataset.motion;
}
reduce.addEventListener('change', () => {
  if (reduce.matches) cancel();
  document.dispatchEvent(new Event('site:motion'));
});
export function changeView(kind: 'theme', update: () => void, origin?: HTMLElement) {
  cancel();
  const serial = revision;
  const root = document.documentElement;
  const fallback = () => {
    root.classList.add('theme-fade');
    update();
    setTimeout(() => {
      if (serial === revision) root.classList.remove('theme-fade');
    }, 200);
  };
  if (!motionAllowed()) {
    update();
    return;
  }
  if (!document.startViewTransition) {
    fallback();
    return;
  }
  root.dataset.motion = kind;
  named = [...document.querySelectorAll<HTMLElement>('#main-content,.site-header')];
  named.forEach((el) => (el.style.viewTransitionName = 'none'));
  const rect = origin?.getBoundingClientRect();
  const x = rect ? rect.left + rect.width / 2 : innerWidth / 2;
  const y = rect ? rect.top + rect.height / 2 : innerHeight / 2;
  try {
    pendingUpdate = update;
    const current = document.startViewTransition(() => {
      if (serial === revision) {
        pendingUpdate = undefined;
        update();
      }
    });
    view = current;
    current.ready
      .then(() => {
        if (serial !== revision || !motionAllowed()) return;
        if (kind === 'theme') {
          const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
          animate(
            root,
            [
              { clipPath: `circle(0px at ${x}px ${y}px)` },
              { clipPath: `circle(${radius}px at ${x}px ${y}px)` },
            ],
            { duration: 480, pseudoElement: '::view-transition-new(root)' },
          );
        }
      })
      .catch(() => {});
    current.finished
      .catch(() => {})
      .finally(() => {
        if (serial === revision) cancel();
      });
  } catch {
    cancel();
    fallback();
  }
}
export function panel(el: HTMLElement, open: boolean, complete: () => void = () => {}) {
  el.getAnimations().forEach((a) => {
    if (running.has(a)) a.cancel();
  });
  const a = animate(
    el,
    open
      ? [
          { opacity: 0, transform: 'translateY(-8px) scale(.98)' },
          { opacity: 1, transform: 'none' },
        ]
      : [
          { opacity: 1, transform: 'none' },
          { opacity: 0, transform: 'translateY(-6px) scale(.98)' },
        ],
    { duration: 240 },
  );
  if (a) a.finished.catch(() => {}).then(complete);
  else complete();
  return a;
}
export function animateResults(rows: HTMLElement[]) {
  rows
    .filter((row) => !row.hidden && row.getBoundingClientRect().top < innerHeight)
    .slice(0, 6)
    .forEach((row, i) => {
      row.getAnimations().forEach((a) => a.cancel());
      animate(
        row,
        [
          { opacity: 0.15, transform: 'translateY(8px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 280, delay: i * 24 },
      );
    });
}
// The detail entry remembers exactly which card or CTA opened it. On popstate the
// browser has already selected the destination entry, so retain the displayed
// entry's origin separately until Astro swaps the DOM.
interface ProjectOrigin {
  listing: string;
  detail: string;
  key: string;
  trigger: boolean;
}
interface PageNavigation {
  signal: AbortSignal;
  project?: ProjectOrigin;
  recordOrigin: boolean;
  returning: boolean;
  returnScroll?: number;
  language: boolean;
  readingProgress?: number;
  swapped: boolean;
  images: HTMLElement[];
  transition?: ViewTransition;
}

function entryOrigin(): ProjectOrigin | undefined {
  const value = history.state?.portfolioProjectOrigin;
  if (
    value &&
    typeof value.listing === 'string' &&
    typeof value.detail === 'string' &&
    typeof value.key === 'string' &&
    typeof value.trigger === 'boolean'
  )
    return value;
}

let displayedOrigin = entryOrigin();
let pageNavigation: PageNavigation | undefined;
export function afterPageTransition(): Promise<void> {
  return (
    pageNavigation?.transition?.finished.then(
      () => {},
      () => {},
    ) ?? Promise.resolve()
  );
}

function projectSelector(
  project: ProjectOrigin,
  attr: 'shared-link' | 'shared-media' | 'shared-trigger',
) {
  return `[data-${attr}="${CSS.escape(project.key)}"]`;
}

function nameImage(doc: Document, navigation: PageNavigation, detail: boolean) {
  if (!navigation.project) return;
  const selector = projectSelector(navigation.project, detail ? 'shared-media' : 'shared-link');
  const image = doc.querySelector<HTMLElement>(selector + ' img');
  if (image) {
    image.style.viewTransitionName = 'project-visual';
    navigation.images.push(image);
  }
  return image;
}

function clearPageVisual(navigation: PageNavigation, skip = false) {
  if (skip && navigation.transition) {
    // Skipping before the snapshots are ready rejects the native ready promise.
    navigation.transition.ready.catch(() => {});
    navigation.transition.skipTransition();
  }
  navigation.images.forEach((image) => image.style.removeProperty('view-transition-name'));
  navigation.images.length = 0;
  navigation.transition = undefined;
  if (pageNavigation === navigation && document.documentElement.dataset.motion !== 'theme') {
    delete document.documentElement.dataset.motion;
    delete document.documentElement.dataset.direction;
  }
}

const pageMotionAvailable = () =>
  !document.hidden && !reduce.matches && typeof document.startViewTransition === 'function';

function interruptPage() {
  if (pageNavigation) clearPageVisual(pageNavigation, true);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) interruptPage();
});
reduce.addEventListener('change', () => {
  if (reduce.matches) interruptPage();
});

document.addEventListener('astro:before-preparation', (e) => {
  const event = e as TransitionBeforePreparationEvent;
  interruptPage();
  cancel();
  navigating = true;
  const from = event.from.pathname;
  const to = event.to.pathname;
  const clicked = event.sourceElement?.closest<HTMLElement>(
    '[data-shared-link], [data-shared-trigger]',
  );
  const key = clicked?.dataset.sharedLink ?? clicked?.dataset.sharedTrigger;
  const traversing = event.navigationType === 'traverse';
  // Language history has no source element. Match translated versions of the
  // same route without mistaking, for example, /ar/dhgt/ → /en/projects/ for it.
  const language =
    !!event.sourceElement?.closest('[data-lang-link], [data-lang-hint-link]') ||
    (from !== to && pathForLocale(from, 'zh') === pathForLocale(to, 'zh'));
  const recordOrigin = !!key && !traversing && !language;
  const returning =
    traversing && displayedOrigin?.detail === from && displayedOrigin.listing === to;
  let project: ProjectOrigin | undefined;
  if (recordOrigin && key) {
    project = { listing: from, detail: to, key, trigger: !!clicked?.dataset.sharedTrigger };
  } else if (!language && returning) {
    project = displayedOrigin;
  } else if (!language && traversing) {
    const target = entryOrigin();
    if (target?.listing === from && target.detail === to) project = target;
  }
  const navigation: PageNavigation = {
    signal: event.signal,
    project,
    returning,
    returnScroll:
      returning && typeof history.state?.scrollY === 'number' ? history.state.scrollY : undefined,
    recordOrigin,
    language,
    swapped: false,
    images: [],
    readingProgress:
      language && !traversing
        ? scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)
        : undefined,
  };
  pageNavigation = navigation;
  if (pageMotionAvailable()) {
    document.documentElement.dataset.direction = event.direction;
    if (language) document.documentElement.dataset.motion = 'language';
    else if (nameImage(document, navigation, returning))
      document.documentElement.dataset.motion = 'project';
  }
  event.signal.addEventListener(
    'abort',
    () => {
      clearPageVisual(navigation, true);
      if (pageNavigation === navigation) navigating = false;
    },
    { once: true },
  );
});

document.addEventListener('astro:before-swap', (e) => {
  const event = e as TransitionBeforeSwapEvent;
  const navigation = pageNavigation;
  if (!navigation || navigation.signal !== event.signal) return;
  const root = event.newDocument.documentElement;
  if (navigation.readingProgress !== undefined) root.style.scrollBehavior = 'auto';
  if (!pageMotionAvailable()) {
    event.viewTransition.ready.catch(() => {});
    event.viewTransition.skipTransition();
    clearPageVisual(navigation);
    return;
  }
  root.dataset.direction = event.direction;
  if (navigation.language) root.dataset.motion = 'language';
  else if (
    navigation.images.length &&
    nameImage(event.newDocument, navigation, !navigation.returning)
  ) {
    root.dataset.motion = 'project';
  }
  navigation.transition = event.viewTransition;
  event.viewTransition.finished.then(
    () => clearPageVisual(navigation),
    () => clearPageVisual(navigation),
  );
});

function restoreReadingProgress(ratio: number) {
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - innerHeight);
  window.scrollTo({ top: ratio * maxScroll, left: 0, behavior: 'instant' });
}
document.addEventListener('astro:after-swap', () => {
  const navigation = pageNavigation;
  if (!navigation || navigation.signal.aborted) return;
  navigation.swapped = true;
  if (navigation.recordOrigin && history.state) {
    history.replaceState({ ...history.state, portfolioProjectOrigin: navigation.project }, '');
  }
  displayedOrigin = entryOrigin();
  const ratio = navigation.readingProgress;
  if (ratio !== undefined)
    queueMicrotask(() => {
      if (!navigation.signal.aborted) restoreReadingProgress(ratio);
    });
});
document.addEventListener('astro:page-load', () => {
  const navigation = pageNavigation;
  if (!navigation?.swapped) return;
  navigating = false;
  queueMicrotask(() => {
    if (navigation.signal.aborted || pageNavigation !== navigation) return;
    if (navigation.readingProgress !== undefined) {
      restoreReadingProgress(navigation.readingProgress);
      document.documentElement.style.removeProperty('scroll-behavior');
    }
    if (navigation.returning && navigation.project) {
      const attr = navigation.project.trigger ? 'shared-trigger' : 'shared-link';
      // Astro first restores scroll on the static markup. A rehydrated header
      // or language hint can change the maximum height, especially on mobile.
      if (navigation.returnScroll !== undefined && scrollY !== navigation.returnScroll) {
        window.scrollTo({ top: navigation.returnScroll, behavior: 'instant' });
      }
      // Give the actual originating link focus without moving the page again.
      document
        .querySelector<HTMLElement>(projectSelector(navigation.project, attr))
        ?.focus({ preventScroll: true });
    }
  });
});
