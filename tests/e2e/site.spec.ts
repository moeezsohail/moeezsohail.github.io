import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

const dock = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Applications' }).getByRole('link', {
    name
  });
/** Loads a page and waits until its handlers are attached. */
async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('html[data-ready]')).toBeAttached();
}
const win = (page: Page, name: string) =>
  page.getByRole('region', { name, exact: true });

test('the desktop starts with no windows and five dock apps', async ({
  page
}) => {
  await open(page, '/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Moeez Sohail'
  );
  await expect(page.locator('.window')).toHaveCount(0);
  await expect(
    page.getByRole('navigation', { name: 'Applications' }).getByRole('link')
  ).toHaveText(['Photos', 'Films', 'Projects', 'About', 'Résumé']);
});

test('dock navigation changes the URL and history works', async ({ page }) => {
  await open(page, '/');
  await dock(page, 'Projects').click();
  await expect(page).toHaveURL('/projects/');
  await expect(win(page, 'Projects')).toBeVisible();
  await dock(page, 'About').click();
  await expect(page).toHaveURL('/about/');
  await expect(win(page, 'About')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL('/projects/');
  await expect(win(page, 'Projects')).toHaveAttribute('data-focused', 'true');
});

test('photo lightbox steps with the keyboard and closes', async ({ page }) => {
  await open(page, '/photos/');
  await page.getByRole('link', { name: /Blue-hour ridge/ }).click();
  const viewer = page.getByRole('dialog', { name: 'Photograph viewer' });
  await expect(viewer).toBeVisible();
  await expect(page).toHaveURL('/photos/blue-hour-ridge/');
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL('/photos/first-light/');
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(page).toHaveURL('/photos/');
});

test('deep links open the right content', async ({ page }) => {
  await open(page, '/photos/long-shadows/');
  await expect(
    page.getByRole('dialog').getByRole('heading', { name: 'Long shadows' })
  ).toBeVisible();
  await open(page, '/films/film-evening-light/');
  await expect(
    win(page, 'Films').getByRole('heading', { name: 'Evening light' })
  ).toBeVisible();
});

test('unknown addresses show the not-found page', async ({ page }) => {
  const response = await page.goto('/photos/nope/');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Page not found'
  );
});

test('films play, seek and stop when their window goes away', async ({
  page
}) => {
  await open(page, '/films/');
  const video = page.locator('video');
  const paused = () => video.evaluate((v: HTMLVideoElement) => v.paused);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(paused).toBe(false);
  await page.getByRole('button', { name: 'Ending' }).click();
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(7.9);
  await dock(page, 'About').click();
  await expect(page).toHaveURL('/about/');
  await page.evaluate(() => history.pushState(null, '', '/'));
  await expect.poll(paused).toBe(true);
});

test.describe('window controls', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop only');

  test('windows stack, drag, maximize, minimize and close', async ({
    page
  }) => {
    await open(page, '/about/');
    const about = win(page, 'About');
    const before = (await about.boundingBox())!;
    await page.mouse.move(before.x + 80, before.y + 20);
    await page.mouse.down();
    await page.mouse.move(before.x + 180, before.y + 60, { steps: 4 });
    await page.mouse.up();
    expect((await about.boundingBox())!.x).toBeCloseTo(before.x + 100, 0);

    await page.getByRole('button', { name: 'Maximize About' }).click();
    expect((await about.boundingBox())!.width).toBeGreaterThan(1200);
    await page.keyboard.press('Escape');
    expect((await about.boundingBox())!.width).toBeLessThan(800);

    await dock(page, 'Projects').click();
    await expect(win(page, 'Projects')).toHaveAttribute('data-focused', 'true');
    await page.getByRole('button', { name: 'Minimize Projects' }).click();
    await expect(win(page, 'Projects')).toBeHidden();
    await expect(page).toHaveURL('/about/');
    await page.getByRole('button', { name: 'Close About' }).click();
    await expect(about).toHaveCount(0);
    await expect(page).toHaveURL('/');
    await expect(page.locator('.window:visible')).toHaveCount(0);
  });

  test('keyboard shortcuts and the command palette open apps', async ({
    page
  }) => {
    await open(page, '/');
    await page.keyboard.press('Alt+Digit3');
    await expect(page).toHaveURL('/projects/');
    await page.keyboard.press('ControlOrMeta+k');
    await page.getByRole('textbox', { name: 'Search commands' }).fill('résu');
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/resume/');
    await expect(win(page, 'Résumé')).toBeFocused();
  });

  test('printing shows only the résumé', async ({ page }) => {
    await open(page, '/resume/');
    await page.emulateMedia({ media: 'print' });
    await expect(win(page, 'Résumé')).toBeVisible();
    await expect(page.getByRole('navigation')).toBeHidden();
  });
});

test('mobile shows one full page and a bottom bar', async ({
  page,
  isMobile
}) => {
  test.skip(!isMobile, 'mobile only');
  await open(page, '/about/');
  await dock(page, 'Projects').click();
  await expect(win(page, 'Projects')).toBeVisible();
  await expect(win(page, 'About')).toBeHidden();
  const nav = (await page.getByRole('navigation').boundingBox())!;
  const view = page.viewportSize()!;
  expect(nav.width).toBe(view.width);
  expect(nav.y + nav.height).toBeCloseTo(view.height, 0);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(view.width);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('routes are prerendered and navigable', async ({ page }) => {
    await page.goto('/projects/');
    await expect(win(page, 'Projects')).toContainText('Humza Prints');
    await dock(page, 'About').click();
    await expect(win(page, 'About')).toContainText('Cvent');
  });
});

for (const path of [
  '/',
  '/photos/',
  '/photos/first-light/',
  '/films/',
  '/projects/',
  '/about/',
  '/resume/'
]) {
  test(`no accessibility violations on ${path}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(path);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target)}`)
    ).toEqual([]);
  });
}

test('metadata uses the custom domain on every route', async ({
  page,
  request
}) => {
  for (const path of ['/', '/projects/', '/photos/first-light/']) {
    await page.goto(path);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      new RegExp(`^https://moeezsohail\\.com${path.replace(/\/$/, '/?')}$`)
    );
  }
  const sitemap = await (await request.get('/sitemap.xml')).text();
  expect(sitemap).toContain('https://moeezsohail.com/films/film-ridge-pass/');
  expect(sitemap).not.toContain('github.io');
});
