import { expect, test, type Page } from '@playwright/test';

type BrandStep = { group: string; effect: string; delay: number; origin: string };
declare global {
  interface Window {
    brandSteps: BrandStep[];
  }
}

async function watchBrandMotion(page: Page) {
  await page.addInitScript(() => {
    window.brandSteps = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      const animation = animate.call(this, frames, options);
      if (this instanceof HTMLElement && this.hasAttribute('data-scroll-step')) {
        window.brandSteps.push({
          group: this.closest<HTMLElement>('[data-scroll-key]')?.dataset.scrollKey ?? '',
          effect: this.dataset.scrollEffect ?? '',
          delay: Number(animation.effect?.getTiming().delay),
          origin: getComputedStyle(this).getPropertyValue('--step-from').trim(),
        });
      }
      return animation;
    };
  });
}

function readSteps(page: Page, key: string) {
  return page.evaluate((group) => window.brandSteps.filter((entry) => entry.group === group), key);
}

test('Flash keeps its links available as the caption and four platform rules draw in', async ({
  page,
}) => {
  await watchBrandMotion(page);
  await page.setViewportSize({ width: 1200, height: 740 });
  await page.goto('/en/flash/');
  await expect(page.getByRole('link', { name: 'Paper testing updates' })).toBeVisible();
  await expect(page.locator('.product-copy .status')).toContainText('Public testing');
  await expect.poll(() => readSteps(page, 'flash-caption')).toHaveLength(1);
  await page.locator('.platform-grid').scrollIntoViewIfNeeded();
  await expect.poll(() => readSteps(page, 'flash-platforms')).toHaveLength(4);
  const lines = await readSteps(page, 'flash-platforms');
  expect(lines.every((line) => line.effect === 'line')).toBe(true);
  expect(new Set(lines.map((line) => line.delay)).size).toBe(4);
});

test('Cloud Republic settles the game frame and deals its three cards once', async ({ page }) => {
  await watchBrandMotion(page);
  await page.setViewportSize({ width: 1200, height: 740 });
  await page.goto('/republica/');
  await page.locator('.game-screen').scrollIntoViewIfNeeded();
  await expect.poll(() => readSteps(page, 'republica-screen')).toHaveLength(1);
  const deck = page.locator('[data-scroll-key="republica-cards"]');
  await deck.scrollIntoViewIfNeeded();
  await expect.poll(() => readSteps(page, 'republica-cards')).toHaveLength(3);
  const cards = await readSteps(page, 'republica-cards');
  expect(cards.every((card) => card.effect === 'deal')).toBe(true);
  expect(new Set(cards.map((card) => card.delay)).size).toBe(3);
  await page.locator('h1').scrollIntoViewIfNeeded();
  await deck.scrollIntoViewIfNeeded();
  await expect.poll(() => readSteps(page, 'republica-cards')).toHaveLength(3);
});

test('DHGT sends its bands in from the outer edge, mirrored in Arabic and halved on mobile', async ({
  page,
}) => {
  await watchBrandMotion(page);
  for (const [lang, width, origin] of [
    ['en', 1200, 'translateX(72px)'],
    ['ar', 1200, 'translateX(-72px)'],
    ['en', 390, 'translateX(36px)'],
    ['ar', 390, 'translateX(-36px)'],
  ] as const) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/' + lang + '/dhgt/');
    const bands = () => readSteps(page, 'dhgt-speed');
    await expect.poll(bands).toHaveLength(4);
    expect(
      (await bands()).every((band) => band.effect === 'settle' && band.origin === origin),
    ).toBe(true);
    expect(
      await page.locator('.club-slab img').evaluate((photo) => photo.getAnimations().length),
    ).toBe(0);
  }
});

test('brand art stays in its final state when reduced motion is enabled', async ({ page }) => {
  await watchBrandMotion(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/ar/dhgt/');
  await expect(page.locator('.club-band').first()).toBeVisible();
  expect(await readSteps(page, 'dhgt-speed')).toEqual([]);
  expect(
    await page
      .locator('.club-band')
      .first()
      .evaluate((band) => getComputedStyle(band).transform),
  ).toBe('none');
  await page.goto('/en/republica/');
  await page.locator('[data-scroll-key="republica-cards"]').scrollIntoViewIfNeeded();
  await expect(page.locator('.feature h3').first()).toBeVisible();
  expect(await readSteps(page, 'republica-cards')).toEqual([]);
});
