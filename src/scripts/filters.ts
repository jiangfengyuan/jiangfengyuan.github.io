import { localized } from './i18n';
import { animate, animateResults } from './motion';
import { onPageLoad } from './page-lifecycle';

// 地址中的标签可能来自另一种语言。保留原始参数，在目标页选中对应主题。
const topics = [
  ['新闻', 'News'],
  ['新加坡大奖赛', 'Singapore Grand Prix'],
  ['赛事', 'Race'],
  ['赛车', 'Motorsport'],
  ['F1周报', 'F1 Weekly'],
];

function init(signal: AbortSignal) {
  const blog = document.querySelector<HTMLElement>('[data-blog-filter]');
  const update = document.querySelector<HTMLElement>('[data-update-filter]');
  if (blog) setup(blog, 'blog', signal);
  if (update) setup(update, 'update', signal);
}

function setup(root: HTMLElement, kind: 'blog' | 'update', signal: AbortSignal) {
  const rows = [
    ...root.querySelectorAll<HTMLElement>(kind === 'blog' ? '[data-post]' : '[data-update]'),
  ];
  const input = root.querySelector<HTMLInputElement>('[data-search-input]');
  const buttons = [
    ...root.querySelectorAll<HTMLButtonElement>(
      kind === 'blog' ? '[data-filter-tag]' : '[data-filter-project]',
    ),
  ];
  const status = root.querySelector<HTMLElement>('[data-result-count]');
  const related = root.querySelectorAll<HTMLElement>('[data-archive-project]');
  const empty = root.querySelector<HTMLElement>('[data-filter-empty]');
  let selected = 'all';
  let previousCount = -1;
  const tagSets = rows.map((row) => new Set<string>(JSON.parse(row.dataset.tags || '[]')));
  const chips = root.querySelector<HTMLElement>('.filter-chips');
  const indicator = document.createElement('span');
  indicator.className = 'filter-indicator';
  indicator.setAttribute('aria-hidden', 'true');
  chips?.prepend(indicator);
  let active: HTMLButtonElement | undefined;
  function moveIndicator(effect = false) {
    if (!active || !chips) return;
    indicator.getAnimations().forEach((a) => a.cancel());
    Object.assign(indicator.style, {
      width: active.offsetWidth + 'px',
      height: active.offsetHeight + 'px',
      left: active.offsetLeft + 'px',
      top: active.offsetTop + 'px',
    });
    // 跨行切换也只在落点轻按，不掠过其他标签。
    if (effect)
      animate(indicator, [{ transform: 'scale(.94)' }, { transform: 'none' }], { duration: 180 });
  }
  const observer = new ResizeObserver(() => moveIndicator());
  if (chips) observer.observe(chips);
  signal.addEventListener('abort', () => {
    observer.disconnect();
    indicator.remove();
  });
  function run(write = false, pointerSelection = false) {
    const q = (input?.value || '').trim().toLocaleLowerCase();
    const returnToStart = write && kind === 'update' && root.getBoundingClientRect().top < 0;
    let count = 0;
    rows.forEach((row, i) => {
      const match =
        kind === 'blog'
          ? (!q || (row.dataset.search || '').includes(q)) &&
            (selected === 'all' || tagSets[i].has(selected))
          : selected === 'all' || row.dataset.project === selected;
      row.hidden = !match;
      if (match) count++;
    });
    buttons.forEach((b) =>
      b.setAttribute(
        'aria-pressed',
        String((b.dataset.filterTag || b.dataset.filterProject) === selected),
      ),
    );
    related.forEach((link) => (link.hidden = link.dataset.archiveProject !== selected));
    if (status)
      status.textContent = localized(
        `${count} ${kind === 'blog' ? '篇文章' : '条记录'}`,
        `${count} ${kind === 'blog' ? 'article' : 'update'}${count === 1 ? '' : 's'}`,
      );
    if (empty) {
      empty.hidden = count !== 0;
      if (pointerSelection && count === 0 && previousCount !== 0)
        animate(
          empty,
          [
            { opacity: 0, transform: 'translateY(6px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 180 },
        );
    }
    previousCount = count;
    const pressed = buttons.find((b) => b.getAttribute('aria-pressed') === 'true');
    if (pressed !== active) {
      active = pressed;
      moveIndicator(pointerSelection);
    }
    if (returnToStart) root.scrollIntoView({ block: 'start', behavior: 'instant' });
    if (pointerSelection) animateResults(rows);
    if (write) {
      const url = new URL(location.href);
      const key = kind === 'blog' ? 'tag' : 'project';
      if (selected === 'all') url.searchParams.delete(key);
      else url.searchParams.set(key, selected);
      if (kind === 'update' && rows.some((row) => row.hidden && row.id === url.hash.slice(1)))
        url.hash = '';
      if (q) url.searchParams.set('q', input!.value);
      else url.searchParams.delete('q');
      history.replaceState(history.state, '', url);
    }
  }
  function read() {
    const params = new URLSearchParams(location.search);
    const candidate = params.get(kind === 'blog' ? 'tag' : 'project') || 'all';
    const aliases = kind === 'blog' && topics.find((topic) => topic.includes(candidate));
    const values = buttons.map((b) => b.dataset.filterTag || b.dataset.filterProject || '');
    selected = values.includes(candidate)
      ? candidate
      : (aliases && aliases.find((value) => values.includes(value))) || 'all';
    if (input) input.value = params.get('q') || '';
    // 旧链接中的锚点优先。即使网址同时带着另一个项目的筛选，也能读到原文。
    const target = kind === 'update' && rows.find((row) => row.id === location.hash.slice(1));
    if (target && selected !== 'all' && target.dataset.project !== selected) {
      selected = target.dataset.project || 'all';
      run(true);
    } else run();
  }
  buttons.forEach((b) =>
    b.addEventListener(
      'click',
      (event) => {
        const next = b.dataset.filterTag || b.dataset.filterProject || 'all';
        if (next === selected) return;
        selected = next;
        run(true, event.detail > 0);
      },
      { signal },
    ),
  );
  input?.addEventListener('input', () => run(true), { signal });
  window.addEventListener('popstate', read, { signal });
  if (kind === 'update') window.addEventListener('hashchange', read, { signal });
  read();
}
onPageLoad(init);
