// Prints /resume/ from the built site to public/Moeez-Sohail-Resume.pdf, and
// fails if it does not fit on one page. Run `pnpm build` first, and again after,
// so the new file is in out/. Set PW_CHANNEL=chrome to use an installed Chrome.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const port = '4318';
const server = spawn('node', ['scripts/serve-out.mjs'], {
  env: { ...process.env, PORT: port },
  stdio: 'inherit'
});

let browser;
try {
  browser = await chromium.launch({ channel: process.env.PW_CHANNEL });
  const page = await browser.newPage();
  const url = `http://127.0.0.1:${port}/resume/`;
  for (let attempt = 0; ; attempt++) {
    try {
      await page.goto(url, { waitUntil: 'load' });
      break;
    } catch (error) {
      if (attempt > 20) throw error;
      await new Promise((done) => setTimeout(done, 100));
    }
  }
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => document.fonts.ready);
  const pdf = await page.pdf({
    preferCSSPageSize: true,
    tagged: true,
    outline: true
  });
  const pages = pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length;
  if (pages !== 1) throw new Error(`The résumé is ${pages} pages, not 1`);
  writeFileSync('public/Moeez-Sohail-Resume.pdf', pdf);
  console.log('Wrote public/Moeez-Sohail-Resume.pdf (1 page)');
} finally {
  await browser?.close();
  server.kill();
}
