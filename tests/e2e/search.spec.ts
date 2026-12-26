import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

// Film, photo and caption expectations are the synthetic media from
// `pnpm media:fixtures`; the rest is the site's own published text.

async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('html[data-ready]')).toBeAttached();
}
const box = (page: Page) => page.getByRole('combobox', { name: 'Search' });
const options = (page: Page) =>
  page.getByRole('listbox', { name: 'Results' }).getByRole('option');

async function find(page: Page, query: string) {
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await box(page).fill(query);
}
const top = (page: Page) => options(page).first();

for (const [query, type, title, url] of [
  ['TripSova', 'Project', 'TripSova', '/projects/tripsova/'],
  [
    'Mission Control',
    'Project',
    'Mission Control',
    '/projects/mission-control/'
  ],
  ['LocalLens', 'Project', 'LocalLens', '/projects/locallens/'],
  ['Ridge pass', 'Film', 'Ridge pass', '/films/film-ridge-pass/'],
  ['Long shadows', 'Photo', 'Long shadows', '/photos/long-shadows/'],
  ['AI-native engineering decisions', 'About', 'About Moeez Sohail', '/about/'],
  ['Cvent Dropwizard', 'Résumé', 'Résumé', '/resume/']
]) {
  test(`“${query}” opens ${url}`, async ({ page }) => {
    await open(page, '/');
    await find(page, query);
    const result = options(page).filter({ hasText: title }).first();
    await expect(result).toContainText(type);
    await expect(result).toHaveAttribute('href', url);
    await result.click();
    await expect(page).toHaveURL(url);
    await expect(page.getByRole('dialog', { name: 'Search' })).toHaveCount(0);
  });
}

test('photo categories and descriptions are searchable', async ({ page }) => {
  await open(page, '/');
  await find(page, 'automotive');
  await expect(
    options(page).filter({ hasText: 'Evening road' })
  ).toHaveAttribute('href', '/photos/evening-road/');
  await box(page).fill('drawn layered hills quiet valley');
  await expect(top(page)).toContainText('Quiet valley');
});

test('a caption match starts the film at that moment', async ({ page }) => {
  await open(page, '/');
  await find(page, 'zoom over drawn hills');
  const result = options(page).filter({ hasText: '0:06' });
  await expect(result).toContainText('Ridge pass');
  await result.click();
  await expect(page).toHaveURL('/films/film-ridge-pass/?t=6');
  await expect(page.locator('.player-clock')).toContainText('0:06 /');
  const video = page.locator('video');
  await page.getByRole('button', { name: /^Play Ridge pass/ }).click();
  await expect
    .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(6);
});

test('Back, Forward and a first-moment match move the film', async ({
  page
}) => {
  await open(page, '/');
  const clock = page.locator('.player-clock');
  await find(page, 'zoom over drawn hills');
  await options(page).filter({ hasText: '0:06' }).click();
  await expect(clock).toContainText('0:06 /');
  await find(page, 'clip is silent');
  await options(page).filter({ hasText: '0:00' }).click();
  await expect(page).toHaveURL('/films/film-ridge-pass/?t=0');
  await expect(clock).toContainText('0:00 /');
  await page.goBack();
  await expect(clock).toContainText('0:06 /');
  await page.goForward();
  await expect(clock).toContainText('0:00 /');
});

test('a link to a moment works when loaded directly', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await open(page, '/films/film-ridge-pass/?t=6');
  await expect(page.locator('.player-clock')).toContainText('0:06 /');
  expect(errors).toEqual([]);
});

test('the résumé result offers the page and the PDF', async ({
  page,
  request
}) => {
  await open(page, '/');
  for (const query of ['resume', 'résumé', 'Java', 'AWS', 'Cvent']) {
    if (await box(page).isVisible()) await box(page).fill(query);
    else await find(page, query);
    await expect(
      options(page).filter({ hasText: 'Experience, projects' })
    ).toHaveAttribute('href', '/resume/');
  }
  const pdf = options(page).filter({ hasText: 'Download résumé (PDF)' });
  await expect(pdf).toHaveAttribute('href', '/Moeez-Sohail-Resume.pdf');
  const download = page.waitForEvent('download');
  await pdf.click();
  expect((await download).suggestedFilename()).toBe('Moeez-Sohail-Resume.pdf');
  expect((await request.get('/Moeez-Sohail-Resume.pdf')).ok()).toBe(true);
});

test('keyboard moves through results and opens one', async ({ page }) => {
  await open(page, '/');
  await page.keyboard.press('ControlOrMeta+k');
  await box(page).fill('TripSova');
  const selected = page.getByRole('option', { selected: true });
  await expect(top(page)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowDown');
  await expect(options(page).nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('ArrowUp');
  await expect(options(page).last()).toHaveAttribute('aria-selected', 'true');
  await expect(selected).toBeInViewport();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/projects/tripsova/');
  await expect(
    page.getByRole('region', { name: 'Projects', exact: true })
  ).toBeFocused();
});

test('clear, the empty state and Escape', async ({ page }) => {
  await open(page, '/');
  await find(page, 'zzqx');
  await expect(page.getByText('Nothing matches “zzqx”')).toBeVisible();
  await expect(options(page)).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/');
  await page.getByRole('button', { name: 'Clear search' }).click();
  await expect(box(page)).toHaveValue('');
  await expect(box(page)).toBeFocused();
  // With nothing typed, the commands are offered.
  await expect(options(page).first()).toHaveText('Open Projects');
  await page.keyboard.press('Escape');
  await expect(box(page)).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Search', exact: true })
  ).toBeFocused();
});

test('text that no page shows is not indexed', async ({ request }) => {
  const index = await (await request.get('/search-index.json')).text();
  expect(index).not.toMatch(/videoai|humza|wp-ridge|case stud/i);
});

test('a failed index request can be retried', async ({ page }) => {
  await page.route('**/search-index.json', (route) => route.abort());
  await open(page, '/');
  await find(page, 'TripSova');
  await expect(page.getByText('Search couldn’t load.')).toBeVisible();
  await page.unroute('**/search-index.json');
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(top(page)).toContainText('TripSova');
});

test('search fills a phone screen and closes by button', async ({
  page,
  isMobile
}) => {
  test.skip(!isMobile, 'mobile only');
  await open(page, '/resume/');
  await find(page, 'a');
  const dialog = page.getByRole('dialog', { name: 'Search' });
  const view = page.viewportSize()!;
  const size = (await dialog.boundingBox())!;
  expect(size.width).toBe(view.width);
  expect(size.height).toBeCloseTo(view.height, 0);
  for (const control of await dialog.getByRole('button').all()) {
    expect((await control.boundingBox())!.height).toBeGreaterThanOrEqual(43.5);
  }
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(dialog).toHaveCount(0);
});

test('search results have no accessibility violations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '/');
  await find(page, 'resume');
  await expect(top(page)).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target)}`)
  ).toEqual([]);
});

test('the former VideoAI address leads to LocalLens', async ({ page }) => {
  await page.goto('/projects/videoai/');
  await expect(page).toHaveURL('/projects/locallens/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('LocalLens');
  // A client-side move can leave a second, identical tag behind.
  await expect(page.locator('link[rel="canonical"]').last()).toHaveAttribute(
    'href',
    'https://moeezsohail.com/projects/locallens/'
  );
  await expect(page).toHaveTitle(
    'LocalLens — Local-first AI video discovery — Moeez Sohail'
  );
});
