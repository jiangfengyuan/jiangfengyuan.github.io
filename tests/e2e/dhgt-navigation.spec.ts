import { expect, test } from '@playwright/test';
import { club, mockClub, openClub } from './dhgt-fixtures';

const prefixes = ['', '/en', '/fr', '/ko', '/de', '/ru', '/ar', '/ja'];
const aliases = [
  ...prefixes.map((prefix) => [prefix + '/dhgt/', prefix + '/']),
  ['/dhgt.html', '/'],
];

for (const [route, target] of aliases) {
  test(`legacy ${route} keeps its language, query and fragment without a history trap`, async ({
    page,
    request,
  }) => {
    await mockClub(page.context());
    const response = await request.get(route);
    expect(response.status()).toBe(200);
    const fallback = await page.evaluate(
      (source) => {
        const doc = new DOMParser().parseFromString(source, 'text/html');
        return {
          lang: doc.documentElement.lang,
          dir: doc.documentElement.dir || 'ltr',
          robots: doc.querySelector('meta[name="robots"]')?.getAttribute('content'),
          canonical: doc.querySelector('link[rel="canonical"]')?.getAttribute('href'),
          manual: doc.querySelector('a')?.getAttribute('href'),
        };
      },
      await response.text(),
    );
    expect(fallback.lang).toBe(target === '/' ? 'zh-CN' : target.slice(1, -1));
    expect(fallback.dir).toBe(target === '/ar/' ? 'rtl' : 'ltr');
    expect(fallback.robots).toContain('noindex');
    expect(fallback.canonical).toBe(club + target);
    expect(fallback.manual).toBe(club + target);
    await page.goto('/projects/');
    const suffix = '?ref=old%2Bsite&lang=zh#wechat';
    await page.goto(route + suffix, { waitUntil: 'commit' });
    await expect(page).toHaveURL(club + target + suffix);
    await page.goBack();
    await expect(page).toHaveURL('/projects/');
  });
}

test('printed uppercase DHGT names redirect, unrelated missing paths remain missing', async ({
  page,
}) => {
  await mockClub(page.context());
  for (const [route, target] of [
    ['/DHGT', '/'],
    ['/EN/DHGT/', '/en/'],
    ['/ar/dhgt.html', '/ar/'],
  ]) {
    await page.goto(route + '?article=1#stories', { waitUntil: 'commit' });
    await expect(page).toHaveURL(club + target + '?article=1#stories');
  }
  await page.goto('/en/dhgt-other/');
  await expect(page).toHaveURL('/en/404/');
});

test.describe('DHGT without scripts', () => {
  test.use({ javaScriptEnabled: false });
  test('each legacy page has a direct refresh fallback to its own language', async ({ page }) => {
    await mockClub(page.context());
    for (const [route, target] of aliases) {
      await page.goto(route, { waitUntil: 'commit' });
      await expect(page).toHaveURL(club + target);
    }
  });
});

for (const prefix of ['', '/en']) {
  test(`localized DHGT navigation on ${prefix}/ goes directly to the club`, async ({
    page,
    baseURL,
  }) => {
    await mockClub(page.context());
    // Popups use the context-level mock. The original tab must never prefetch club
    // pages or download third-party resources while a visitor browses the listings.
    const origin = new URL(baseURL!).origin;
    const unexpected: string[] = [];
    await page.route(
      (url) => /^https?:$/.test(url.protocol) && url.origin !== origin,
      (route) => {
        unexpected.push(route.request().url());
        return route.abort();
      },
    );
    const base = club + prefix + '/';
    for (const route of ['/', '/projects/', '/about/', '/updates/', '/blog/']) {
      await page.goto(prefix + route);
      await expect(page.locator('footer a[href="' + base + '"]')).toHaveCount(1);
      for (const section of ['#activities', '#visuals', '#stories']) {
        await expect(page.locator('#nav-guides a[href="' + base + section + '"]')).toHaveCount(1);
      }
      if (route === '/about/')
        await expect(page.locator('.profile-club a')).toHaveAttribute('href', base);
      if (route === '/updates/') {
        await expect(page.locator('#dhgt-visual-archive a')).toHaveAttribute(
          'href',
          base + '#visuals',
        );
        await expect(page.locator('#dhgt-baseline a')).toHaveAttribute('href', base + '#wechat');
      }
      if (route === '/projects/') {
        await openClub(
          page,
          page.locator('.project-card[data-brand="dhgt"] a.project-entry'),
          prefix + '/',
        );
      }
    }
    const article = page.locator('[data-post] h3 a[href$="/20261017-SGGP26/"]');
    await openClub(page, article, prefix + '/blog/20261017-SGGP26/');
    expect(unexpected).toEqual([]);
  });
}
