import { expect, type BrowserContext, type Locator, type Page } from '@playwright/test';

export const club = 'https://dhgtmotorsport.cn';
// Keep the agreed set independent of the implementation. New personal posts stay local.
export const stories = [
  '20260827-uzA9yg',
  '20260829-vFzG1c',
  '20260913-04kgrl',
  '20260918-noUv45',
  '20260926-J7XyBw',
  '20260926-S5g3_V',
  '20260926-ukkgj5',
  '20260930-iGVsbC',
  '20261004-b45psV',
  '20261011-SGGPQS',
  '20261017-SGGP26',
];

export const mockClub = (context: BrowserContext) =>
  context.route(club + '/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<title>DHGT</title><main>DHGT</main>' }),
  );

// 禁用脚本后，浏览器会等待外链图片加载。每个新页面都要单独注册图片响应。
export const mockArticleImages = (page: Page, width = 800, height = 600) =>
  page.route('https://mmbiz.qpic.cn/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="gray"/></svg>`,
    }),
  );

export async function openClub(page: Page, link: Locator, target: string) {
  const origin = page.url();
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('href', club + target);
  const popup = page.context().waitForEvent('page');
  await link.click();
  const external = await popup;
  await expect(external).toHaveURL(club + target);
  expect(await external.evaluate(() => window.opener === null)).toBe(true);
  await external.close();
  await expect(page).toHaveURL(origin);
  await expect(
    page.locator('.article-cover, .article-shade, img[style*="project-visual"]'),
  ).toHaveCount(0);
}

// The live catalogue currently contains only external stories. For local animation
// tests, point a single row at its retained, same-origin article before the click.
// This leaves the app's loader, history, transition events and rendering intact.
export async function openLocalStory(link: Locator) {
  await link.evaluate((a: HTMLAnchorElement) => {
    a.href = a.pathname;
    for (const attr of ['target', 'rel', 'data-astro-reload']) a.removeAttribute(attr);
    a.dataset.articleLink = '';
    if (a.pathname.endsWith('/20260926-ukkgj5/')) a.dataset.articleToc = '';
  });
  await link.click();
}
