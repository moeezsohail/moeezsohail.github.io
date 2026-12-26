// Browser tests never call a real media host: requests for it are answered with
// a repository placeholder of the same type.
import { readdirSync, readFileSync } from 'node:fs';
import { test as base } from '@playwright/test';

export { expect, type Page } from '@playwright/test';

const TYPES: Record<string, string> = {
  webp: 'image/webp',
  mp4: 'video/mp4',
  webm: 'video/webm',
  vtt: 'text/vtt'
};

export const test = base.extend({
  page: async ({ page }, provide) => {
    const host = process.env.NEXT_PUBLIC_MEDIA_BASE_URL;
    if (host) {
      const files = readdirSync('public/media');
      await page.route(`${host}/**`, (route) => {
        const extension = route.request().url().split('.').pop()!;
        const stub = files.find((file) => file.endsWith(`.${extension}`));
        if (!stub) return route.fulfill({ status: 404 });
        const body = readFileSync(`public/media/${stub}`);
        // Video seeking needs ranged answers.
        const range = /^bytes=(\d+)-(\d*)$/.exec(
          route.request().headers().range ?? ''
        );
        const start = Number(range?.[1] ?? 0);
        const end = Number(range?.[2] || body.length - 1);
        return route.fulfill({
          status: range ? 206 : 200,
          contentType: TYPES[extension],
          body: body.subarray(start, end + 1),
          headers: {
            'Access-Control-Allow-Origin': '*',
            'Accept-Ranges': 'bytes',
            ...(range && {
              'Content-Range': `bytes ${start}-${end}/${body.length}`
            })
          }
        });
      });
    }
    await provide(page);
  }
});
