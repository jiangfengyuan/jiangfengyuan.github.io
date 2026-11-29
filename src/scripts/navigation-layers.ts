import { animate, motionAllowed } from './motion';

// The navigation controller owns focus and open state. This renderer owns the
// visible layers and settles interruptions before starting a new animation.
export function navigationLayers(
  header: HTMLElement,
  dropdown: HTMLElement,
  main: HTMLElement,
  panels: HTMLElement[],
  signal: AbortSignal,
) {
  const layers = [main, ...panels];
  let presented: HTMLElement | undefined;
  let revision = 0;
  const animations = new Set<Animation>();
  const groups = (layer: HTMLElement) => [
    ...layer.querySelectorAll<HTMLElement>(
      layer === main ? '.nav-entry' : '.nav-column, .nav-back',
    ),
  ];
  const clearStyles = (layer: HTMLElement) => {
    layer.removeAttribute('data-retiring');
    [layer, ...groups(layer)].forEach((el) => {
      el.style.removeProperty('opacity');
      el.style.removeProperty('transform');
    });
  };
  function run(
    el: HTMLElement,
    frames: Keyframe[],
    options: KeyframeAnimationOptions,
    done: () => void,
    serial: number,
  ) {
    const animation = animate(el, frames, options);
    if (!animation) {
      done();
      return;
    }
    animations.add(animation);
    const finish = () => {
      animations.delete(animation);
      if (!signal.aborted && serial === revision) {
        animation.cancel();
        done();
      }
    };
    // External theme/language/reduced-motion cancellation also settles the final state.
    void animation.finished.then(finish, finish);
  }
  function measure() {
    header.style.setProperty('--nav-bottom', header.getBoundingClientRect().bottom + 'px');
    dropdown.style.height = presented
      ? (presented === main ? main.offsetHeight : presented.scrollHeight) + 'px'
      : '0px';
  }
  function render(target: HTMLElement | undefined, immediate = false) {
    if (target === presented && !immediate) {
      measure();
      return;
    }
    const snapshots = new Map<HTMLElement, { opacity: number; transform: string }>();
    layers
      .filter((layer) => !layer.hidden)
      .forEach((layer) => {
        [layer, ...groups(layer)].forEach((el) => {
          const style = getComputedStyle(el);
          snapshots.set(el, { opacity: Number(style.opacity), transform: style.transform });
        });
      });
    const serial = ++revision;
    animations.forEach((animation) => animation.cancel());
    animations.clear();
    presented = target;
    header.toggleAttribute('data-sheet-open', !!target);
    dropdown.inert = !target;
    if (target) {
      target.hidden = false;
      target.inert = false;
      target.removeAttribute('aria-hidden');
    }
    const instant = immediate || !motionAllowed();
    if (instant) {
      layers.forEach((layer) => {
        clearStyles(layer);
        layer.hidden = layer !== target;
        layer.inert = layer !== target;
        if (layer !== target) layer.setAttribute('aria-hidden', 'true');
      });
      const previous = dropdown.style.transition;
      dropdown.style.transition = 'none';
      measure();
      // Commit an immediate route/mode/reset state before restoring ordinary transitions.
      void dropdown.offsetHeight;
      dropdown.style.transition = previous;
      return;
    }
    const outgoing = layers.filter((layer) => !layer.hidden && layer !== target);
    outgoing.forEach((layer) => {
      layer.inert = true;
      layer.setAttribute('aria-hidden', 'true');
      layer.setAttribute('data-retiring', '');
      groups(layer).forEach((el) => {
        const snapshot = snapshots.get(el);
        if (snapshot) {
          el.style.opacity = String(snapshot.opacity);
          el.style.transform = snapshot.transform;
        }
      });
      const opacity = snapshots.get(layer)?.opacity ?? 1;
      layer.style.opacity = String(opacity);
      run(
        layer,
        [{ opacity }, { opacity: 0 }],
        { duration: 120, easing: 'ease-out', fill: 'forwards' },
        () => {
          layer.hidden = true;
          clearStyles(layer);
        },
        serial,
      );
    });
    if (target) {
      const parentOpacity = snapshots.get(target)?.opacity ?? 0;
      clearStyles(target);
      let column = 0;
      groups(target).forEach((el, index) => {
        const snapshot = snapshots.get(el);
        const opacity = snapshots.has(target) ? parentOpacity * (snapshot?.opacity ?? 1) : 0;
        const transform = snapshot?.transform ?? 'translateY(-6px)';
        const stagger =
          target === main ? index * 14 : el.classList.contains('nav-column') ? column++ * 28 : 0;
        run(
          el,
          [
            { opacity, transform },
            { opacity: 1, transform: 'none' },
          ],
          {
            duration: 300,
            delay: (outgoing.length ? 120 : 0) + stagger,
            easing: 'cubic-bezier(.22,.8,.25,1)',
            fill: 'both',
          },
          () => {
            el.style.removeProperty('opacity');
            el.style.removeProperty('transform');
          },
          serial,
        );
      });
    }
    measure();
  }
  function dispose() {
    ++revision;
    animations.forEach((animation) => animation.cancel());
    animations.clear();
    layers.forEach(clearStyles);
  }

  return {
    render,
    measure,
    dispose,
    get presented() {
      return presented;
    },
  };
}
