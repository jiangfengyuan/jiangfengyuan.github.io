import { pathForLocale } from '../i18n';
import { afterPageTransition, animate, motionAllowed } from './motion';

// A restored page or another translation is the same piece of work.
const seen = new Set<string>();
const originalTargets =
  '.section-heading,.project-card,.feature,.platform-card,.update-row,.club-visual,.metric,.qr-panel';

function entrance(element: HTMLElement, index: number, duration: number, delay: number) {
  // 长归档可能直接跳到旧文，文字原位显现，保留锚点和切换语言时的阅读位置。
  if (element.hasAttribute('data-update'))
    return animate(element, [{ opacity: 0.78 }, { opacity: 1 }], {
      duration: 240,
      delay,
      fill: 'backwards',
    });
  let start: Keyframe = { transform: 'translateY(10px)', opacity: 0.8 };
  let end: Keyframe = { transform: 'none', opacity: 1 };
  switch (element.dataset.scrollEffect) {
    case 'line':
      start = { transform: 'scaleX(.08)' };
      end = { transform: 'scaleX(1)' };
      break;
    case 'deal':
      start = { transform: `translateY(14px) rotate(${index % 2 ? 2 : -2}deg)`, opacity: 0.85 };
      break;
    case 'settle':
      start = {
        transform: getComputedStyle(element).getPropertyValue('--step-from').trim() || 'none',
        opacity: 0.75,
      };
      duration = 440;
      break;
  }
  return animate(element, [start, end], { duration, delay, fill: 'backwards' });
}

export function initScrollReveals(signal: AbortSignal) {
  if (!('IntersectionObserver' in window)) return;
  const route = pathForLocale(location.pathname, 'zh');
  const token = getComputedStyle(document.documentElement)
    .getPropertyValue('--motion-enter')
    .trim();
  const duration = parseFloat(token) * (token.endsWith('ms') ? 1 : 1000) || 380;
  const steps = new Map<HTMLElement, { key: string; group: Element | null; index: number }>();
  const groups = [...document.querySelectorAll<HTMLElement>('[data-scroll-sequence]')];
  const positions = new Map<Element | null, number>();
  const candidates = document.querySelectorAll<HTMLElement>(
    originalTargets + ',[data-scroll-step],.post-row',
  );
  for (const element of candidates) {
    const group = element.closest<HTMLElement>('[data-scroll-sequence]');
    const explicit =
      element.hasAttribute('data-scroll-step') ||
      (group?.dataset.scrollSequence === 'portfolio' &&
        element.matches('.project-card,.post-row,.update-row'));
    if (group ? !explicit : !element.matches(originalTargets)) continue;
    const index = positions.get(group) ?? 0;
    positions.set(group, index + 1);
    const id = group?.dataset.scrollKey || (group ? groups.indexOf(group) : 'page');
    const key = `${route}:${id}:${index}`;
    if (seen.has(key)) continue;
    // Text and media already on screen are visible from the first paint.
    // Brand ornamentation can opt in to a first-view entrance.
    // 已随共享主图进入的标线不再由观察器重复播放。
    const shared =
      document.documentElement.dataset.motion === 'project' &&
      element.closest('[data-shared-media]');
    if (
      shared ||
      (!group?.hasAttribute('data-scroll-onload') &&
        element.getBoundingClientRect().top < innerHeight)
    ) {
      seen.add(key);
    } else {
      steps.set(element, { key, group, index });
    }
  }
  if (!steps.size) return;
  // A brand's strokes or color bands belong to a single illustration. Some
  // deliberately bleed outside its clipping area and never intersect on their own.
  const subjects = new Map<Element, HTMLElement[]>();
  steps.forEach(({ group }, element) => {
    const subject = group?.hasAttribute('data-scroll-onload') ? group : element;
    const members = subjects.get(subject) ?? [];
    members.push(element);
    subjects.set(subject, members);
  });
  const active = new Set<Animation>();
  function show(subject: Element, batch: Map<Element | null, number>) {
    for (const element of subjects.get(subject) ?? []) {
      const step = steps.get(element)!;
      if (seen.has(step.key)) continue;
      seen.add(step.key);
      if (!motionAllowed()) continue;
      const order = batch.get(step.group) ?? 0;
      batch.set(step.group, order + 1);
      const animation = entrance(element, step.index, duration, Math.min(order * 60, 180));
      if (animation) {
        active.add(animation);
        animation.finished.catch(() => {}).finally(() => active.delete(animation));
      }
    }
    subjects.delete(subject);
  }
  const observer = new IntersectionObserver(
    (entries) => {
      if (signal.aborted || document.hidden) return;
      // Only stagger siblings entering the same viewport together. A phone may
      // encounter a single item at a time in the same section.
      const batch = new Map<Element | null, number>();
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        show(entry.target, batch);
      }
    },
    { threshold: 0.04 },
  );
  // 首屏插图一旦可见就显现，避免等待首个相交回调。屏外内容继续按需观察。
  const start = () => {
    if (signal.aborted || document.hidden) return;
    const batch = new Map<Element | null, number>();
    for (const subject of subjects.keys()) {
      if (subject.hasAttribute('data-scroll-onload')) {
        const bounds = subject.getBoundingClientRect();
        if (bounds.bottom > 0 && bounds.top < innerHeight && bounds.width > 0) {
          show(subject, batch);
          continue;
        }
      }
      observer.observe(subject);
    }
  };
  const cancel = () => active.forEach((animation) => animation.cancel());
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) {
        observer.disconnect();
        cancel();
      } else void afterPageTransition().then(start);
    },
    { signal },
  );
  signal.addEventListener(
    'abort',
    () => {
      observer.disconnect();
      cancel();
    },
    { once: true },
  );
  void afterPageTransition().then(start);
}
