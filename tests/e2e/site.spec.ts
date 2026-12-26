import { expect, test, type Page } from '@playwright/test';

const origin = 'https://moeezsohail.com';

async function expectEveryProjectVisible(page: Page) {
  const cards = page.locator('#projects ul.mt-8 > li');
  await expect(cards).not.toHaveCount(0);
  for (const card of await cards.all()) {
    await card.scrollIntoViewIfNeeded();
    await expect(card).toHaveCSS('opacity', '1');
  }
}

test('project cards stay visible after filtering and resetting', async ({
  page
}) => {
  await page.goto('/');
  await expectEveryProjectVisible(page);
  const total = await page.locator('#projects ul.mt-8 > li').count();

  for (const filter of ['Commerce', 'Collaboration']) {
    await page.getByRole('button', { name: filter, exact: true }).click();
    await expectEveryProjectVisible(page);
    await page.getByRole('button', { name: 'All', exact: true }).click();
    await expect(page.locator('#projects ul.mt-8 > li')).toHaveCount(total);
    await expectEveryProjectVisible(page);
  }
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('page content is visible', async ({ page }) => {
    await page.goto('/');
    for (const id of ['about', 'projects', 'experience', 'education']) {
      await expect(page.locator(`#${id}`)).toHaveCSS('opacity', '1');
    }
  });
});

test('metadata points at the custom domain', async ({ page, request }) => {
  await page.goto('/');
  const canonical = page.locator('link[rel="canonical"]');
  await expect(canonical).toHaveAttribute('href', origin);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute(
    'content',
    origin
  );
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    'content',
    `${origin}/profile_pic.jpeg`
  );
  expect(await page.content()).not.toContain('moeezsohail.github.io');

  const robots = await request.get('/robots.txt');
  expect(await robots.text()).toContain(`Sitemap: ${origin}/sitemap.xml`);
  const sitemap = await request.get('/sitemap.xml');
  expect(await sitemap.text()).toContain(`<loc>${origin}</loc>`);
});
