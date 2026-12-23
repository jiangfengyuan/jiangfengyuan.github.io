// 首屏不等图片和外部资源。后续页面由 ClientRouter 接手，每个页面只绑定一次。
export function onPageLoad(init: (signal: AbortSignal) => void) {
  let active: AbortController | undefined;
  const start = () => {
    if (active && !active.signal.aborted) return;
    active = new AbortController();
    init(active.signal);
  };
  document.addEventListener('DOMContentLoaded', start, { once: true });
  document.addEventListener('astro:before-swap', () => active?.abort());
  document.addEventListener('astro:page-load', start);
}
