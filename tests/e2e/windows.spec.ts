import { expect, type Locator, type Page, test } from '@playwright/test';

const screen = { width: 1440, height: 900 };
const halves = {
  left: { x: 20, y: 58, width: 695, height: 730 },
  right: { x: 725, y: 58, width: 695, height: 730 },
  max: { x: 20, y: 58, width: 1400, height: 730 }
};

async function open(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('html[data-ready]')).toBeAttached();
}
const win = (page: Page, name: string) =>
  page.getByRole('region', { name, exact: true });
const dock = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: 'Applications' })
    .getByRole('link', { name });
const rect = async (element: Locator) => (await element.boundingBox())!;

/** Waits for a window to settle on a rectangle, to the nearest pixel. */
async function expectRect(
  element: Locator,
  expected: Partial<typeof halves.max>
) {
  await expect
    .poll(async () => {
      const box = await rect(element);
      return Object.fromEntries(
        Object.keys(expected).map((key) => [
          key,
          Math.round(box[key as keyof typeof box])
        ])
      );
    })
    .toEqual(
      Object.fromEntries(
        Object.entries(expected).map(([key, value]) => [key, Math.round(value)])
      )
    );
}

/** Presses on a window's title bar, clear of its buttons, and travels. */
async function grab(page: Page, window: Locator, x: number, y: number) {
  const bar = await rect(window.locator('.titlebar'));
  await page.mouse.move(bar.x + 120, bar.y + 20);
  await page.mouse.down();
  await page.mouse.move(x, y, { steps: 6 });
}
async function drag(page: Page, window: Locator, x: number, y: number) {
  await grab(page, window, x, y);
  await page.mouse.up();
}

/** Drags one resize handle by the given travel. */
async function pull(
  page: Page,
  window: Locator,
  edge: string,
  dx: number,
  dy: number
) {
  const handle = await rect(window.locator(`.resize[data-edge="${edge}"]`));
  const x = handle.x + handle.width / 2;
  const y = handle.y + handle.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 6 });
  await page.mouse.up();
}

test.describe('desktop window management', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop only');
  test.use({
    viewport: screen,
    contextOptions: { reducedMotion: 'reduce' }
  });

  for (const [zone, x, y] of [
    ['left', 2, 400],
    ['right', screen.width - 2, 400],
    ['max', 700, 2]
  ] as const) {
    test(`dragging to the ${zone} edge previews, then snaps`, async ({
      page
    }) => {
      await open(page, '/about/');
      const about = win(page, 'About');
      const preview = page.locator('.snap-preview');
      const before = await rect(about);

      await grab(page, about, x, y);
      await expect(preview).toHaveAttribute('data-zone', zone);
      await expectRect(preview, halves[zone]);
      await page.mouse.up();

      await expect(preview).toHaveCount(0);
      await expectRect(about, halves[zone]);
      await expect(about).toHaveAttribute('data-focused', 'true');

      // Escape returns it to exactly where it floated.
      await page.keyboard.press('Escape');
      await expectRect(about, before);
    });
  }

  test('moving a window near an edge does not snap it', async ({ page }) => {
    await open(page, '/about/');
    const about = win(page, 'About');
    await grab(page, about, 30, 400);
    await expect(page.locator('.snap-preview')).toHaveCount(0);
    await page.mouse.up();
    await expect(about).not.toHaveAttribute('data-snap');
    expect((await rect(about)).width).toBe(680);
  });

  test('a click on the title bar moves nothing', async ({ page }) => {
    await open(page, '/about/');
    const about = win(page, 'About');
    const before = await rect(about);
    await about.locator('.titlebar').click({ position: { x: 100, y: 20 } });
    await expectRect(about, before);
    await expect(about).not.toHaveAttribute('data-placed');
  });

  test('dragging a snapped window away restores its size', async ({ page }) => {
    await open(page, '/about/');
    const about = win(page, 'About');
    await drag(page, about, 2, 400);
    await expectRect(about, halves.left);

    await drag(page, about, 600, 300);
    await expect(about).not.toHaveAttribute('data-snap');
    const after = await rect(about);
    expect([after.width, after.height]).toEqual([680, 540]);
    // Still under the pointer.
    expect(after.x).toBeLessThan(600);
    expect(after.x + after.width).toBeGreaterThan(600);
    expect(Math.abs(after.y + 20 - 300)).toBeLessThan(2);
  });

  test('double-clicking the title bar maximizes and restores', async ({
    page
  }) => {
    await open(page, '/about/');
    const about = win(page, 'About');
    const title = about.locator('.titlebar');
    await drag(page, about, 500, 200);
    const before = await rect(about);

    await title.dblclick({ position: { x: 100, y: 20 } });
    await expectRect(about, halves.max);
    await expect(about.locator('.resize')).toHaveCount(0);
    await title.dblclick({ position: { x: 100, y: 20 } });
    await expectRect(about, before);
  });

  test('a snapped window maximizes and returns to its half', async ({
    page
  }) => {
    await open(page, '/about/');
    const about = win(page, 'About');
    await drag(page, about, screen.width - 2, 400);
    await page.getByRole('button', { name: 'Maximize About' }).click();
    await expectRect(about, halves.max);
    await page.getByRole('button', { name: 'Restore About' }).click();
    await expectRect(about, halves.right);
  });

  test('two snapped windows stay independently usable', async ({ page }) => {
    await open(page, '/photos/');
    const photos = win(page, 'Photos');
    await drag(page, photos, 2, 400);
    await dock(page, 'About').click();
    const about = win(page, 'About');
    await drag(page, about, screen.width - 2, 400);
    await expectRect(photos, halves.left);
    await expectRect(about, halves.right);
    await expect(about).toHaveAttribute('data-focused', 'true');

    // The background half takes the click and comes forward.
    await photos.getByRole('button', { name: 'Travel' }).click();
    await expect(page).toHaveURL('/photos/');
    await expect(photos).toHaveAttribute('data-focused', 'true');
    await expectRect(about, halves.right);
    await about.locator('.titlebar').click({ position: { x: 100, y: 20 } });
    await expect(page).toHaveURL('/about/');
    await expectRect(photos, halves.left);

    // Minimizing and reopening keeps the half.
    await page.getByRole('button', { name: 'Minimize About' }).click();
    await expect(page).toHaveURL('/photos/');
    await dock(page, 'About').click();
    await expectRect(about, halves.right);

    // Closing forgets it.
    await page.getByRole('button', { name: 'Close About' }).click();
    await dock(page, 'About').click();
    await expect(about).not.toHaveAttribute('data-snap');
  });

  test('every edge and corner resizes', async ({ page }) => {
    await open(page, '/about/');
    const about = win(page, 'About');
    for (const edge of ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']) {
      const before = await rect(about);
      // Inwards then outwards would hide a dead handle, so only grow.
      const dx = edge.includes('e') ? 24 : edge.includes('w') ? -24 : 0;
      const dy = edge.includes('s') ? 8 : edge.includes('n') ? -8 : 0;
      await pull(page, about, edge, dx, dy);
      await expectRect(about, {
        x: before.x + Math.min(dx, 0),
        y: before.y + Math.min(dy, 0),
        width: before.width + Math.abs(dx),
        height: before.height + Math.abs(dy)
      });
    }
  });

  test('a window stops at its minimum and keeps scrolling', async ({
    page
  }) => {
    await open(page, '/resume/');
    const resume = win(page, 'Résumé');
    await pull(page, resume, 'se', -2000, -2000);
    await expectRect(resume, { width: 400, height: 320 });
    const body = resume.locator('.window-body');
    await body.hover();
    await page.mouse.wheel(0, 300);
    await expect
      .poll(() => body.evaluate((element) => element.scrollTop))
      .toBeGreaterThan(0);
  });

  test('a resized film window keeps its player', async ({ page }) => {
    await open(page, '/films/');
    const films = win(page, 'Films');
    await pull(page, films, 'se', -2000, -2000);
    await expectRect(films, { width: 440, height: 360 });
    await pull(page, films, 'se', 300, 200);
    await expectRect(films, { width: 740, height: 560 });
    const video = await rect(films.locator('video'));
    const stage = await rect(films.locator('.player-stage'));
    expect(video.width).toBeCloseTo(stage.width, 0);
  });

  test('a smaller viewport keeps windows in reach', async ({ page }) => {
    await open(page, '/about/');
    const about = win(page, 'About');
    await pull(page, about, 'se', 200, 100);
    await drag(page, about, 1300, 700);
    await page.setViewportSize({ width: 900, height: 600 });
    await expect
      .poll(async () => {
        const box = await rect(about);
        return box.x <= 900 - 160 && box.y <= 600 - 120 && box.height <= 496;
      })
      .toBe(true);

    await dock(page, 'Projects').click();
    const projects = win(page, 'Projects');
    await drag(page, projects, 2, 300);
    await expectRect(projects, { x: 20, width: 425 });
    await page.setViewportSize({ width: 1200, height: 800 });
    await expectRect(projects, { x: 20, width: 575, height: 630 });
  });

  test('windows ease into place unless motion is reduced', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await open(page, '/about/');
    await expect(win(page, 'About')).toHaveCSS('transition-duration', /0\.18s/);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(win(page, 'About')).toHaveCSS('transition-duration', '0s');
  });
});

test('phones get no window mechanics', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'mobile only');
  // The entrance slide would otherwise still be moving the first reading.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '/about/');
  const about = win(page, 'About');
  await expect(about.locator('.resize').first()).toBeHidden();
  const before = await rect(about);
  expect(before.width).toBe(page.viewportSize()!.width);

  await about.locator('.titlebar').dblclick();
  await expect(about).not.toHaveAttribute('data-maximized');
  await drag(page, about, 2, 300);
  await expect(about).not.toHaveAttribute('data-snap');
  await expect(page.locator('.snap-preview')).toHaveCount(0);
  await expectRect(about, before);
});

test('a desktop layout does not leak onto a narrow screen', async ({
  page,
  isMobile
}) => {
  test.skip(!!isMobile, 'starts on a desktop');
  await open(page, '/about/');
  const about = win(page, 'About');
  await drag(page, about, 2, 400);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectRect(about, { x: 0, width: 390 });
  await expect(about.locator('.resize').first()).toBeHidden();
});
