import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
const routes = [
  '/',
  '/projects/',
  '/flash/',
  '/republica/',
  '/dhgt/',
  '/blog/',
  '/updates/',
  '/about/',
  '/blog-admin/',
  '/blog/20261004-b45psV/',
  '/blog/20260926-ukkgj5/',
  '/404.html',
];
const enRoutes = [
  '/en/',
  '/en/projects/',
  '/en/flash/',
  '/en/republica/',
  '/en/dhgt/',
  '/en/blog/',
  '/en/updates/',
  '/en/about/',
  '/en/blog-admin/',
  '/en/blog/20261004-b45psV/',
  '/en/blog/20260926-ukkgj5/',
  '/en/404/',
];
const sizes = [
  [320, 780],
  [360, 800],
  [390, 844],
  [430, 932],
  [600, 840],
  [720, 720],
  [768, 1024],
  [820, 1180],
  [1024, 768],
  [1200, 800],
  [1440, 900],
  [1920, 1080],
  [2560, 1080],
  [3440, 1440],
  [844, 390],
];
const mockImages = async (page: import('@playwright/test').Page) =>
  page.route('https://mmbiz.qpic.cn/**', (r) =>
    r.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="gray"/></svg>',
    }),
  );
test('Paper shows its testing status before the localized progress link and respects larger text', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  for (const prefix of ['', '/en']) {
    await page.goto(`${prefix}/flash/`);
    const hero = page.locator('.product-copy');
    const status = hero.locator('.status');
    const progress = hero.locator('.actions a').first();
    await expect(hero.getByRole('heading', { level: 1 })).toHaveAccessibleName('Flash 一闪');
    await expect(page).toHaveTitle(/^Flash 一闪/);
    await expect(status).toContainText('Paper');
    await expect(status).toContainText(
      prefix ? 'Public testing isn’t open yet' : '公开测试尚未开放',
    );
    await expect(progress).toHaveAttribute('href', `${prefix}/updates/#flash-paper-alpha1`);
    const sizes = () =>
      hero
        .locator('h1, p:not(.eyebrow), .status')
        .evaluateAll((nodes) => nodes.map((el) => parseFloat(getComputedStyle(el).fontSize)));
    const normal = await sizes();
    await page.evaluate(() => {
      document.documentElement.style.fontSize = '200%';
    });
    expect(await sizes()).toEqual(normal.map((n) => n * 2));
    expect(
      await hero.locator('.wordmark-ending').evaluate((el) => el.getClientRects().length),
    ).toBe(1);
    const state = await status.boundingBox();
    const action = await progress.boundingBox();
    expect(state && action && state.y + state.height <= action.y + 1).toBeTruthy();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      320,
    );
    await progress.click();
    await expect(page.locator('#flash-paper-alpha1')).toBeInViewport();
  }
});
test('viewport families, both languages and final palette contrast', async ({ page }) => {
  test.setTimeout(300_000);
  await mockImages(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const route of [...routes, ...enRoutes]) {
    await page.goto(route);
    const lang = route.startsWith('/en') ? 'en' : 'zh-CN';
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        route + ' ' + lang + ' ' + width,
      ).toBe(true);
      const button = page.locator('[data-theme-toggle], [data-lang-menu] summary');
      const b = await button.boundingBox();
      expect(b && b.width >= 44 && b.x >= 0 && b.x + b.width <= width).toBeTruthy();
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of [
    '/',
    '/en/',
    '/projects/',
    '/en/projects/',
    '/blog/',
    '/en/blog/',
    '/blog/20260930-iGVsbC/',
    '/en/blog/20260930-iGVsbC/',
  ]) {
    await page.goto(route);
    for (let i = 0; i < 2; i++) {
      await page.locator('[data-theme-toggle]').click();
      await page.waitForTimeout(650);
      const result = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa'])
        .analyze();
      expect(
        result.violations.map((v) => ({ id: v.id, nodes: v.nodes.map((n) => n.target) })),
        route,
      ).toEqual([]);
    }
  }
  expect(errors).toEqual([]);
});
test('rapid switches and animation interrupted by navigation keep final preferences', async ({
  page,
}) => {
  await page.goto('/');
  await page.evaluate(() => {
    const t = document.querySelector<HTMLButtonElement>('[data-theme-toggle]')!;
    t.click();
    t.click();
    t.click();
  });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.waitForTimeout(550);
  expect(await page.evaluate(() => localStorage.getItem('site-theme'))).toBe('dark');
  await page.locator('[data-lang-toggle]').click();
  await expect(page).toHaveURL(/\/en\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.evaluate(() => {
    document.querySelector<HTMLButtonElement>('[data-theme-toggle]')!.click();
    document.querySelector<HTMLAnchorElement>('a[href="/en/projects/"]')!.click();
  });
  await expect(page).toHaveURL(/\/en\/projects\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.locator('[data-shared-link="republica"]').click();
  await expect(page).toHaveURL(/\/en\/republica\/$/);
  await expect(page.locator('[data-shared-media="republica"]')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/en\/projects\/$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/en\/republica\/$/);
});
test('reduced motion mid-transition, unavailable API and solid surfaces remain usable', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('[data-theme-toggle]').click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.waitForTimeout(100);
  expect(
    await page.evaluate(
      () => document.getAnimations().filter((a) => a.playState === 'running').length,
    ),
  ).toBe(0);
  await page.emulateMedia({ forcedColors: 'active' });
  expect(
    await page.locator('.nav-shell').evaluate((el) => getComputedStyle(el).backdropFilter),
  ).toBe('none');
  await page.emulateMedia({ reducedMotion: 'no-preference', forcedColors: 'none' });
  // Browsers without View Transitions have no such member at all; remove it before scripts load.
  await page.addInitScript(() => {
    delete (Document.prototype as any).startViewTransition;
  });
  await page.reload();
  await page.locator('[data-lang-toggle]').click();
  await expect(page).toHaveURL(/\/en\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.locator('[data-theme-toggle]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-menu-toggle]').click();
  await expect(page.locator('#site-nav [data-nav-trigger]').first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-menu-toggle]')).toBeFocused();
});
test('segment geometry, resizing, touch and high-density windows', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 824, height: 900 },
    deviceScaleFactor: 3,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.addInitScript(() =>
    Object.defineProperty(window, 'viewport', {
      configurable: true,
      value: {
        segments: [
          { x: 0, y: 0, width: 400, height: 900 },
          { x: 424, y: 0, width: 400, height: 900 },
        ],
      },
    }),
  );
  await page.goto('http://127.0.0.1:4330/');
  await expect(page.locator('html')).toHaveAttribute('data-segmented', '');
  const card = await page.locator('.nav-shell').boundingBox();
  expect(card!.x + card!.width).toBeLessThanOrEqual(400);
  await page.locator('[data-menu-toggle]').click();
  await expect(page.locator('#site-nav')).toBeVisible();
  await page.evaluate(() => {
    (window as any).viewport.segments = [{ x: 0, y: 0, width: 824, height: 900 }];
    dispatchEvent(new Event('resize'));
  });
  await expect(page.locator('html')).not.toHaveAttribute('data-segmented', '');
  await expect(page.locator('[data-menu-toggle]')).toHaveAttribute('aria-expanded', 'false');
  for (const segments of [
    [
      { x: 0, y: 0, width: 260, height: 900 },
      { x: 282, y: 0, width: 260, height: 900 },
      { x: 564, y: 0, width: 260, height: 900 },
    ],
    [
      { x: 0, y: 0, width: 824, height: 400 },
      { x: 0, y: 422, width: 824, height: 478 },
    ],
  ]) {
    await page.evaluate(async (segments) => {
      (window as any).viewport.segments = segments;
      dispatchEvent(new Event('resize'));
      await new Promise(requestAnimationFrame);
    }, segments);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
    const lane = [...segments].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    for (const selector of ['[data-lang-toggle]', '[data-theme-toggle]', '[data-menu-toggle]']) {
      if (!(await page.locator(selector).isVisible())) continue;
      const b = await page.locator(selector).boundingBox();
      expect(b!.x).toBeGreaterThanOrEqual(lane.x);
      expect(b!.x + b!.width).toBeLessThanOrEqual(lane.x + lane.width);
    }
  }
  await page.evaluate(() => {
    (window as any).viewport.segments = [];
    dispatchEvent(new Event('resize'));
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-menu-toggle]').click();
  await page.setViewportSize({ width: 768, height: 1024 });
  await expect(page.locator('[data-menu-toggle]')).toHaveAttribute('aria-expanded', 'false');
  expect(
    await page
      .locator('[data-tilt]')
      .first()
      .evaluate((el) => getComputedStyle(el).transform),
  ).toBe('none');
  await context.close();
});
test('chips, pointer depth and lightbox closing animation keep keyboard behavior', async ({
  page,
}) => {
  await mockImages(page);
  await page.goto('/blog/');
  await page.locator('[data-filter-tag="F1"]').click();
  await expect(page.locator('[data-filter-tag="F1"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.filter-indicator')).toBeVisible();
  await page.locator('[data-search-input]').fill('not-real');
  await expect(page.locator('[data-filter-empty]')).toBeVisible();
  await page.goto('/blog/20261004-b45psV/');
  const image = page.locator('.article-content img').first();
  await image.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-lightbox]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(image).toBeFocused();
  await page.goto('/');
  const board = page.locator('.hero-board');
  const rect = await board.boundingBox();
  await page.mouse.move(rect!.x + rect!.width * 0.9, rect!.y + rect!.height * 0.3);
  if (await page.evaluate(() => matchMedia('(pointer:fine)').matches))
    await expect(board).toHaveAttribute('style', /--tilt-x/);
});

test('archive selection follows wrapped filters and keyboard changes take effect immediately', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 780 });
  for (const path of ['/updates/', '/en/updates/']) {
    await page.goto(path);
    const filters = page.locator('[data-filter-project]');
    const last = filters.last();
    await last.click();
    await expect(last).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-update]:visible').first()).toHaveAttribute(
      'data-project',
      'dhgt',
    );
    const indicator = page.locator('.filter-indicator');
    const centered = () =>
      indicator.evaluate((el) => {
        const mark = el.getBoundingClientRect();
        const active = el
          .parentElement!.querySelector('[aria-pressed="true"]')!
          .getBoundingClientRect();
        return (
          Math.abs(mark.left + mark.width / 2 - active.left - active.width / 2) < 2 &&
          Math.abs(mark.bottom - active.bottom) < 6
        );
      });
    await expect.poll(centered).toBe(true);
    await filters.first().focus();
    await page.keyboard.press('Enter');
    await expect(filters.first()).toHaveAttribute('aria-pressed', 'true');
    expect(await indicator.evaluate((el) => el.getAnimations().length)).toBe(0);
    expect(await centered()).toBe(true);
  }
});

test('large text, script-free content and keyboard viewport keep controls reachable', async ({
  browser,
  page,
}) => {
  await mockImages(page);
  for (const route of ['/', '/projects/', '/about/', '/blog/', '/blog/20261004-b45psV/']) {
    await page.goto(route);
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => {
        const els = [...document.querySelectorAll<HTMLElement>('body *:not(svg):not(svg *)')];
        const sizes = els.map((el) => parseFloat(getComputedStyle(el).fontSize));
        els.forEach((el, i) => (el.style.fontSize = sizes[i] * 2 + 'px'));
      });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        route + ' text200 ' + width,
      ).toBe(true);
      await page.evaluate(() =>
        document
          .querySelectorAll<HTMLElement>('[style]')
          .forEach((el) => el.style.removeProperty('font-size')),
      );
    }
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    Object.defineProperty(window.visualViewport!, 'height', { value: 360, configurable: true });
    window.visualViewport!.dispatchEvent(new Event('resize'));
  });
  await page.locator('.article-content img').first().click();
  const close = await page.locator('[data-lightbox-close]').boundingBox();
  expect(close!.y + close!.height).toBeLessThanOrEqual(360);
  await page.keyboard.press('Escape');
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 390, height: 844 },
  });
  const plain = await context.newPage();
  for (const route of ['/', '/projects/', '/flash/', '/dhgt/', '/blog/20261004-b45psV/']) {
    await plain.goto('http://127.0.0.1:4330' + route);
    await expect(plain.locator('main')).toBeVisible();
    await expect(plain.locator('a[href="/blog/"]').first()).toBeVisible();
    expect(await plain.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
  }
  await context.close();
});

test('language switch changes route and viewport events do not replay menu animation', async ({
  page,
}) => {
  await page.goto('/');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-menu-toggle]').click();
  await page.evaluate(() => {
    for (let i = 0; i < 40; i++) window.visualViewport?.dispatchEvent(new Event('scroll'));
  });
  await expect(page.locator('[data-menu-toggle]')).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-menu-toggle]')).toBeFocused();
  await page.locator('[data-lang-toggle]').click();
  await expect(page).toHaveURL(/\/en\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.locator('[data-lang-toggle]').click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page).toHaveURL(/\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
  await page.waitForTimeout(100);
  expect(
    await page.evaluate(
      () => document.getAnimations().filter((a) => a.playState === 'running').length,
    ),
  ).toBe(0);
});

test('contact copy feedback survives language changes and router cleanup', async ({ page }) => {
  await page.addInitScript(() => {
    (window as any).copies = [];
    (window as any).copyFails = false;
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          (window as any).copies.push(text);
          if ((window as any).copyFails) throw new Error('denied');
        },
      },
    });
  });
  await page.goto('/about/');
  let contact = page.locator('#contact');
  let button = contact.locator('[data-copy-email]');
  const email = await button.getAttribute('data-copy-email');
  await button.click();
  await expect(button).toHaveAttribute('data-copy-state', 'success');
  await expect(contact.getByRole('status')).toHaveText('已复制，可以粘贴了。');
  expect(await page.evaluate(() => (window as any).copies)).toEqual([email]);
  await page.locator('[data-lang-toggle]').click();
  await expect(page).toHaveURL(/\/en\/about\/$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  contact = page.locator('#contact');
  button = contact.locator('[data-copy-email]');
  await button.click();
  await expect(contact.getByRole('status')).toHaveText('Copied. Ready to paste.');
  await page.evaluate(() => {
    (window as any).copyFails = true;
  });
  await button.click();
  await expect(contact.getByRole('status')).toContainText('Could not copy');
  await expect(button).not.toHaveAttribute('aria-busy', 'true');
  await page.evaluate(() => {
    (window as any).copyFails = false;
  });
  await page.locator('[data-nav-trigger="projects"]').click();
  await page.locator('#nav-panel-projects a[href="/en/projects/"]').click();
  await expect(page).toHaveURL(/\/en\/projects\//);
  await page.locator('[data-nav-trigger="about"]').click();
  await page.locator('#nav-panel-about a[href="/en/about/"]').click();
  await expect(page).toHaveURL(/\/en\/about\/$/);
  contact = page.locator('#contact');
  button = contact.locator('[data-copy-email]');
  await button.click();
  expect(await page.evaluate(() => (window as any).copies.at(-1))).toBe(email);
  await expect(contact.getByRole('status')).toHaveText('Copied. Ready to paste.');
});

test('detail feedback keeps keyboard, reduced-motion and script-free fallbacks', async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/about/');
  await page.locator('[data-menu-toggle]').click();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForTimeout(100);
  expect(
    await page.evaluate(
      () => document.getAnimations().filter((a) => a.playState === 'running').length,
    ),
  ).toBe(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-menu-toggle]')).toBeFocused();
  const top = page.locator('[data-back-top]');
  await top.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main-content')).toBeFocused();
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await page.waitForTimeout(300);
  expect(
    await page.evaluate(
      () => document.getAnimations().filter((a) => a.playState === 'running').length,
    ),
  ).toBe(0);
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 360, height: 800 },
  });
  const plain = await context.newPage();
  await plain.goto('/about/');
  await expect(plain.locator('[data-copy-email]').first()).toBeHidden();
  await expect(plain.locator('#contact a[href^="mailto:"]')).toBeVisible();
  await expect(plain.locator('[data-back-top]')).toHaveAttribute('href', '#main-content');
  await context.close();
});

test('scroll entrance duration matches --motion-enter token', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 600 });
  await page.goto('/dhgt/');
  const metric = page.locator('.qr-panel').first();
  await metric.scrollIntoViewIfNeeded();
  const waapiCount = () =>
    metric.evaluate(
      (el) =>
        (el as HTMLElement)
          .getAnimations()
          .filter((a) => !(a as any).transitionProperty && !(a as any).animationName).length,
    );
  await expect.poll(waapiCount).toBeGreaterThan(0);
  const duration = await metric.evaluate((el) => {
    const a = (el as HTMLElement)
      .getAnimations()
      .find((a) => !(a as any).transitionProperty && !(a as any).animationName);
    return a?.effect?.getTiming().duration;
  });
  expect(duration).toBe(380);
  const token = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--motion-enter').trim(),
  );
  const tokenMs = token.endsWith('ms') ? parseFloat(token) : parseFloat(token) * 1000;
  expect(tokenMs).toBe(380);
});

test('club page styles follow the route when opening a home portfolio entry and going back', async ({
  page,
}) => {
  const clubStylesLoaded = () =>
    page.evaluate(() =>
      [...document.styleSheets].some((sheet) =>
        [...sheet.cssRules].some(
          (rule) => rule instanceof CSSStyleRule && rule.selectorText === '.club-hero',
        ),
      ),
    );
  for (const prefix of ['', '/en']) {
    await page.goto(prefix + '/');
    const club = page.locator('#projects [data-shared-link="dhgt"]');
    await expect(club).toBeVisible();
    expect(await clubStylesLoaded()).toBe(false);
    await club.click();
    await expect(page).toHaveURL(new RegExp(prefix + '/dhgt/$'));
    await expect.poll(clubStylesLoaded).toBe(true);
    await page.goBack();
    await expect(club).toBeVisible();
    await expect.poll(clubStylesLoaded).toBe(false);
  }
});
