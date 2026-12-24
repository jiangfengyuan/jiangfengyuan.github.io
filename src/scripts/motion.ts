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
  interruptPage();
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
          {
            opacity: 0.15,
            transform: row.hasAttribute('data-update') ? 'none' : 'translateY(8px)',
          },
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
  chapter?: string;
  readingNote?: { id: string; top: number };
  readingProgress?: number;
  swapped: boolean;
  layers: HTMLElement[];
  cover?: boolean;
  preview?: string;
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

// 首页与归档复用同一个标题。读到归档深处再返回时，避免从屏幕外拉回标题。
function nameNotesHeading(doc: Document, navigation: PageNavigation) {
  if (navigation.project?.key !== 'updates') return;
  const heading = doc.querySelector<HTMLElement>('[data-notes-heading]');
  if (!heading) return;
  if (doc === document) {
    const rect = heading.getBoundingClientRect();
    if (rect.bottom <= 0 || rect.top >= innerHeight) return;
  }
  heading.style.viewTransitionName = 'notes-heading';
  navigation.layers.push(heading);
  return heading;
}

function nameImage(doc: Document, navigation: PageNavigation, detail: boolean) {
  if (!navigation.project) return;
  const selector = projectSelector(navigation.project, detail ? 'shared-media' : 'shared-link');
  const image = doc.querySelector<HTMLImageElement>(selector + ' img');
  if (!image || image.hidden || image.dataset.failed) return;
  if (doc === document) {
    // 只复用已显示的站内预览。详情图在慢网下可以继续加载，不阻塞切页。
    if (!image.naturalWidth) return;
    if (image.currentSrc && new URL(image.currentSrc).origin === location.origin)
      navigation.preview = image.currentSrc;
  } else if (navigation.preview && !image.naturalWidth) {
    image.style.backgroundImage = `url(${JSON.stringify(navigation.preview)})`;
    // Firefox 在等待原图时也会绘制替代文字，避免它覆盖已显示的预览。
    image.style.color = 'transparent';
    const clear = () => {
      image.style.removeProperty('background-image');
      image.style.removeProperty('color');
      image.removeEventListener('load', clear);
      image.removeEventListener('error', clear);
    };
    image.addEventListener('load', clear);
    image.addEventListener('error', clear);
  }
  const name = (el: HTMLElement, value: string) => {
    el.style.viewTransitionName = value;
    navigation.layers.push(el);
  };
  name(image, 'project-visual');
  // 手机和底板分别取景。仅在能裁切子组的浏览器里单独移动纸页。
  const board = image.closest<HTMLElement>('.cover-art, .art-flash, .product-visual');
  if (board) {
    name(board, 'project-board');
    // 两页都在页首时，标题也沿同一路径移动，避免两个「Flash」交叠。
    if (
      pathForLocale(navigation.project.listing, 'zh') === '/' &&
      scrollY === 0 &&
      !navigation.returnScroll
    ) {
      const title = doc.querySelector<HTMLElement>('.cover-copy h1, .product-copy h1');
      if (title) name(title, 'project-title');
    }
    if (board.classList.contains('cover-art')) {
      navigation.cover = true;
      if (CSS.supports('view-transition-group: contain')) {
        board.querySelectorAll<HTMLElement>('.cover-leaf').forEach((leaf) => {
          name(leaf, leaf.classList.contains('cover-leaf-front') ? 'sheet-front' : 'sheet-back');
        });
      }
    }
  }
  return image;
}

function clearPageVisual(navigation: PageNavigation, skip = false) {
  if (skip && navigation.transition) {
    // Skipping before the snapshots are ready rejects the native ready promise.
    navigation.transition.ready.catch(() => {});
    navigation.transition.skipTransition();
  }
  navigation.layers.forEach((layer) => layer.style.removeProperty('view-transition-name'));
  navigation.layers.length = 0;
  navigation.transition = undefined;
  if (pageNavigation === navigation && document.documentElement.dataset.motion !== 'theme') {
    delete document.documentElement.dataset.motion;
    delete document.documentElement.dataset.direction;
    delete document.documentElement.dataset.paper;
  }
}

const pageMotionAvailable = () =>
  !document.hidden && !reduce.matches && typeof document.startViewTransition === 'function';

// 两种语言的单条摘要高度不同。记录顶栏下正在读的那一条，避免长归档累积偏差。
function currentNote() {
  const rows = document.querySelectorAll<HTMLElement>('[data-update]:not([hidden])');
  if (!rows.length) return;
  const line = parseFloat(getComputedStyle(rows[0]).scrollMarginTop);
  for (const row of rows) {
    const { top, bottom } = row.getBoundingClientRect();
    if (top > line + 1) break;
    if (bottom > line + 1) return { id: row.id, top };
  }
}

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
  // 从产品页进入长归档时，先定位旧文再取转场快照。避免 WebKit 在换页途中
  // 中断跨越几十条动态的平滑滚动。后退和前进依旧交给历史记录恢复。
  const noteLink =
    !traversing && !language && !!event.to.hash && pathForLocale(to, 'zh') === '/updates/';
  let chapter = noteLink ? event.to.hash.slice(1) : undefined;
  // 读者仍停在刚点过的章节时，优先对齐译文标题。已继续阅读时沿用进度。
  if (language && !traversing && event.from.hash) {
    const target = document.querySelector<HTMLElement>(
      '.article-content :target, .update-row:target',
    );
    if (target) {
      const remaining = document.documentElement.scrollHeight - innerHeight - scrollY;
      const distance =
        target.getBoundingClientRect().top - parseFloat(getComputedStyle(target).scrollMarginTop);
      if (Math.abs(Math.min(distance, remaining)) < 2) chapter = target.id;
    }
  }
  const navigation: PageNavigation = {
    signal: event.signal,
    project,
    returning,
    returnScroll:
      returning && typeof history.state?.scrollY === 'number' ? history.state.scrollY : undefined,
    recordOrigin,
    language,
    chapter,
    readingNote: language && !traversing && !chapter ? currentNote() : undefined,
    swapped: false,
    layers: [],
    readingProgress: noteLink
      ? 0
      : language && !traversing
        ? scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)
        : undefined,
  };
  pageNavigation = navigation;
  if (pageMotionAvailable()) {
    document.documentElement.dataset.direction = event.direction;
    if (language) document.documentElement.dataset.motion = 'language';
    else if (nameNotesHeading(document, navigation))
      document.documentElement.dataset.motion = 'notes';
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
  else if (navigation.layers.length && nameNotesHeading(event.newDocument, navigation))
    root.dataset.motion = 'notes';
  else if (
    navigation.layers.length &&
    nameImage(event.newDocument, navigation, !navigation.returning)
  ) {
    root.dataset.motion = 'project';
    if (navigation.cover) root.dataset.paper = navigation.returning ? 'in' : 'out';
    else if (navigation.project?.key === 'flash')
      root.dataset.paper = navigation.returning ? 'crop' : 'expand';
  }
  navigation.transition = event.viewTransition;
  event.viewTransition.finished.then(
    () => clearPageVisual(navigation),
    () => clearPageVisual(navigation),
  );
});

function restoreReadingProgress(ratio: number, { chapter, readingNote }: PageNavigation) {
  const heading = chapter && document.getElementById(chapter);
  if (heading) {
    heading.scrollIntoView({ block: 'start', behavior: 'instant' });
    return;
  }
  const note = readingNote && document.getElementById(readingNote.id);
  if (readingNote && note && !note.hidden) {
    const top = scrollY + note.getBoundingClientRect().top - readingNote.top;
    window.scrollTo({ top, left: 0, behavior: 'instant' });
    return;
  }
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
      if (!navigation.signal.aborted) restoreReadingProgress(ratio, navigation);
    });
});
document.addEventListener('astro:page-load', () => {
  const navigation = pageNavigation;
  if (!navigation?.swapped) return;
  navigating = false;
  queueMicrotask(() => {
    if (navigation.signal.aborted || pageNavigation !== navigation) return;
    if (navigation.readingProgress !== undefined) {
      restoreReadingProgress(navigation.readingProgress, navigation);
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
