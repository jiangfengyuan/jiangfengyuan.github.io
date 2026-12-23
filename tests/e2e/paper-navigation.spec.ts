import { expect, test } from '@playwright/test';
import type { TransitionBeforeSwapEvent } from 'astro:transitions/client';
import { openLocalStory } from './dhgt-fixtures';

test.use({ locale: 'zh-CN' });

const layers = '[style*="view-transition-name: project-"],[style*="view-transition-name: sheet-"]';

test('the cover sheets travel in both directions alongside the shared phone', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const log: string[][] = [];
    Object.assign(window, { paperLog: log });
    document.addEventListener('astro:before-swap', (event) => {
      const { viewTransition } = event as TransitionBeforeSwapEvent;
      void viewTransition.ready.then(
        () => {
          const root = document.documentElement;
          const dir = root.dataset.paper;
          const phase = dir === 'out' ? 'old' : 'new';
          const paper = getComputedStyle(root, `::view-transition-${phase}(project-board)`);
          const nav = getComputedStyle(root, '::view-transition-old(site-navigation)');
          const title = getComputedStyle(root, '::view-transition-group(project-title)');
          log.push([
            dir ?? '',
            paper.animationName,
            paper.animationDuration,
            nav.opacity,
            title.animationDuration,
          ]);
        },
        () => {},
      );
    });
  });
  const log = () => page.evaluate(() => (window as unknown as { paperLog: string[][] }).paperLog);
  const effect = await page.evaluate(() =>
    CSS.supports('view-transition-group: contain') ? 'paper-fade' : 'paper-stack',
  );
  const link = page.locator('.cover-art');
  await link.focus();
  await page.keyboard.press('Enter');
  await expect.poll(log).toEqual([['out', effect, '0.7s', '0', '0.48s']]);
  await expect(page.locator('html')).not.toHaveAttribute('data-paper');
  await page.goBack();
  await expect.poll(async () => (await log())[1]).toEqual(['in', effect, '0.7s', '0', '0.48s']);
  await expect(link).toBeFocused();
  await expect(page.locator(layers)).toHaveCount(0);
});

test('the cropped game preview opens and returns using only the full frame', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projects/');
  const link = page.locator('[data-shared-link="republica"]');
  await link.scrollIntoViewIfNeeded();
  await link.locator('img').evaluate((image: HTMLImageElement) => image.decode());
  await page.evaluate(() => {
    const frames: string[][] = [];
    Object.assign(window, { gameFrames: frames });
    document.addEventListener('astro:before-swap', (event) => {
      const { viewTransition } = event as TransitionBeforeSwapEvent;
      void viewTransition.ready.then(
        () => {
          const root = document.documentElement;
          const old = getComputedStyle(root, '::view-transition-old(project-visual)');
          const next = getComputedStyle(root, '::view-transition-new(project-visual)');
          frames.push([old.opacity, next.opacity, old.objectFit, next.objectFit]);
        },
        () => {},
      );
    });
  });
  const frames = () =>
    page.evaluate(() => (window as unknown as { gameFrames: string[][] }).gameFrames);
  await link.click();
  await expect.poll(frames).toEqual([['0', '1', 'cover', 'cover']]);
  await expect(page.locator(layers)).toHaveCount(0);
  await page.goBack();
  await expect.poll(async () => (await frames())[1]).toEqual(['1', '0', 'cover', 'cover']);
  await expect(link).toBeFocused();
});

test('a theme action can interrupt the paper without stranding the project image', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  await page.locator('.cover-primary').click();
  await expect(page.locator('html')).toHaveAttribute('data-paper', 'out');
  await page.locator('[data-theme-toggle]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).not.toHaveAttribute('data-paper');
  await expect(page.locator(layers)).toHaveCount(0);
  await expect(page.locator('.phone img')).toBeVisible();
  await page.goBack();
  await expect(page.locator('.cover-primary')).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('a pending detail image keeps its decoded cover preview without delaying navigation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const preview = await page
    .locator('.cover-device img')
    .evaluate((img: HTMLImageElement) => img.currentSrc);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/assets/flash/home.webp', async (route) => {
    await gate;
    await route.continue();
  });
  try {
    await page.locator('.cover-primary').click();
    const phone = page.locator('.phone img');
    await expect(phone).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute('data-paper');
    await expect(page.locator('.product-copy .primary')).toBeEnabled();
    expect(await phone.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(0);
    expect(await phone.evaluate((img) => getComputedStyle(img).backgroundImage)).toContain(preview);
    const height = await phone.evaluate((img) => img.clientHeight);
    release();
    await expect
      .poll(() => phone.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await expect(phone).toHaveCSS('background-image', 'none');
    expect(await phone.evaluate((img) => img.clientHeight)).toBe(height);
  } finally {
    release();
  }
});

test('a missing thumbnail has a readable, unclipped fallback and keeps its link', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.route('**/assets/flash/home.webp', (route) => route.abort());
  await page.goto('/en/projects/');
  const note = page.locator('.art-flash .image-error');
  await expect(note).toContainText('Image unavailable');
  await expect
    .poll(() =>
      note.evaluate((el) => {
        const box = el.getBoundingClientRect();
        const frame = el.parentElement!.getBoundingClientRect();
        const top = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
        return box.top >= frame.top && box.bottom <= frame.bottom && top === el;
      }),
    )
    .toBe(true);
  await note.click();
  await expect(page).toHaveURL('/en/flash/');
  await expect(page.locator('.product-visual .image-error')).toBeVisible();
  await expect(page.locator('.product-copy .primary')).toBeVisible();
});

test('the article is readable while the real cover request is still pending', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route('**/20261017-sggp26/verstappen-win.webp', async (route) => {
    await gate;
    await route.continue();
  });
  try {
    await page.goto('/blog/', { waitUntil: 'domcontentloaded' });
    await openLocalStory(page.locator('.post-row h3 a[href*="20261017-SGGP26"]'));
    const cover = page.locator('.article-main > img');
    await expect(cover).toBeAttached();
    await expect(page.locator('html')).not.toHaveAttribute('data-article-enter', { timeout: 2500 });
    await expect(page.locator('.article-cover,.article-shade')).toHaveCount(0);
    await expect(page.locator('.article-content')).toHaveCSS('opacity', '1');
    const width = () => cover.evaluate((img: HTMLImageElement) => img.naturalWidth);
    expect(await width()).toBe(0);
    const top = () =>
      page.locator('.article-content').evaluate((el) => el.getBoundingClientRect().top);
    const y = await top();
    release();
    await expect.poll(width).toBeGreaterThan(0);
    expect(Math.abs((await top()) - y)).toBeLessThan(1);
  } finally {
    release();
  }
});

test('a table of contents link and its translation clear the header and highlight the same chapter', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 860 });
  await page.goto('/blog/20261017-SGGP26/');
  const link = page.locator('.toc a[href="#section-3"]');
  await link.click();
  for (const locale of ['zh-CN', 'en']) {
    if (locale === 'en') await page.locator('[data-lang-toggle]').click();
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page).toHaveURL(/#section-3$/);
    await expect(link).toHaveAttribute('aria-current', 'true');
    await expect
      .poll(() =>
        page.locator('#section-3').evaluate((heading) => {
          const top = heading.getBoundingClientRect().top;
          const offset = parseFloat(getComputedStyle(heading).scrollMarginTop);
          const header = document.querySelector('.site-header')!.getBoundingClientRect();
          return top > header.bottom && Math.abs(top - offset) < 2;
        }),
      )
      .toBe(true);
  }
});

test('late portrait illustrations above a chapter keep the selected heading in place', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1280, height: 800 });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route('https://mmbiz.qpic.cn/**', async (route) => {
    await gate;
    await route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"/>',
    });
  });
  try {
    await page.goto('/blog/20260926-J7XyBw/', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.site-header')).toHaveAttribute('data-nav-ready', '');
    const images = page.locator('.article-content img');
    await images.evaluateAll((nodes: HTMLImageElement[]) =>
      nodes.forEach((img) => (img.loading = 'eager')),
    );
    const link = page.locator('.toc a[href="#section-2"]');
    const top = () => page.locator('#section-2').evaluate((el) => el.getBoundingClientRect().top);
    await link.click();
    await expect(link).toHaveAttribute('aria-current', 'true');
    const y = await top();
    expect(await images.first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(0);
    release();
    await expect
      .poll(() =>
        images.evaluateAll((nodes: HTMLImageElement[]) =>
          nodes.every((img) => img.naturalHeight > img.naturalWidth),
        ),
      )
      .toBe(true);
    await expect.poll(async () => Math.abs((await top()) - y)).toBeLessThan(2);
    await expect(link).toHaveAttribute('aria-current', 'true');
  } finally {
    release();
  }
});

test('short final chapters keep their own highlight even when the page cannot scroll further', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 2560, height: 1440 });
  await page.goto('/blog/20260926-ukkgj5/');
  for (const chapter of [7, 8, 7]) {
    const link = page.locator(`.toc a[href="#section-${chapter}"]`);
    await link.click();
    await expect(link).toHaveAttribute('aria-current', 'true');
    await expect(page.locator(`#section-${chapter}`)).toBeInViewport();
  }
  await page.locator('[data-lang-toggle]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('.toc [aria-current="true"]')).toHaveAttribute('href', '#section-7');
});

test('search and the selected topic follow the reader across locales', async ({ page }) => {
  await page.goto('/blog/');
  const search = page.locator('[data-search-input]');
  const language = page.locator('[data-lang-toggle]');
  await search.fill('F1');
  await page.locator('[data-filter-tag="新闻"]').click();
  await language.click();
  await expect(page.locator('[data-filter-tag="News"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(search).toHaveValue('F1');
  await expect(page.locator('[data-post]:visible').first()).toBeVisible();
  await page.locator('[data-filter-tag="Race"]').click();
  await language.click();
  await expect(page.locator('[data-filter-tag="赛事"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(search).toHaveValue('F1');
});

test('narrow screens keep short titles tappable without covering the summary', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  for (const path of ['/', '/en/blog/']) {
    await page.goto(path);
    const titles = page.locator('.post-row h3 a');
    await expect(titles.first()).toBeVisible();
    const misses = await page
      .locator('.post-row h3 a, .post-row-arrow, .footer-bottom a, [data-search-input]')
      .evaluateAll((links) =>
        links
          .filter((link) => {
            const r = link.getBoundingClientRect();
            const summary = link.closest('h3')?.nextElementSibling;
            return (
              r.width < 44 ||
              r.height < 44 ||
              (summary && r.bottom > summary.getBoundingClientRect().top + 1)
            );
          })
          .map((link) => link.textContent),
      );
    expect(misses).toEqual([]);
  }
});
