import { test, expect, type Page } from '@playwright/test';
import type { TransitionBeforeSwapEvent } from 'astro:transitions/client';

test.use({ locale: 'zh-CN' });
const items = [
  ['flash', '/flash/', 'Project-FLASH'],
  ['opennook', '/projects/opennook/', 'OpenNook'],
  ['republica', '/republica/', 'Cloud-Republica'],
  ['simulator', '/projects/mimienterprise/', 'Simulator'],
  ['website', '/projects/website/', 'jiangfengyuan.github.io'],
] as const;

const settled = async (page: Page) => {
  await expect(page.locator('.site-header')).toHaveAttribute('data-nav-ready', '');
  await expect(page.locator('html')).not.toHaveAttribute('data-motion');
  await expect(page.locator('html')).not.toHaveAttribute('data-astro-transition');
};

async function observe(page: Page) {
  await page.evaluate(() => {
    const turns: string[][] = [];
    Object.assign(window, { turns });
    document.addEventListener('astro:before-swap', (event) => {
      const e = event as TransitionBeforeSwapEvent;
      void e.viewTransition.ready.then(
        () => {
          const root = document.documentElement;
          const sheet = getComputedStyle(root, '::view-transition-new(project-board)');
          turns.push([
            root.dataset.direction || '',
            root.dataset.paper || '',
            sheet.animationDirection,
            sheet.animationDuration,
            root.dataset.motion || '',
          ]);
        },
        () => {},
      );
    });
  });
}
function turns(page: Page) {
  return page.evaluate(() => (window as unknown as { turns: string[][] }).turns);
}

test('the site wordmark, menu and project return link all bring the paper cover back', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.goto('/');
  await observe(page);
  for (const action of ['wordmark', 'menu', 'trail']) {
    await page.locator('.cover-primary').click();
    await expect(page).toHaveURL('/flash/');
    await settled(page);
    const trail = page.locator('[data-project-return]');
    await expect(trail).toHaveAttribute('href', '/');
    await expect(trail).toContainText('返回首页');
    if (action === 'wordmark') await page.locator('.site-header .wordmark').click();
    if (action === 'menu') {
      await page.locator('[data-nav-trigger="home"]').click();
      await page.locator('#nav-panel-home a[href="/"]').click();
    }
    if (action === 'trail') {
      await trail.focus();
      await page.keyboard.press('Enter');
    }
    await expect(page).toHaveURL('/');
    await expect
      .poll(async () => (await turns(page)).at(-1))
      .toEqual(['back', 'in', 'reverse', '0.7s', 'project']);
    await settled(page);
    expect(await page.evaluate(() => scrollY), 'scroll after ' + action).toBe(0);
    await expect(page.locator('[style*="view-transition-name: project-"]')).toHaveCount(0);
  }
  expect(await turns(page)).toHaveLength(6);
});

test('direct English product links can return home on phones, with a reduced-motion fallback', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/en/flash/');
  await observe(page);
  await expect(page.locator('[data-project-return]')).toHaveAttribute(
    'href',
    '/en/projects/#work-flash',
  );
  await page.locator('[data-menu-toggle]').click();
  await page.locator('[data-nav-trigger="home"]').click();
  await page.locator('#nav-panel-home a[href="/en/"]').click();
  await expect(page).toHaveURL('/en/');
  await expect
    .poll(async () => (await turns(page)).at(-1))
    .toEqual(['back', 'in', 'reverse', '0.7s', 'project']);
  await settled(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('.cover-primary').click();
  await expect(page).toHaveURL('/en/flash/');
  await page.locator('[data-project-return]').click();
  await expect(page).toHaveURL('/en/');
  await settled(page);
  await expect(page.locator('html')).not.toHaveAttribute('data-paper');
  await expect(page.locator('.cover-art img')).toBeVisible();
});

for (const prefix of ['', '/en']) {
  test(
    'five repositories, club, and matching note links on ' + prefix + '/projects/',
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(prefix + '/projects/');
      const cards = page.locator('.project-index .project-card');
      await expect(cards).toHaveCount(6);
      await expect(page.locator('.work-group')).toHaveCount(3);
      await expect(page.locator('.work-group > .work-pair')).toHaveCount(3);
      for (const [key, href, repo] of items) {
        const card = page.locator('#work-' + key);
        await expect(card.locator('.project-entry')).toHaveAttribute('href', prefix + href);
        await expect(card.locator('.work-actions a').first()).toHaveAttribute(
          'href',
          prefix + '/updates/?project=' + key,
        );
        const github = card.locator('.work-actions a').last();
        await expect(github).toHaveAttribute('href', 'https://github.com/jiangfengyuan/' + repo);
        await expect(github).toHaveAttribute('target', '_blank');
        await expect(github).toHaveAttribute('rel', 'noopener noreferrer');
        await expect(
          page.locator('#nav-panel-projects a[href="' + prefix + href + '"]'),
        ).toHaveCount(1);
        await expect(
          page.locator('#nav-panel-updates a[href="' + prefix + '/updates/?project=' + key + '"]'),
        ).toHaveCount(1);
      }
      await expect(page.locator('#work-dhgt .project-entry')).toHaveAttribute(
        'href',
        'https://dhgtmotorsport.cn' + prefix + '/',
      );
      await page.locator('#work-opennook .work-actions a').first().click();
      await expect(page).toHaveURL(prefix + '/updates/?project=opennook');
      await expect(page.locator('[data-archive-project]:visible')).toHaveAttribute(
        'href',
        prefix + '/projects/opennook/',
      );
      await page.locator('[data-filter-project="simulator"]').click();
      await expect(page.locator('[data-archive-project]:visible')).toHaveAttribute(
        'href',
        prefix + '/projects/mimienterprise/',
      );
      await page.locator('[data-archive-project]:visible').click();
      await expect(page).toHaveURL(prefix + '/projects/mimienterprise/');
      await expect(page.locator('.related-note .text-link')).toHaveAttribute(
        'href',
        prefix + '/updates/?project=simulator',
      );
      await expect(page.locator('.related-note .note-title')).toHaveAttribute(
        'href',
        new RegExp('^' + prefix + '/updates/#gh-simulator-'),
      );
      await page.locator('.site-header [data-lang-link]').click();
      await expect(page).toHaveURL((prefix ? '' : '/en') + '/projects/mimienterprise/');
      await expect(page.locator('main h1')).toHaveText('MimiEnterprise');
    },
  );
}

test('a project shared from the catalogue returns to its own card, including below the first screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/projects/');
  await observe(page);
  for (const [id, path] of items) {
    const card = page.locator('#work-' + id);
    const link = card.locator('.project-entry');
    await link.scrollIntoViewIfNeeded();
    await link.locator('img').evaluate((img: HTMLImageElement) => img.decode());
    await link.click();
    await expect(page).toHaveURL(path);
    await settled(page);
    const trail = page.locator('[data-project-return]');
    await expect(trail).toHaveAttribute('href', '/projects/#work-' + id);
    await trail.click();
    await expect(page).toHaveURL('/projects/#work-' + id);
    await settled(page);
    await expect(card).toBeInViewport();
    await expect
      .poll(() =>
        card.evaluate((el) =>
          Math.abs(
            el.getBoundingClientRect().top - parseFloat(getComputedStyle(el).scrollMarginTop),
          ),
        ),
      )
      .toBeLessThan(2);
    const last = (await turns(page)).at(-1);
    expect(last?.[0]).toBe('back');
    expect(last?.[4]).toBe('project');
  }
});

test('translating a project preserves its home entry, focus and language', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  for (const [id, path] of items.filter(([key]) => key === 'opennook' || key === 'website')) {
    const link = page.locator('#work-' + id + (id === 'website' ? '' : ' .project-entry'));
    await link.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(path);
    await settled(page);
    await page.locator('.site-header [data-lang-link]').click();
    await expect(page).toHaveURL('/en' + path);
    await settled(page);
    const trail = page.locator('[data-project-return]');
    await expect(trail).toHaveText('Back home');
    await expect(trail).toHaveAttribute('href', '/en/#work-' + id);
    await trail.click();
    await expect(page).toHaveURL('/en/#work-' + id);
    await settled(page);
    await expect(link).toBeInViewport();
    await expect(link).toBeFocused();
    await page.locator('.site-header [data-lang-link]').click();
    await expect(page).toHaveURL('/#work-' + id);
    await settled(page);
    await expect(link).toBeInViewport();
  }
});

test('a continuous visit keeps the catalogue and project styles under the original page policy', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 940 });
  await page.goto('/');
  await page.evaluate(() => {
    const blocked: string[] = [];
    Object.assign(window, { blocked });
    document.addEventListener('securitypolicyviolation', (e) => {
      blocked.push(location.pathname + ' ' + e.effectiveDirective);
    });
  });
  const visit = async (selector: string, url: string) => {
    await page.locator(selector).first().click();
    await expect(page).toHaveURL(url);
    await settled(page);
  };
  await visit('.cover-primary', '/flash/');
  await visit('[data-project-return]', '/');
  await expect(page.locator('#work-opennook [data-project-art]')).toHaveCSS('display', 'grid');
  await visit('.cover-actions .folio-link', '/projects/');
  await expect(page.locator('.work-pair').first()).toHaveCSS('display', 'grid');
  const tops = () =>
    page
      .locator('#apps .project-card')
      .evaluateAll((cards) => cards.map((card) => card.getBoundingClientRect().top));
  const [flash, nook] = await tops();
  expect(flash).toBeCloseTo(nook, 0);
  await visit('#work-opennook .project-entry', '/projects/opennook/');
  await expect(page.locator('.profile-lead')).toHaveCSS('display', 'grid');
  await expect(page.locator('.project-trail')).toHaveCSS('display', 'flex');
  await visit('[data-project-return]', '/projects/#work-opennook');
  await visit('#work-simulator .project-entry', '/projects/mimienterprise/');
  await expect(page.locator('.related-note')).toHaveCSS('display', 'grid');
  await visit('.related-note .text-link', '/updates/?project=simulator');
  await expect(page.locator('.archive-layout')).toHaveCSS('display', 'grid');
  await visit('[data-archive-project="simulator"]', '/projects/mimienterprise/');
  await expect(page.locator('.profile-lead')).toHaveCSS('display', 'grid');
  expect(await page.evaluate(() => (window as unknown as { blocked: string[] }).blocked)).toEqual(
    [],
  );
});

test('200% text keeps the English catalogue, club and menu within the tablet viewport', async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 960 });
  await page.goto('/en/projects/');
  await settled(page);
  await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
  await expect(page.locator('[data-menu-toggle]')).toBeVisible();
  await page.locator('[data-menu-toggle]').click();
  await page.locator('[data-nav-trigger="projects"]').click();
  await expect(page.locator('#nav-panel-projects')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-menu-toggle]')).toHaveAttribute('aria-expanded', 'false');
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(768);
  await expect(page.locator('#work-dhgt .folio-title')).toBeVisible();
  await page.evaluate(() => document.documentElement.style.removeProperty('font-size'));
  await expect(page.locator('[data-menu-toggle]')).toBeHidden();
  await expect(page.locator('[data-nav-trigger="projects"]')).toBeVisible();
});

test('high-density previews still load when jumping straight to the last group', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    baseURL,
    deviceScaleFactor: 3,
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
  });
  try {
    await page.goto('/');
    await settled(page);
    await page.goto('/projects/');
    await settled(page);
    for (const id of ['opennook', 'website']) {
      const art = page.locator('#work-' + id + ' [data-project-art]');
      await art.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      const image = art.locator('img');
      await expect(image).toBeVisible();
      await expect
        .poll(() =>
          image.evaluate(
            (img: HTMLImageElement) => img.naturalWidth > 0 && img.currentSrc.endsWith('.webp'),
          ),
        )
        .toBe(true);
      await expect(art.locator('.image-error')).toHaveCount(0);
    }
  } finally {
    await page.close();
  }
});

test('archived routes, keyboard and project links work without JavaScript', async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    baseURL,
    javaScriptEnabled: false,
    viewport: { width: 320, height: 760 },
  });
  try {
    await page.goto('/en/projects/');
    await page.locator('nav a[href="#web"]').click();
    await expect(page.locator('#web')).toBeInViewport();
    for (const [id, path, repo] of items.filter(([, path]) => path.startsWith('/projects/'))) {
      const link = page.locator('#work-' + id + ' .project-entry');
      await link.click();
      await expect(page).toHaveURL('/en' + path);
      await expect(page.locator('main h1')).toBeVisible();
      await expect(page.locator('main .actions a').last()).toHaveAttribute(
        'href',
        'https://github.com/jiangfengyuan/' + repo,
      );
      await expect(page.locator('main .feature')).toHaveCount(3);
      await page.locator('[data-project-return]').click();
      await expect(page).toHaveURL('/en/projects/#work-' + id);
      await expect(page.locator('#work-' + id)).toBeInViewport();
    }
  } finally {
    await page.close();
  }
});
