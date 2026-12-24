import { test, expect } from '@playwright/test';
import type { TransitionBeforeSwapEvent } from 'astro:transitions/client';

test.use({ locale: 'zh-CN' });

const projectKeys = ['flash', 'opennook', 'republica', 'simulator', 'website'];
const visible = '[data-update]:visible';

test('home shows the latest complete entry for each project in both languages', async ({
  page,
}) => {
  for (const prefix of ['', '/en']) {
    await page.goto(prefix + '/');
    const entries = await page.locator('.update-row').evaluateAll((rows) =>
      rows.map((row) => ({
        project: row.getAttribute('data-project')!,
        id: row.id,
        day: row.querySelector('time')!.dateTime,
        summary: row.querySelector('p')?.textContent?.trim(),
      })),
    );
    expect(entries.map((row) => row.project).sort()).toEqual(projectKeys);
    expect(entries.every((row) => row.summary)).toBeTruthy();
    const days = entries.map((row) => row.day);
    expect(days).toEqual([...days].sort().reverse());
    await page.goto(prefix + '/updates/');
    for (const { project, id } of entries) {
      const first = page
        .locator('[data-update][data-project="' + project + '"]:not([data-note="brief"])')
        .first();
      await expect(first).toHaveId(id);
    }
    const briefs = page.locator('[data-note="brief"]');
    await expect(briefs.first().locator('h3')).toContainText(prefix ? 'Brief' : '简讯');
    await expect(briefs.locator('p')).toHaveCount(0);
    const links = page.locator('[data-note]:not([data-note="manual"]) a');
    expect(
      await links.evaluateAll((nodes: HTMLAnchorElement[]) =>
        nodes.every(
          (a) =>
            a.href.startsWith('https://github.com/jiangfengyuan/') &&
            a.target === '_blank' &&
            a.relList.contains('noopener') &&
            a.relList.contains('noreferrer') &&
            a.ariaLabel,
        ),
      ),
    ).toBe(true);
    await expect(page.locator('#dhgt-baseline')).toBeVisible();
    await expect(page.locator('#flash-paper-alpha1')).toBeVisible();
  }
});

test('the notes heading connects both pages and browser back restores the same link and scroll', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(() => {
    const log: string[][] = [];
    Object.assign(window, { notesLog: log });
    document.addEventListener('astro:before-swap', (event) => {
      const { viewTransition } = event as TransitionBeforeSwapEvent;
      void viewTransition.ready.then(
        () => {
          const root = document.documentElement;
          log.push([
            root.dataset.motion ?? '',
            root.dataset.direction ?? '',
            getComputedStyle(document.querySelector('[data-notes-heading]')!).viewTransitionName,
          ]);
        },
        () => {},
      );
    });
  });
  const read = () => page.evaluate(() => (window as unknown as { notesLog: string[][] }).notesLog);
  const link = page.locator('[data-shared-link="updates"]');
  // WebKit 的默认聚焦滚动会在下一帧校正位置。将焦点与滚动分开，记录稳定的起点。
  const y = await link.evaluate(async (el: HTMLElement) => {
    await document.fonts.ready;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    await new Promise(requestAnimationFrame);
    return scrollY;
  });
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/updates\/$/);
  await expect.poll(read).toEqual([['notes', 'forward', 'notes-heading']]);
  await expect(page.locator('html')).not.toHaveAttribute('data-motion');
  await page.goBack();
  await expect.poll(async () => (await read())[1]).toEqual(['notes', 'back', 'notes-heading']);
  await expect(link).toBeFocused();
  await expect.poll(async () => Math.abs((await page.evaluate(() => scrollY)) - y)).toBeLessThan(2);
  await expect(page.locator('[style*="view-transition-name: notes-heading"]')).toHaveCount(0);
});

test('mobile filters survive a language switch and reload without shifting off-screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  await page.goto('/updates/?via=homepage');
  const rows = page.locator(visible);
  for (const key of ['simulator', 'opennook']) {
    const chip = page.locator('[data-filter-project="' + key + '"]');
    await chip.click();
    await expect(chip).toHaveAttribute('aria-pressed', 'true');
    await expect(rows.first()).toHaveAttribute('data-project', key);
    expect(
      await rows.evaluateAll(
        (nodes) => new Set(nodes.map((n) => n.getAttribute('data-project'))).size,
      ),
    ).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
  const before = await rows.count();
  const language = page.locator('[data-lang-toggle]');
  await expect(language).toHaveAttribute('data-astro-prefetch', 'false');
  await language.click();
  await expect(page).toHaveURL(/\/en\/updates\/\?via=homepage&project=opennook$/);
  await expect(language).toHaveAttribute('href', '/updates/?via=homepage&project=opennook');
  await expect(page.locator('[data-result-count]')).toHaveText(before + ' updates');
  await page.reload();
  await expect(rows).toHaveCount(before);
  await expect(page.locator('[data-filter-project="opennook"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.locator('[data-filter-project="all"]').click();
  await expect(page).toHaveURL(/\/en\/updates\/\?via=homepage$/);
  await expect(page.locator('html')).not.toHaveAttribute('data-motion');
});

test('a saved note wins over a stale filter, changing projects clears its hash', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/updates/?project=website#flash-paper-alpha1');
  await expect(page.locator('[data-filter-project="flash"]')).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.locator('#flash-paper-alpha1')).toBeInViewport();
  await expect(page).toHaveURL(/\/updates\/\?project=flash#flash-paper-alpha1$/);
  await page.locator('[data-lang-toggle]').click();
  await expect(page).toHaveURL(/\/en\/updates\/\?project=flash#flash-paper-alpha1$/);
  await expect(page.locator('#flash-paper-alpha1')).toBeInViewport();
  await page.locator('[data-filter-project="republica"]').click();
  await expect(page).toHaveURL(/\/en\/updates\/\?project=republica$/);
  await expect(page.locator('#republica-progress')).toBeVisible();
  await expect(page.locator('#flash-paper-alpha1')).toBeHidden();
});

test('product links land on the original note after a large-text page swap', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const [product, id] of [
    ['flash', 'flash-paper-alpha1'],
    ['republica', 'republica-progress'],
  ]) {
    for (const prefix of ['', '/en']) {
      await page.goto(prefix + '/' + product + '/');
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      const url = prefix + '/updates/#' + id;
      await page
        .locator('a[href="' + url + '"]')
        .first()
        .click();
      await expect(page).toHaveURL(url);
      await expect(page.locator('.archive-results')).toBeVisible();
      await expect(page.locator('html')).not.toHaveAttribute('data-astro-transition');
      const target = page.locator('#' + id);
      await expect(target).toBeInViewport();
      await expect
        .poll(() =>
          target.evaluate((el) =>
            Math.abs(
              el.getBoundingClientRect().top - parseFloat(getComputedStyle(el).scrollMarginTop),
            ),
          ),
        )
        .toBeLessThan(2);
    }
  }
});

test('the entry under the header stays in place in translated long and filtered archives', async ({
  page,
}) => {
  for (const [width, project] of [
    [390, ''],
    [1280, '?project=flash'],
  ] as const) {
    await page.setViewportSize({ width, height: 850 });
    await page.goto('/updates/' + project);
    const note = page.locator('#flash-progress');
    await expect(page.locator('.site-header')).toHaveAttribute('data-nav-ready', '');
    await note.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    const top = () => note.evaluate((el) => el.getBoundingClientRect().top);
    const y = await top();
    // 再往返一次，确认小数像素没有逐次累积到相邻记录上。
    for (const lang of ['en', 'zh-CN', 'en', 'zh-CN']) {
      await page.locator('[data-lang-toggle]').click();
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.locator('html')).not.toHaveAttribute('data-motion');
      await expect.poll(async () => Math.abs((await top()) - y)).toBeLessThan(2);
    }
  }
});

test('switching projects far down the archive returns to the beginning of the results', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/updates/');
  await page
    .locator('#flash-progress')
    .evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
  const chip = page.locator('[data-filter-project="opennook"]');
  await expect(chip).toBeInViewport();
  await chip.focus();
  await page.keyboard.press('Enter');
  await expect(chip).toBeFocused();
  await expect(page.locator(visible).first()).toBeInViewport();
  await expect(page.locator('[data-result-count]')).toBeInViewport();
});

test('without JavaScript both editions still contain the complete timeline and original anchors', async ({
  browser,
}) => {
  const page = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  try {
    for (const prefix of ['', '/en']) {
      await page.goto(prefix + '/');
      await expect(page.locator('.update-row')).toHaveCount(5);
      await page.locator('[data-shared-link="updates"]').click();
      await expect(page.locator('[data-filter-project]').first()).toBeHidden();
      await expect(page.locator('#flash-paper-alpha1')).toBeVisible();
      await expect(page.locator('#republica-progress')).toBeVisible();
      await expect(page.locator('[data-note="brief"] a').first()).toBeVisible();
      expect(await page.locator(visible).count()).toBeGreaterThan(50);
    }
  } finally {
    await page.close();
  }
});
