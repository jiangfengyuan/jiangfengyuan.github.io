import { openLocalStory } from './dhgt-fixtures';
import { test, expect, type Page } from '@playwright/test';

// Opening an article from a Writing list (src/scripts/article-open.ts).
const withCover = '20261017-SGGP26';
const withoutCover = '20260926-ukkgj5';

const entering = (page: Page) =>
  page.evaluate(() => document.documentElement.hasAttribute('data-article-enter'));

// Nothing from the entrance may outlive it.
async function expectSettled(page: Page, title: string) {
  await expect.poll(() => entering(page), { timeout: 10_000 }).toBe(false);
  await expect(page.locator('.article-cover, .article-shade')).toHaveCount(0);
  const h1 = page.locator('.article-header h1');
  await expect(h1).toHaveText(title);
  await expect(h1).not.toHaveAttribute('aria-label');
  await expect(h1.locator('.article-char')).toHaveCount(0);
  await expect(page.locator('.article-content')).toHaveCSS('opacity', '1');
  expect(
    await page.evaluate(
      () =>
        document
          .getAnimations()
          .filter((a) =>
            (a.effect as KeyframeEffect | null)?.target?.closest('.article-main, .article-cover'),
          ).length,
    ),
  ).toBe(0);
}

test('opening an article plays the staged entrance and leaves the page clean', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/blog/');
  const link = page.locator(`.post-row h3 a[href*="${withCover}"]`);
  const title = (await link.textContent())!.trim();
  await openLocalStory(link);

  // The cover slides in over the list before the article replaces it.
  await expect(page.locator('.article-cover')).toHaveCount(1);
  await expect(page).toHaveURL(new RegExp(`/blog/${withCover}/$`));
  await expect.poll(() => entering(page)).toBe(true);
  await expect(page.locator('.article-header h1')).toHaveAttribute('aria-label', title);
  // The cover image is uncovered by its own animation once the headline has risen.
  await expect
    .poll(() =>
      page.evaluate(() =>
        document
          .getAnimations()
          .some((a) => (a.effect as KeyframeEffect | null)?.target?.matches('.article-main > img')),
      ),
    )
    .toBe(true);
  await expectSettled(page, title);

  // Only one history entry, even though the click opened a layer first.
  await page.goBack();
  await expect(page).toHaveURL(/\/blog\/$/);
  expect(errors).toEqual([]);
});

test('opening recent writing directly from the home page loads the article entrance on demand', async ({
  page,
}) => {
  await page.goto('/en/');
  const link = page.locator('main .post-row h3 a').first();
  const title = (await link.textContent())!.trim();
  await openLocalStory(link);
  await expect(page.locator('.article-cover')).toHaveCount(1);
  await expect(page).toHaveURL(/\/en\/blog\/[^/]+\/$/);
  await expectSettled(page, title);
});

test('going back mid-entrance cancels it, and it replays afterwards', async ({ page }) => {
  await page.goto('/en/blog/');
  const link = page.locator(`.post-row h3 a[href*="${withoutCover}"]`);
  const title = (await link.textContent())!.trim();
  await openLocalStory(link);
  await expect.poll(() => entering(page)).toBe(true);
  await page.goBack();
  await expect(page).toHaveURL(/\/en\/blog\/$/);
  await expect(page.locator('.article-cover, .article-shade')).toHaveCount(0);
  expect(await entering(page)).toBe(false);

  await openLocalStory(link);
  await expect(page).toHaveURL(new RegExp(`/en/blog/${withoutCover}/$`));
  await expectSettled(page, title);
});

test('the cover blocks further clicks on the list while it slides in', async ({ page }) => {
  await page.goto('/blog/');
  const link = page.locator(`.post-row h3 a[href*="${withCover}"]`);
  const box = (await link.boundingBox())!;
  await openLocalStory(link);
  await page.mouse.click(box.x + 10, box.y + box.height / 2);
  await page.mouse.click(box.x + 10, box.y + box.height / 2);
  await expect(page.locator('.article-cover')).toHaveCount(1);
  await expect(page).toHaveURL(new RegExp(`/blog/${withCover}/$`));
  await expectSettled(page, (await page.locator('.article-header h1').textContent())!.trim());
});

test('reduced motion opens the article in its final state', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const link = page.locator('.post-row h3 a').first();
  const title = (await link.textContent())!.trim();
  await openLocalStory(link);
  await expect(page).toHaveURL(/\/blog\/[^/]+\/$/);
  expect(await entering(page)).toBe(false);
  await expect(page.locator('.article-cover')).toHaveCount(0);
  await expect(page.locator('.article-header h1')).toHaveText(title);
  await expect(page.locator('.article-content')).toHaveCSS('opacity', '1');
});

test('the article loads even if the cover animation never finishes', async ({ page }) => {
  await page.goto('/blog/');
  const link = page.locator(`.post-row h3 a[href*="${withCover}"]`);
  const title = (await link.textContent())!.trim();
  await openLocalStory(link);
  // Freeze the slide-in, as a hidden tab would.
  await page.waitForFunction(
    () => document.querySelector('.article-cover')?.getAnimations().length,
  );
  await page.evaluate(() => document.getAnimations().forEach((a) => a.pause()));
  await expect(page).toHaveURL(new RegExp(`/blog/${withCover}/$`), { timeout: 3_000 });
  await expectSettled(page, title);
});

test('hiding the tab mid-entrance shows the finished article', async ({ page }) => {
  await page.goto('/blog/');
  const link = page.locator(`.post-row h3 a[href*="${withCover}"]`);
  const title = (await link.textContent())!.trim();
  await openLocalStory(link);
  await expect.poll(() => entering(page)).toBe(true);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  expect(await entering(page)).toBe(false);
  await expect(page.locator('.article-cover, .article-shade')).toHaveCount(0);
  await expect(page.locator('.article-header h1')).toHaveText(title);
  await expect(page.locator('.article-content')).toHaveCSS('opacity', '1');
});

test('the article swaps in under the cover without a painted view transition', async ({ page }) => {
  // A painted transition layers the old <main> above the cover, so the list flashes through.
  await page.addInitScript(() => {
    const start = document.startViewTransition?.bind(document);
    if (!start) return;
    const w = window as unknown as { painted: number };
    w.painted = 0;
    document.startViewTransition = ((update: ViewTransitionUpdateCallback) => {
      const transition = start(update);
      transition.ready.then(
        () => w.painted++,
        () => {},
      );
      return transition;
    }) as typeof document.startViewTransition;
  });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/blog/');
  const link = page.locator(`.post-row h3 a[href*="${withCover}"]`);
  const title = (await link.textContent())!.trim();
  await openLocalStory(link);
  await expect(page).toHaveURL(new RegExp(`/blog/${withCover}/$`));
  await expectSettled(page, title);
  expect(await page.evaluate(() => (window as unknown as { painted: number }).painted)).toBe(0);
});
