import { openLocalStory } from './dhgt-fixtures';
import { expect, test } from '@playwright/test';

test('the writing divider draws once while scrolling or returning from a story', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.addInitScript(() => {
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      if (this.matches('[data-scroll-key="writing"] [data-scroll-effect="line"]')) {
        const key = 'writing-divider-plays';
        sessionStorage.setItem(key, String(Number(sessionStorage.getItem(key)) + 1));
      }
      return animate.apply(this, args);
    };
  });
  await page.goto('/en/');
  const section = page.locator('section[aria-labelledby="writing-heading"]');
  const playCount = () =>
    page.evaluate(() => Number(sessionStorage.getItem('writing-divider-plays')));
  expect(await playCount()).toBe(0);
  await section.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await expect.poll(playCount).toBe(1);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await section.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await openLocalStory(section.locator('h3 a').first());
  await expect(page).toHaveURL(/\/en\/blog\/.+\//);
  await page.goBack();
  await expect(section.locator('h3').first()).toBeVisible();
  await section.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
  await page.evaluate(() => new Promise(requestAnimationFrame));
  expect(await playCount()).toBe(1);
});

test('the cover moves in separate scroll layers and becomes static with reduced motion', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.goto('/');
  const device = page.locator('.cover-device');
  const sheets = page.locator('.cover-sheet');
  await expect(page.locator('.cover')).toHaveAttribute('data-cover-depth', '');
  const translate = (el: Element) => getComputedStyle(el).translate;
  const atTop = await device.evaluate(translate);
  await page.evaluate(() => scrollTo({ top: 180, behavior: 'instant' }));
  if (await page.evaluate(() => CSS.supports('animation-timeline', 'scroll()'))) {
    await expect.poll(() => device.evaluate(translate)).not.toBe(atTop);
    expect(await sheets.evaluate(translate)).not.toBe(await device.evaluate(translate));
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => device.evaluate(translate)).toBe('none');
  expect(await sheets.evaluate(translate)).toBe('none');
  await expect(page.locator('.cover-primary')).toBeVisible();
});
