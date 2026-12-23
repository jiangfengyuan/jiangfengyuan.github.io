import { localized } from './i18n';
import { panel } from './motion';
import { onPageLoad } from './page-lifecycle';

function init(signal: AbortSignal) {
  const content = document.querySelector<HTMLElement>('[data-article-content]');
  const progress = document.querySelector<HTMLElement>('[data-reading-progress]');
  const article = document.querySelector<HTMLElement>('.article-main');
  if (!content || !article) return;
  // Raw HTML imports may have headings not present in Astro's Markdown heading list.
  const headings = [...content.querySelectorAll<HTMLHeadingElement>('h2,h3')];
  const used = new Set<string>();
  headings.forEach((h, i) => {
    let id = h.id || 'section-' + (i + 1);
    if (used.has(id)) id += '-' + (i + 1);
    h.id = id;
    used.add(id);
  });
  const toc = document.querySelector<HTMLElement>('.toc');
  if (toc && headings.length) {
    toc.replaceChildren();
    headings.forEach((h) => {
      const li = document.createElement('li');
      li.className = h.tagName === 'H3' ? 'depth-3' : 'depth-2';
      const a = document.createElement('a');
      a.href = '#' + h.id;
      a.textContent =
        (h.textContent || '').length > 50 ? h.textContent!.slice(0, 50) + '…' : h.textContent;
      li.append(a);
      toc.append(li);
    });
    const aside = document.querySelector<HTMLElement>('[data-article-aside]');
    if (aside) aside.hidden = false;
  }
  const links = [...document.querySelectorAll<HTMLAnchorElement>('.toc a')];
  let pending = 0;
  let dirty = true;
  let offset = 0;
  let maxScroll = 0;
  let top = 0,
    height = 1,
    positions: number[] = [],
    currentIndex = -2;
  function update() {
    pending = 0;
    if (dirty && article) {
      // 图片在标题上方补齐时，只校正仍然对齐的锚点，不打断继续滚动的读者。
      const target = location.hash ? links.findIndex((link) => link.hash === location.hash) : -1;
      const aligned =
        target >= 0 &&
        maxScroll > 0 &&
        Math.abs(scrollY - Math.min(positions[target] - offset, maxScroll)) < 2;
      // 目录高亮和章节定位使用同一段留白，只在布局变化时测量。
      offset =
        parseFloat(
          getComputedStyle(headings[0] ?? article.closest('main') ?? article).scrollMarginTop,
        ) || 0;
      const box = article.getBoundingClientRect();
      top = box.top + scrollY;
      height = box.height;
      maxScroll = Math.max(0, document.documentElement.scrollHeight - innerHeight);
      positions = headings.map((h) => h.getBoundingClientRect().top + scrollY);
      dirty = false;
      if (aligned && Math.abs(scrollY - Math.min(positions[target] - offset, maxScroll)) >= 2)
        headings[target].scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    const ratio = Math.min(
      1,
      Math.max(0, (scrollY + offset - top) / Math.max(1, height - innerHeight + offset)),
    );
    if (progress) progress.style.transform = `scaleX(${ratio})`;
    let lo = 0,
      hi = positions.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (positions[mid] <= scrollY + offset + 1) lo = mid + 1;
      else hi = mid;
    }
    let index = headings.length ? Math.max(0, lo - 1) : -1;
    // 正文读完后页脚仍可能在屏外。只有文档确实到底，才处理无法滚到顶端的短章节。
    if (headings.length && ratio === 1 && scrollY >= maxScroll - 1) {
      const target = links.findIndex((link) => link.hash === location.hash);
      index =
        target >= 0 && positions[target] >= scrollY + offset - 1 ? target : headings.length - 1;
    }
    if (index !== currentIndex) {
      if (currentIndex >= 0) links[currentIndex]?.removeAttribute('aria-current');
      if (index >= 0) links[index]?.setAttribute('aria-current', 'true');
      currentIndex = index;
    }
  }
  function queue() {
    if (!pending) pending = requestAnimationFrame(update);
  }
  function invalidate() {
    dirty = true;
    queue();
  }
  addEventListener('scroll', queue, { passive: true, signal });
  // 同一屏能容下多个章末标题。站内路由只改历史条目时，不一定触发滚动。
  toc?.addEventListener('click', queue, { signal });
  addEventListener('hashchange', queue, { signal });
  addEventListener('popstate', queue, { signal });
  addEventListener('resize', invalidate, { passive: true, signal });
  const observer = new ResizeObserver(invalidate);
  observer.observe(article);
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(pending);
    observer.disconnect();
  });
  content
    .querySelectorAll('img')
    .forEach((i) => i.addEventListener('load', invalidate, { signal }));
  queue();
  const dialog = document.querySelector<HTMLDialogElement>('[data-lightbox]');
  const large = document.querySelector<HTMLImageElement>('[data-lightbox-image]');
  const caption = document.querySelector<HTMLElement>('[data-lightbox-caption]');
  let opener: HTMLImageElement | null = null;
  let closing = false;
  let closeAnimation: Animation | undefined;
  function close() {
    if (!dialog?.open || closing) return;
    closing = true;
    closeAnimation = panel(dialog, false, () => {
      if (closing) {
        dialog.close();
        closing = false;
      }
    });
  }
  dialog?.addEventListener(
    'cancel',
    (e) => {
      e.preventDefault();
      close();
    },
    { signal },
  );
  signal.addEventListener('abort', () => {
    closeAnimation?.cancel();
    dialog?.close();
  });
  content.querySelectorAll<HTMLImageElement>('img').forEach((img, i) => {
    if (!img.alt) img.alt = localized('文章配图 ' + (i + 1), 'Article image ' + (i + 1));
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    const label = () =>
      img.setAttribute('aria-label', localized('放大图片：', 'Enlarge image: ') + img.alt);
    label();
    function open(e: Event) {
      if (!dialog || !large || img.dataset.failed) return;
      e.preventDefault();
      opener = img;
      large.src = img.currentSrc || img.src;
      large.alt = img.alt;
      if (caption)
        caption.textContent =
          img.closest('figure')?.querySelector('figcaption')?.textContent || img.alt;
      closing = false;
      closeAnimation?.cancel();
      if (!dialog.open) dialog.showModal();
      panel(dialog, true);
    }
    img.addEventListener('click', open, { signal });
    img.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Enter' || e.key === ' ') open(e);
      },
      { signal },
    );
  });
  dialog?.querySelector('[data-lightbox-close]')?.addEventListener('click', close, { signal });
  dialog?.addEventListener(
    'click',
    (e) => {
      if (e.target === dialog) {
        const b = dialog.getBoundingClientRect();
        if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)
          close();
      }
    },
    { signal },
  );
  dialog?.addEventListener('close', () => opener?.focus(), { signal });
}

onPageLoad(init);
