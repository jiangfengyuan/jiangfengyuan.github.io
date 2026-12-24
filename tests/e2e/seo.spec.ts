import { club, mockClub, openClub, stories } from './dhgt-fixtures';
import { test, expect } from '@playwright/test';

const site = 'https://jiangfengyuan.github.io';

test('the sitemap includes each bilingual work page and its canonical Pages URL', async ({
  request,
}) => {
  const sitemap = await (await request.get('/sitemap-0.xml')).text();
  const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]));
  for (const prefix of ['', '/en']) {
    for (const path of [
      '/projects/',
      '/flash/',
      '/republica/',
      '/projects/opennook/',
      '/projects/mimienterprise/',
      '/projects/website/',
    ]) {
      const matches = urls.filter((url) => url.pathname === prefix + path);
      expect(matches).toHaveLength(1);
      if (process.env.GITHUB_REPOSITORY === 'jiangfengyuan/jiangfengyuan.github.io')
        expect(matches[0].origin).toBe(site);
    }
  }
});
const pairs: Array<[string, string]> = [
  ['/', '/en/'],
  ['/blog/', '/en/blog/'],
  ['/about/', '/en/about/'],
  ['/blog/20261004-b45psV/', '/en/blog/20261004-b45psV/'],
];

test('canonical, hreflang, og:locale and RSS alternate are locale-aware', async ({ page }) => {
  for (const [zh, en] of pairs) {
    await page.goto(zh);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', site + zh);
    await expect(page.locator('link[hreflang="zh-CN"]')).toHaveAttribute('href', site + zh);
    await expect(page.locator('link[hreflang="en-US"]')).toHaveAttribute('href', site + en);
    await expect(page.locator('link[hreflang="x-default"]')).toHaveAttribute('href', site + zh);
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'zh_CN');
    await expect(page.locator('link[rel="alternate"][type="application/rss+xml"]')).toHaveAttribute(
      'href',
      '/rss.xml',
    );
    await page.goto(en);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', site + en);
    await expect(page.locator('link[hreflang="zh-CN"]')).toHaveAttribute('href', site + zh);
    await expect(page.locator('link[hreflang="en-US"]')).toHaveAttribute('href', site + en);
    await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute('content', 'en_US');
    await expect(page.locator('link[rel="alternate"][type="application/rss+xml"]')).toHaveAttribute(
      'href',
      '/en/rss.xml',
    );
  }
});

for (const prefix of ['', '/en']) {
  test(`published links under ${prefix}/blog/ match search, RSS and stable GUIDs`, async ({
    page,
    request,
  }) => {
    const entries: Array<{ url: string }> = await (
      await request.get(prefix + '/search-index.json')
    ).json();
    const urls = entries.map((item) => item.url);
    const expected = stories.map((slug) => club + prefix + '/blog/' + slug + '/');
    expect(urls).toEqual(expect.arrayContaining(expected));
    expect(new Set(urls).size).toBe(urls.length);
    await page.goto(prefix + '/blog/');
    const links = page.locator('[data-post] h3 a');
    const hrefs = await links.evaluateAll((items) => items.map((a) => a.getAttribute('href')));
    expect(hrefs).toEqual(urls);
    const rss = await (await request.get(prefix + '/rss.xml')).text();
    const records = await page.evaluate((source) => {
      const xml = new DOMParser().parseFromString(source, 'text/xml');
      return Array.from(xml.querySelectorAll('item'), (item) => ({
        link: item.querySelector('link')?.textContent,
        guid: item.querySelector('guid')?.textContent,
      }));
    }, rss);
    expect(records).toHaveLength(urls.length);
    for (const link of expected) {
      expect(records).toContainEqual({ link, guid: link.replace(club, site) });
    }
  });

  test(`previous and next links under ${prefix}/blog/ open the localized club article`, async ({
    page,
  }) => {
    await mockClub(page.context());
    await page.route('https://mmbiz.qpic.cn/**', (route) => route.abort());
    await page.goto(prefix + '/blog/20261004-b45psV/');
    const nav = page.locator('.article-nav a');
    const previous = prefix + '/blog/20260930-iGVsbC/';
    const next = prefix + '/blog/20261011-SGGPQS/';
    await expect(nav).toHaveCount(2);
    await expect(nav.last()).toHaveAttribute('href', club + next);
    await openClub(page, nav.first(), previous);
    await expect(page.locator('html')).toHaveAttribute('lang', prefix ? 'en' : 'zh-CN');
  });
}

test('RSS feeds and search indexes cover every published post per language', async ({
  request,
}) => {
  const zhIndex = (await (await request.get('/search-index.json')).json()) as unknown[];
  const enIndex = (await (await request.get('/en/search-index.json')).json()) as unknown[];
  expect(zhIndex.length).toBeGreaterThan(0);
  expect(enIndex).toHaveLength(zhIndex.length);
  const rss = await (await request.get('/en/rss.xml')).text();
  expect(rss.match(/<item>/g)).toHaveLength(enIndex.length);
  expect(rss).toContain('<language>en');
  const zhRss = await (await request.get('/rss.xml')).text();
  expect(zhRss.match(/<item>/g)).toHaveLength(zhIndex.length);
  expect(rss).toContain('Verstappen');
  expect(rss).not.toContain('维斯塔潘');
  expect(zhRss).toContain('维斯塔潘');
});

test('external links are noopener and main pages carry CSP and referrer meta', async ({ page }) => {
  const routes = [
    '/',
    '/projects/',
    '/blog/',
    '/about/',
    '/blog/20261004-b45psV/',
    '/en/',
    '/en/projects/',
    '/en/blog/',
    '/en/about/',
    '/en/blog/20261004-b45psV/',
  ];
  for (const route of routes) {
    await page.goto(route);
    const blanks = page.locator('a[target="_blank"]');
    for (const rel of await blanks.evaluateAll((els) =>
      els.map((el) => el.getAttribute('rel') ?? ''),
    )) {
      expect(rel, route).toContain('noopener');
      expect(rel, route).toContain('noreferrer');
    }
    await expect(page.locator('meta[http-equiv="Content-Security-Policy"]'), route).toHaveAttribute(
      'content',
      /.+/,
    );
    await expect(page.locator('meta[name="referrer"]'), route).toHaveAttribute('content', /.+/);
  }
});
