import { test, expect, type Page } from '@playwright/test';
import type { TransitionBeforeSwapEvent } from 'astro:transitions/client';

interface Sample {
  direction: string;
  motion?: string;
  outgoingScroll: number;
  snapshot?: string[];
  old: string | null;
  next: string | null;
}
const samples = (page: Page) =>
  page.evaluate(() => (window as unknown as { routeSamples: Sample[] }).routeSamples);

async function observeSwaps(page: Page) {
  await page.evaluate(() => {
    const log: Sample[] = [];
    Object.assign(window, { routeSamples: log });
    const image = (doc: Document) =>
      doc.querySelector<HTMLImageElement>('img[style*="project-visual"]')?.getAttribute('src') ??
      null;
    document.addEventListener('astro:before-swap', (e) => {
      const event = e as TransitionBeforeSwapEvent;
      const sample: Sample = {
        direction: event.direction,
        outgoingScroll: scrollY,
        motion: event.newDocument.documentElement.dataset.motion,
        old: image(document),
        next: image(event.newDocument),
      };
      log.push(sample);
      void event.viewTransition.ready.then(
        () => {
          const root = document.documentElement;
          const old = getComputedStyle(root, '::view-transition-old(project-visual)');
          const next = getComputedStyle(root, '::view-transition-new(project-visual)');
          const page = getComputedStyle(root, '::view-transition-new(page-content)');
          sample.snapshot = [
            old.animationName,
            next.animationName,
            next.animationDuration,
            page.animationDuration,
          ];
        },
        () => {},
      );
    });
  });
}

for (const [path, project, attr] of [
  ['/en/', 'flash', 'shared-trigger'],
  ['/projects/', 'republica', 'shared-link'],
  ['/en/projects/', 'flash', 'shared-link'],
]) {
  test(`${project} from ${path} shares its image both ways and restores the originating link on history travel`, async ({
    page,
  }) => {
    await page.goto(path);
    await observeSwaps(page);
    const link = page.locator(`[data-${attr}="${project}"]`).first();
    const target = new URL((await link.getAttribute('href'))!, page.url()).pathname;
    await link.scrollIntoViewIfNeeded();
    await page.evaluate(() => history.replaceState({ ...history.state, preserved: 'listing' }, ''));
    await link.click();
    await expect(page).toHaveURL(new RegExp(target + '$'));
    await expect.poll(() => samples(page)).toHaveLength(1);
    await expect
      .poll(async () => (await samples(page))[0]?.snapshot)
      .toEqual(['project-out', 'project-in', '0.48s', '0.4s']);
    const [forward] = await samples(page);
    expect(forward).toMatchObject({ direction: 'forward', motion: 'project' });
    expect(forward.old).toBeTruthy();
    expect(forward.next).toBeTruthy();

    // Use the real history traversal, where Astro supplies no source element.
    await page.goBack();
    await expect(link).toBeFocused();
    expect(await page.evaluate(() => history.state.preserved)).toBe('listing');
    await expect
      .poll(() => page.evaluate(() => window.scrollY))
      .toBeCloseTo(forward.outgoingScroll, -1);
    await expect
      .poll(async () => (await samples(page))[1]?.snapshot)
      .toEqual(['project-out', 'project-in', '0.48s', '0.3s']);
    await page.goForward();
    await expect(page).toHaveURL(new RegExp(target + '$'));
    await expect.poll(() => samples(page)).toHaveLength(3);
    const [, back, revisit] = await samples(page);
    expect(back).toMatchObject({
      direction: 'back',
      motion: 'project',
      old: forward.next,
      next: forward.old,
    });
    expect(revisit).toMatchObject({
      direction: forward.direction,
      motion: forward.motion,
      old: forward.old,
      next: forward.next,
    });
    await expect(page.locator('img[style*="project-visual"]')).toHaveCount(0);
  });
}

test('a language change keeps its fragment and never borrows the project snapshot', async ({
  page,
}) => {
  await page.goto('/en/about/#contact');
  await observeSwaps(page);
  const language = page.locator('a[data-lang-toggle]');
  // Activate the existing language link without scrolling the reading position
  // back to the header to operate its menu.
  await language.evaluate((link: HTMLAnchorElement) => link.click());
  await expect(page).toHaveURL('/about/#contact');
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN');
  await expect.poll(() => samples(page)).toHaveLength(1);
  expect((await samples(page))[0]).toMatchObject({ motion: 'language', old: null, next: null });
  await page.goBack();
  await expect(page).toHaveURL(/\/en\/about\/#contact$/);
  await expect.poll(() => samples(page)).toHaveLength(2);
  expect((await samples(page))[1]).toMatchObject({ motion: 'language', old: null, next: null });
});

test('switching to reduced motion while a project moves settles its image and preserves browser history', async ({
  page,
}) => {
  await page.goto('/');
  await observeSwaps(page);
  const trigger = page.locator('[data-shared-trigger="flash"]');
  await trigger.click();
  await expect.poll(() => samples(page)).toHaveLength(1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(page.locator('img[style*="project-visual"]')).toHaveCount(0);
  await page.goBack();
  await expect(trigger).toBeFocused();
  expect((await samples(page))[1]).toMatchObject({ old: null, next: null });
});

test('project links and history focus still work without the native view transition API', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(Document.prototype, 'startViewTransition');
  });
  await page.goto('/en/');
  await observeSwaps(page);
  const link = page.locator('[data-shared-link="flash"]');
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/en\/flash\/$/);
  await page.goBack();
  await expect(link).toBeFocused();
  for (const sample of await samples(page)) expect(sample).toMatchObject({ old: null, next: null });
});

test('choosing another project during preparation leaves a single correct snapshot and history entry', async ({
  page,
}) => {
  await page.goto('/en/projects/');
  await observeSwaps(page);
  const nextProject = page.locator('[data-shared-link="republica"]');
  const nextImage = await nextProject.locator('img').getAttribute('src');
  expect(nextImage).toBeTruthy();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.evaluate(() => {
    document.addEventListener(
      'astro:before-preparation',
      () => {
        queueMicrotask(() =>
          document.querySelector<HTMLAnchorElement>('[data-shared-link="republica"]')!.click(),
        );
      },
      { once: true },
    );
  });
  await page.locator('[data-shared-link="flash"]').click();
  await expect(page).toHaveURL(/\/en\/republica\/$/);
  const log = await samples(page);
  expect(log).toHaveLength(1);
  expect(log[0].old).toBe(nextImage);
  await expect(page.locator('img[style*="project-visual"]')).toHaveCount(0);
  await page.goBack();
  await expect(page.locator('[data-shared-link="republica"]')).toBeFocused();
  expect(errors).toEqual([]);
});
