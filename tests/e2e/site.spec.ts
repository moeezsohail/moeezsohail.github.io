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
    'Software Engineer. Product Builder.'
  );
  await expect(page.locator('.home')).toContainText('Moeez Sohail');
  await expect(page.locator('.window')).toHaveCount(0);
  await expect(
    page.getByRole('navigation', { name: 'Applications' }).getByRole('link')
  ).toHaveText(['Projects', 'About', 'Résumé', 'Photos', 'Films']);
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

test('a phone pauses the film when another app covers it', async ({
  page,
  isMobile
}) => {
  test.skip(!isMobile, 'desktop windows stay visible behind others');
  await open(page, '/films/');
  const video = page.locator('video');
  const paused = () => video.evaluate((v: HTMLVideoElement) => v.paused);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect.poll(paused).toBe(false);
  await dock(page, 'About').click();
  await expect(page).toHaveURL('/about/');
  await expect.poll(paused).toBe(true);
});

test('film controls stay usable in fullscreen', async ({ page }) => {
  await open(page, '/films/film-ridge-pass/');
  const toggle = page.getByRole('button', { name: 'Fullscreen' });
  const inside = () =>
    page.evaluate(() => {
      const full = document.fullscreenElement;
      return ['.player-bar', '.player-chapters', 'video'].every((part) =>
        full?.querySelector(part)
      );
    });
  await toggle.click();
  await expect.poll(inside).toBe(true);
  await expect(page.getByRole('button', { name: 'Captions' })).toBeInViewport();
  await toggle.click();
  await expect
    .poll(() => page.evaluate(() => document.fullscreenElement === null))
    .toBe(true);
});

test.describe('window controls', () => {
  test.skip(({ isMobile }) => !!isMobile, 'desktop only');
  // Geometry is read as soon as it changes, so windows must not be easing.
  test.use({ contextOptions: { reducedMotion: 'reduce' } });

  test('opening an app brings it above a maximized window', async ({
    page
  }) => {
    await open(page, '/about/');
    await page.getByRole('button', { name: 'Maximize About' }).click();
    await dock(page, 'Projects').click();
    await expect(page).toHaveURL('/projects/');
    // Clickable only if nothing covers it.
    await page.getByRole('button', { name: 'Close Projects' }).click({
      timeout: 2000
    });
    await expect(win(page, 'About')).toBeVisible();
  });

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
    await expect(
      page.getByRole('button', { name: 'Restore About' })
    ).toBeVisible();
    await page.keyboard.press('Escape');
    expect((await about.boundingBox())!.width).toBeLessThan(800);
    await expect(
      page.getByRole('button', { name: 'Maximize About' })
    ).toBeVisible();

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
    await page.keyboard.press('Alt+Digit1');
    await expect(page).toHaveURL('/projects/');
    await page.keyboard.press('ControlOrMeta+k');
    await page.getByRole('combobox', { name: 'Search' }).fill('résu');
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

test.describe('CQO 004 regressions', () => {
  test('films fit their window without scrolling or pillarboxes', async ({
    page,
    isMobile
  }) => {
    test.skip(!!isMobile, 'desktop only');
    for (const size of [
      { width: 1440, height: 900 },
      { width: 1280, height: 800 }
    ]) {
      await page.setViewportSize(size);
      await open(page, '/films/');
      const films = win(page, 'Films');
      const video = (await films.locator('video').boundingBox())!;
      const stage = (await films.locator('.player-stage').boundingBox())!;
      expect(video.width).toBeCloseTo(stage.width, 0);
      expect(video.width / video.height).toBeCloseTo(16 / 9, 1);
      const overflow = await films
        .locator('.window-body')
        .evaluate((body) => body.scrollHeight - body.clientHeight);
      expect(overflow).toBeLessThanOrEqual(1);
      await expect(
        films.getByRole('button', { name: 'Play', exact: true })
      ).toBeInViewport({ ratio: 1 });
      await expect(
        films.getByRole('link', { name: 'Evening light' })
      ).toBeInViewport({ ratio: 1 });
    }
  });

  test('the mobile header hides content scrolled beneath it', async ({
    page,
    isMobile
  }) => {
    test.skip(!isMobile, 'mobile only');
    const header = page.locator('.topbar');
    const solid = async () => {
      await expect(header).toHaveCSS('background-color', 'rgb(17, 18, 20)');
      await expect(header).toHaveCSS('background-image', 'none');
    };
    await open(page, '/');
    await expect(page.locator('.backdrop-button')).toBeHidden();
    await expect(header).toHaveCSS('background-image', /gradient/);
    await page.evaluate(() => window.scrollTo(0, 400));
    await solid();
    await open(page, '/resume/');
    await solid();
    await page.evaluate(() => window.scrollTo(0, 600));
    await dock(page, 'Projects').click();
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    await solid();
  });

  test('every project card leads to its project page', async ({ page }) => {
    await open(page, '/projects/');
    const projects = win(page, 'Projects');
    await expect(projects.getByRole('heading', { level: 2 })).toHaveText([
      'TripSova',
      'Mission Control',
      'LocalLens',
      'Homelab',
      'PomoStep'
    ]);
    for (const name of [
      'TripSova',
      'Mission Control',
      'LocalLens',
      'Homelab'
    ]) {
      await expect(
        projects.getByRole('link', { name: `View the ${name} project` })
      ).toBeVisible();
    }
  });

  test('the palette returns focus to Search and keeps its ring', async ({
    page
  }) => {
    await open(page, '/');
    const search = page.getByRole('button', { name: 'Search' });
    const input = page.getByRole('combobox', { name: 'Search' });
    await search.click();
    await expect(input).toBeFocused();
    await expect(input).toHaveCSS('outline-offset', '-2px');
    await page.keyboard.press('Escape');
    await expect(search).toBeFocused();
    await search.blur();
    await page.keyboard.press('ControlOrMeta+k');
    await expect(input).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(search).toBeFocused();
  });

  test('leaving a window reveals the open project again', async ({
    page,
    isMobile
  }) => {
    test.skip(!!isMobile, 'desktop only');
    await page.goto('/projects/tripsova/');
    await page.locator('html[data-ready]').waitFor({ state: 'attached' });
    for (const control of ['Close', 'Minimize']) {
      await page.locator('#dock-about').click();
      await expect(page).toHaveURL(/\/about\/$/);
      await page
        .locator('#window-about')
        .getByRole('button', { name: new RegExp(`^${control}`) })
        .click();
      await expect(page).toHaveURL(/\/projects\/tripsova\/$/);
    }
  });

  test('controls in a background window keep the URL in step', async ({
    page,
    isMobile
  }) => {
    test.skip(!!isMobile, 'desktop only');
    await open(page, '/photos/');
    await dock(page, 'About').click();
    await expect(page).toHaveURL('/about/');
    const photos = win(page, 'Photos');
    // A button: the window comes forward and the click still lands.
    await photos.getByRole('button', { name: 'Travel' }).click();
    await expect(page).toHaveURL('/photos/');
    await expect(photos).toHaveAttribute('data-focused', 'true');
    await expect(
      photos.getByRole('button', { name: 'Travel' })
    ).toHaveAttribute('aria-pressed', 'true');

    // A link: its own destination wins.
    await dock(page, 'About').click();
    await expect(page).toHaveURL('/about/');
    await photos
      .getByRole('link', { name: /Blue-hour ridge/ })
      .click({ position: { x: 20, y: 20 } });
    await expect(page).toHaveURL('/photos/blue-hour-ridge/');
    await page.keyboard.press('Escape');

    // Closing a background window leaves the front one alone.
    await dock(page, 'About').click();
    await expect(page).toHaveURL('/about/');
    await page.getByRole('button', { name: 'Close Photos' }).click();
    await expect(photos).toHaveCount(0);
    await expect(win(page, 'About')).toHaveAttribute('data-focused', 'true');
    await expect(page).toHaveURL('/about/');
  });

  test('mobile controls are at least 44px tall', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'mobile only');
    for (const path of [
      '/',
      '/photos/',
      '/films/',
      '/about/',
      '/projects/',
      '/projects/locallens/',
      '/resume/',
      '/photos/first-light/'
    ]) {
      await open(page, path);
      const short = await page.evaluate(() =>
        [
          ...document.querySelectorAll<HTMLElement>(
            'button, input, .button, .intro-link, .player-button'
          )
        ]
          .filter((el) => el.checkVisibility())
          .filter((el) => el.getBoundingClientRect().height < 43.5)
          .map((el) => el.outerHTML.slice(0, 80))
      );
      expect(short, path).toEqual([]);
    }
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('routes are prerendered and navigable', async ({ page }) => {
    await page.goto('/projects/');
    await expect(win(page, 'Projects')).toContainText('TripSova');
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
  '/projects/tripsova/',
  '/projects/mission-control/',
  '/projects/locallens/',
  '/projects/homelab/',
  '/projects/pomostep/',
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
  for (const path of [
    '/',
    '/projects/',
    '/projects/tripsova/',
    '/photos/first-light/'
  ]) {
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

test('shared links preview the page’s own artwork', async ({ request }) => {
  const preview = async (path: string) => {
    const html = await (await request.get(path)).text();
    const image = /property="og:image" content="([^"]+)"/.exec(html)?.[1];
    expect(html).toContain(`name="twitter:image" content="${image}"`);
    const url = new URL(image!);
    expect(url.origin).toBe('https://moeezsohail.com');
    return url.pathname;
  };

  for (const [path, image] of [
    ['/photos/first-light/', /^\/social\/photos\/first-light-\w+\.jpg$/],
    ['/films/film-ridge-pass/', /^\/social\/films\/film-ridge-pass-\w+\.jpg$/],
    ['/projects/tripsova/', /^\/social\/projects\/tripsova-\w+\.jpg$/]
  ] as const) {
    const found = await preview(path);
    expect(found).toMatch(image);
    const response = await request.get(found);
    expect(response.headers()['content-type']).toBe('image/jpeg');
  }
  // The homepage, and pages without artwork, keep the branded card.
  for (const path of ['/', '/photos/', '/projects/homelab/']) {
    expect(await preview(path)).toBe('/og.png');
  }
});

test.describe('film showcase', () => {
  test('no video is fetched until the viewer presses play', async ({
    page
  }) => {
    const fetched: string[] = [];
    page.on('request', (request) => {
      if (/\.(mp4|webm)$/.test(request.url())) fetched.push(request.url());
    });
    await open(page, '/films/');
    await page.waitForLoadState('networkidle');
    expect(fetched).toEqual([]);
    const cover = page.getByRole('button', { name: /^Play Ridge pass/ });
    await cover.click();
    await expect(cover).toHaveCount(0);
    await expect.poll(() => fetched.length).toBeGreaterThan(0);
  });

  test('sound can be muted and restored', async ({ page }) => {
    await open(page, '/films/');
    const muted = () =>
      page.locator('video').evaluate((v: HTMLVideoElement) => v.muted);
    const mute = page.getByRole('button', { name: 'Mute' });
    await mute.click();
    await expect.poll(muted).toBe(true);
    await expect(mute).toHaveAttribute('aria-pressed', 'true');
    await mute.click();
    await expect.poll(muted).toBe(false);
  });

  test('a film that cannot load says so and can be retried', async ({
    page
  }) => {
    await page.route(/\.(mp4|webm)$/, (route) => route.abort());
    await open(page, '/films/');
    await page.getByRole('button', { name: /^Play Ridge pass/ }).click();
    const error = page.locator('.player-error');
    await expect(error).toContainText('couldn’t be played');
    await page.unroute(/\.(mp4|webm)$/);
    await error.getByRole('button', { name: 'Try again' }).click();
    await expect(error).toHaveCount(0);
    await expect
      .poll(() =>
        page.locator('video').evaluate((v: HTMLVideoElement) => v.paused)
      )
      .toBe(false);
  });

  // Opens Films from the home screen, so the player is mounted with React
  // already listening, and makes the browser skip the first source as a
  // desktop does with the phone rendition.
  const openSkippingFirstSource = async (page: Page) => {
    await page.addInitScript(() => {
      new MutationObserver(() => {
        const source = document.querySelector('video source:not([media])');
        if (source && !source.previousElementSibling) {
          source.setAttribute('media', '(max-width: 1px)');
        }
      }).observe(document, { childList: true, subtree: true });
    });
    await open(page, '/');
    await page.waitForLoadState('networkidle');
    await page.locator('a[href="/films/"]:visible').first().click();
    // The browser has passed over the source once it has settled on none yet.
    await expect(page.locator('video source').first()).toHaveAttribute(
      'media',
      '(max-width: 1px)'
    );
    await page.waitForTimeout(500);
  };

  test('a skipped source is not reported as a failure', async ({ page }) => {
    await openSkippingFirstSource(page);
    await expect(page.locator('.player-error')).toHaveCount(0);
    await page.getByRole('button', { name: /^Play Ridge pass/ }).click();
    await expect
      .poll(() =>
        page
          .locator('video')
          .evaluate((v: HTMLVideoElement) => v.currentTime > 0.2)
      )
      .toBe(true);
    await expect(page.locator('.player-error')).toHaveCount(0);
  });

  test('a skipped source does not hide a real failure', async ({ page }) => {
    await page.route(/\.(mp4|webm)$/, (route) => route.abort());
    await openSkippingFirstSource(page);
    await page.getByRole('button', { name: /^Play Ridge pass/ }).click();
    await expect(page.locator('.player-error')).toContainText(
      'couldn’t be played'
    );
  });
});

test.describe('project pages', () => {
  test('open from the home page and lead back to the list', async ({
    page
  }) => {
    await open(page, '/');
    await page
      .locator('.home-work')
      .getByRole('link', { name: /TripSova/ })
      .click();
    await expect(page).toHaveURL('/projects/tripsova/');
    const projects = win(page, 'Projects');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'TripSova'
    );
    await expect(
      projects.getByRole('link', { name: 'App Store' })
    ).toHaveAttribute(
      'href',
      'https://apps.apple.com/us/app/tripsova/id6762059023'
    );
    await projects.getByRole('link', { name: '← All projects' }).click();
    await expect(page).toHaveURL('/projects/');
    await expect(projects.getByRole('article')).toHaveCount(5);
  });

  test('stay open while another window is in front', async ({
    page,
    isMobile
  }) => {
    test.skip(!!isMobile, 'desktop only');
    await open(page, '/projects/homelab/');
    await dock(page, 'About').click();
    await expect(page).toHaveURL('/about/');
    await expect(
      win(page, 'Projects').getByRole('heading', { name: 'Homelab' })
    ).toBeVisible();
  });

  test('every screenshot loads and nothing overflows sideways', async ({
    page
  }) => {
    for (const slug of ['tripsova', 'mission-control', 'pomostep']) {
      await open(page, `/projects/${slug}/`);
      for (const image of await win(page, 'Projects').locator('img').all()) {
        await image.scrollIntoViewIfNeeded();
        await expect(image).toHaveJSProperty('complete', true);
        await expect(image).not.toHaveJSProperty('naturalWidth', 0);
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth
        )
      ).toBeLessThanOrEqual(0);
    }
  });
});

test('the résumé PDF downloads and is one page', async ({ page, request }) => {
  await open(page, '/resume/');
  const link = page.getByRole('link', { name: 'Download PDF' });
  await expect(link).toHaveAttribute('href', '/Moeez-Sohail-Resume.pdf');
  const pdf = await request.get('/Moeez-Sohail-Resume.pdf');
  expect(pdf.headers()['content-type']).toBe('application/pdf');
  const pages = (await pdf.body())
    .toString('latin1')
    .match(/\/Type\s*\/Page\b/g);
  expect(pages).toHaveLength(1);
});

test('browsers are told not to turn captions into links', async ({ page }) => {
  await open(page, '/photos/');
  await expect(page.locator('meta[name="format-detection"]')).toHaveAttribute(
    'content',
    /address=no/
  );
  await expect(page.locator('meta[name="chrome"]')).toHaveAttribute(
    'content',
    'nointentdetection'
  );
});
