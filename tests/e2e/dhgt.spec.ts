import { globSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { club, stories } from './dhgt-fixtures';

test('legacy pages are not advertised as current pages in the sitemap', async ({ request }) => {
  const sitemap = await (await request.get('/sitemap-0.xml')).text();
  expect(sitemap).toContain('/projects/');
  expect(sitemap).not.toMatch(/\/dhgt(?:\.html|\/)/i);
});

test('DHGT cards elsewhere use the design, while the rest of the page does not', async ({
  page,
}) => {
  await page.goto('/en/projects/');
  await expect(page.locator('.work-group > h2')).toHaveCount(3);
  await expect(page.locator('.work-group .project-card h3.folio-title')).toHaveCount(6);
  const fonts = await page.evaluate(() => ({
    card: getComputedStyle(document.querySelector('.project-card[data-brand="dhgt"] h3')!)
      .fontFamily,
    other: getComputedStyle(document.querySelector('.project-card:not([data-brand]) h3')!)
      .fontFamily,
    body: getComputedStyle(document.body).backgroundColor,
  }));
  expect(fonts.card).toMatch(/^Futura/);
  expect(fonts.other).not.toMatch(/Futura/);
  expect(fonts.body).not.toBe('rgb(11, 16, 38)');
  await expect(page.locator('[data-theme-toggle]')).toBeVisible();
});

test('every generated page uses safe, localized DHGT links and keeps language switches local', async ({
  page,
}) => {
  // Inspect all static HTML, including pages without a nav test. Parsing inert HTML
  // also lets us check the manual redirect links without running their scripts.
  const pages = globSync('**/*.html', { cwd: 'dist' }).map((path) => ({
    path: '/' + path.replace(/index\.html$/, ''),
    html: readFileSync('dist/' + path, 'utf8'),
  }));
  expect(pages.map(({ path }) => path)).toContain('/en/projects/');
  await page.route('**/*', (route) => route.abort());
  const violations = await page.evaluate(
    ({ pages, club, stories }) => {
      const site = 'https://jiangfengyuan.github.io';
      const errors: string[] = [];
      for (const { path, html } of pages) {
        const doc = new DOMParser().parseFromString(html, 'text/html');
        const lang = doc.documentElement.lang;
        const prefix = lang === 'zh-CN' ? '/' : '/' + lang + '/';
        for (const anchor of doc.querySelectorAll<HTMLAnchorElement>('a[href]')) {
          const href = anchor.getAttribute('href')!;
          if (href.startsWith('#')) continue;
          const url = new URL(href, site + path);
          if (anchor.matches('[data-lang-link], [data-lang-hint-link]')) {
            if (url.origin !== site) errors.push(path + ' → ' + href);
            continue;
          }
          if (url.origin === site) {
            const id = url.pathname.match(/^\/(?:en\/)?blog\/([^/]+)\/?$/)?.[1];
            if (
              /^\/(?:[a-z]{2}\/)?dhgt(?:\.html|\/)?$/i.test(url.pathname) ||
              (id && stories.includes(id))
            )
              errors.push(path + ' → ' + href);
          } else if (url.hostname === 'dhgtmotorsport.cn') {
            const expected = club + prefix;
            if (
              !href.startsWith(expected) ||
              (prefix === '/' && /^\/[a-z]{2}\//.test(url.pathname)) ||
              anchor.target !== '_blank' ||
              !anchor.relList.contains('noopener') ||
              !anchor.relList.contains('noreferrer') ||
              anchor.matches(
                '[data-article-link], [data-article-toc], [data-shared-link], [data-shared-trigger]',
              )
            )
              errors.push(path + ' → ' + anchor.outerHTML);
          }
        }
      }
      return errors;
    },
    { pages, club, stories },
  );
  expect(violations).toEqual([]);
});
