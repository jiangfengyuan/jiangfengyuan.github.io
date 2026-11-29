import type {
  TransitionBeforePreparationEvent,
  TransitionBeforeSwapEvent,
} from 'astro:transitions/client';

const isArticle = (pathname: string) => /^\/(en\/)?blog\/[^/]+\/?$/.test(pathname);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Load the full article choreography on demand, whether the link is on the
// home page, in the journal, or on a club page. The HTML can load in parallel.
document.addEventListener('astro:before-preparation', (e) => {
  const event = e as TransitionBeforePreparationEvent;
  const link = event.sourceElement?.closest('[data-article-link]');
  if (
    !link ||
    !isArticle(event.to.pathname) ||
    reducedMotion.matches ||
    document.hidden ||
    typeof Element.prototype.animate !== 'function' ||
    typeof document.startViewTransition !== 'function'
  )
    return;
  const load = event.loader;
  event.loader = async () => {
    const entrance = import('./article-open')
      .then(({ prepareArticle }) => {
        if (!event.signal.aborted && !document.hidden && !reducedMotion.matches) {
          return prepareArticle(event, link);
        }
      })
      .catch(() => {});
    await Promise.all([load(), entrance]);
  };
});

document.addEventListener('astro:before-swap', (e) => {
  const event = e as TransitionBeforeSwapEvent;
  if (
    isArticle(event.from.pathname) &&
    !isArticle(event.to.pathname) &&
    !event.newDocument.documentElement.dataset.motion &&
    !reducedMotion.matches &&
    !document.hidden &&
    typeof document.startViewTransition === 'function'
  ) {
    event.newDocument.documentElement.dataset.motion = 'article-back';
  }
});
