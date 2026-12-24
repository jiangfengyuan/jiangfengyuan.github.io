import { motionAllowed } from './motion';
import { initScrollReveals } from './scroll-reveals';
interface Segment {
  x: number;
  y: number;
  width: number;
  height: number;
}
export function initSpatial(signal: AbortSignal) {
  const root = document.documentElement;
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  // 字标和工具按钮宽度固定，五个栏目按根字号缩放。放大文字时提前启用折叠菜单。
  const navWidth = () => Math.max(760, 320 + 27 * parseFloat(getComputedStyle(root).fontSize));
  let compactAt = navWidth();
  let geometryFrame = 0;
  const set = (key: string, value: string) => {
    if (root.style.getPropertyValue(key) !== value) root.style.setProperty(key, value);
  };
  function geometry() {
    set('--usable-height', (window.visualViewport?.height || innerHeight) + 'px');
    set('--visual-top', (window.visualViewport?.offsetTop || 0) + 'px');
    const viewport = window as Window & { viewport?: { segments?: Segment[] } };
    const segments = viewport.viewport?.segments;
    let lane: Segment | undefined;
    // A seamless unfolded panel needs ordinary responsive layout. Reserve lanes only for physical gaps.
    if (segments && segments.length > 1) {
      const sorted = [...segments].sort((a, b) => a.x - b.x || a.y - b.y);
      const gap = sorted.some(
        (s, i) =>
          i &&
          (s.x > sorted[i - 1].x + sorted[i - 1].width + 1 ||
            s.y > sorted[i - 1].y + sorted[i - 1].height + 1),
      );
      if (gap) lane = [...segments].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    }
    if (root.hasAttribute('data-segmented') !== !!lane)
      root.toggleAttribute('data-segmented', !!lane);
    set('--segment-left', (lane?.x || 0) + 'px');
    set('--segment-width', (lane?.width || innerWidth) + 'px');
    set('--segment-top', (lane?.y || 0) + 'px');
    set('--segment-height', (lane?.height || innerHeight) + 'px');
    const compact = String((lane?.width || innerWidth) <= compactAt);
    if (root.dataset.compactNav !== compact) {
      root.dataset.compactNav = compact;
      document.dispatchEvent(new Event('site:viewport'));
    }
  }
  geometry();
  const queueGeometry = () => {
    if (!geometryFrame)
      geometryFrame = requestAnimationFrame(() => {
        geometryFrame = 0;
        geometry();
      });
  };
  addEventListener('resize', queueGeometry, { passive: true, signal });
  const sizeObserver = new ResizeObserver(() => {
    const width = navWidth();
    if (width === compactAt) return;
    compactAt = width;
    queueGeometry();
  });
  sizeObserver.observe(root);
  signal.addEventListener('abort', () => sizeObserver.disconnect());
  window.visualViewport?.addEventListener('resize', queueGeometry, { passive: true, signal });
  window.visualViewport?.addEventListener('scroll', queueGeometry, { passive: true, signal });
  signal.addEventListener('abort', () => cancelAnimationFrame(geometryFrame));
  const tilted = [...document.querySelectorAll<HTMLElement>('[data-tilt]')];
  const reset = (el: HTMLElement) => {
    el.style.removeProperty('--tilt-x');
    el.style.removeProperty('--tilt-y');
    el.style.removeProperty('--glow-x');
    el.style.removeProperty('--glow-y');
  };
  tilted.forEach((el) => {
    let frame = 0;
    let bounds: DOMRect | undefined;
    el.addEventListener(
      'pointerenter',
      () => {
        bounds = el.getBoundingClientRect();
      },
      { signal },
    );
    addEventListener(
      'resize',
      () => {
        bounds = undefined;
      },
      { passive: true, signal },
    );
    el.addEventListener(
      'pointermove',
      (e) => {
        if (!fine.matches || !motionAllowed() || e.pointerType === 'touch' || frame) return;
        frame = requestAnimationFrame(() => {
          frame = 0;
          const b = bounds || (bounds = el.getBoundingClientRect());
          const x = Math.max(0, Math.min(1, (e.clientX - b.left) / b.width));
          const y = Math.max(0, Math.min(1, (e.clientY - b.top) / b.height));
          el.style.setProperty('--tilt-x', 1 - y * 2 + 'deg');
          el.style.setProperty('--tilt-y', x * 2 - 1 + 'deg');
          el.style.setProperty('--glow-x', (x - 0.5) * 10 + 'px');
          el.style.setProperty('--glow-y', (y - 0.5) * 10 + 'px');
        });
      },
      { signal },
    );
    const leave = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      bounds = undefined;
      reset(el);
    };
    el.addEventListener('pointerleave', leave, { signal });
    el.addEventListener('pointercancel', leave, { signal });
    signal.addEventListener('abort', () => {
      cancelAnimationFrame(frame);
      reset(el);
    });
  });
  document.addEventListener('site:motion', () => tilted.forEach(reset), { signal });
  initScrollReveals(signal);
}
