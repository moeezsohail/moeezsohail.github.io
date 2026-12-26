import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { simulate } from '../unit/helpers.mjs';

// A page from the site's own origin loading media from a simulated Worker on
// another one, as production will.
test('plays, seeks and captions a film from the media host', async ({
  page
}) => {
  const { mf, bucket } = await simulate();
  try {
    const files = readdirSync('public/media');
    const local = (pattern: RegExp) => {
      const name = files.find((file) => pattern.test(file));
      return readFileSync(`public/media/${name}`);
    };
    const prefix = 'v1/film/0123456789abcdef';
    const keys = {
      film: `${prefix}/720p.webm`,
      track: `${prefix}/captions.vtt`,
      poster: `${prefix}/poster.webp`
    };
    await bucket.put(keys.film, local(/^film-ridge-pass-[a-f0-9]+\.webm$/));
    await bucket.put(keys.track, local(/captions.*\.vtt$/));
    await bucket.put(keys.poster, local(/^film-ridge-pass-poster/));
    const objects = Object.fromEntries(Object.values(keys).map((k) => [k, 1]));
    await bucket.put(
      '_index/published.json',
      JSON.stringify({ assets: { film: { published: true, objects } } })
    );
    const base = (await mf.ready).origin;

    await page.goto('/');
    const statuses: number[] = [];
    page.on('response', (response) => {
      if (response.url().endsWith('.webm')) statuses.push(response.status());
    });
    const result = await page.evaluate(
      async ({ base, keys }) => {
        const video = document.createElement('video');
        video.crossOrigin = 'anonymous';
        video.muted = true;
        video.poster = `${base}/${keys.poster}`;
        const track = document.createElement('track');
        track.kind = 'captions';
        track.src = `${base}/${keys.track}`;
        track.default = true;
        video.append(track);
        video.src = `${base}/${keys.film}`;
        const once = (target: EventTarget, name: string) =>
          new Promise((done, fail) => {
            target.addEventListener(name, done, { once: true });
            target.addEventListener('error', fail, { once: true });
          });
        const cues = once(track, 'load');
        const loaded = once(video, 'loadedmetadata');
        document.body.append(video);
        await Promise.all([cues, loaded]);
        const seeked = once(video, 'seeked');
        video.currentTime = 8;
        await seeked;
        await video.play();
        return {
          time: video.currentTime,
          cues: video.textTracks[0].cues?.length
        };
      },
      { base, keys }
    );
    expect(result.time).toBeGreaterThanOrEqual(8);
    expect(result.cues).toBe(2);
    expect(statuses).toContain(206);
  } finally {
    await mf.dispose();
  }
});

test('the player offers captions only for films that have them', async ({
  page
}) => {
  await page.goto('/films/film-ridge-pass/');
  const captions = page.getByRole('button', { name: 'Captions' });
  const mode = () =>
    page.locator('video').evaluate((v: HTMLVideoElement) => {
      return v.textTracks[0].mode;
    });
  await expect(captions).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(mode).toBe('hidden');
  await captions.click();
  await expect(captions).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(mode).toBe('showing');

  await page.goto('/films/film-evening-light/');
  await expect(captions).toHaveCount(0);
});
