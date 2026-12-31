// Fails if a tracked file looks like something that must not be in a public repo.
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

const blockedTypes =
  /\.(pdf|docx?|pages|heic|tiff?|dng|cr[23]|nef|arw|mov|mp4|webm|mts|psd|mkv|avi|wav|mp3|m4a|aac|zip)$/i;
// Images already public on the live site; anything new must be a placeholder.
const imageTypes = /\.(jpe?g|png|webp|gif|avif|heif|bmp)$/i;
const published =
  /^(legacy\/assets\/img\/(c\+\+|django|javafx|matlab)\.png|legacy\/assets\/img\/profile\.jpg|public\/profile_pic\.jpeg|public\/brand\/(favicon-(16x16|32x32)-(light|dark)|apple-touch-icon(-light)?)\.png)$/;
// The site's own product screenshots (demo or synthetic data only), social
// card and published résumé.
const siteAssets =
  /^public\/(projects\/[a-z0-9-]+\.webp|og\.png|Moeez-Sohail-Resume\.pdf)$/;
const textTypes =
  /\.(c?js|mjs|tsx?|jsx|json|jsonc|md|html|txt|ya?ml|xml|css|svg|vtt)$/i;
const phoneNumber = /(\(\d{3}\) ?|\b\d{3}[-. ])\d{3}[-.]\d{4}\b/;
const maxBytes = 2 * 1024 * 1024;

const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);

// Only synthetic stand-ins may live in the repository; real media stays out.
const manifest = JSON.parse(
  readFileSync('content/media/manifest.json', 'utf8')
);
const placeholders = new Set(
  manifest.assets
    .filter((asset) => asset.placeholder === true)
    .flatMap((asset) => [
      asset.poster,
      asset.captions?.src,
      ...asset.sources.map((source) => source.src)
    ])
    .map((src) => `public${src}`)
);

const problems = [];
// A private sharing link lets anyone who has it watch.
const sharingLink = /watch\.moeezsohail\.com\/(m\/)?[A-Za-z0-9_-]{43}/;
// Credentials belong in the Keychain or the environment, never in a file.
const secret =
  /\b(R2_SECRET_ACCESS_KEY|R2_ACCESS_KEY_ID|CLOUDFLARE_API_TOKEN)\s*[=:]\s*['"]?[A-Za-z0-9_-]{20,}/;
for (const file of files) {
  const isMedia = file.startsWith('public/media/');
  if (isMedia && !placeholders.has(file)) {
    problems.push(`${file}: not a placeholder listed in the media manifest`);
  }
  if (
    blockedTypes.test(file) &&
    !placeholders.has(file) &&
    !siteAssets.test(file)
  )
    problems.push(`${file}: blocked file type`);
  if (
    imageTypes.test(file) &&
    !placeholders.has(file) &&
    !published.test(file) &&
    !siteAssets.test(file)
  )
    problems.push(`${file}: image that is not a listed placeholder`);
  if (statSync(file).size > maxBytes) problems.push(`${file}: over 2 MB`);
  if (
    textTypes.test(file) &&
    file !== 'pnpm-lock.yaml' &&
    phoneNumber.test(readFileSync(file, 'utf8'))
  ) {
    problems.push(`${file}: looks like it contains a phone number`);
  }
  if (textTypes.test(file) && sharingLink.test(readFileSync(file, 'utf8'))) {
    problems.push(`${file}: looks like it contains a private sharing link`);
  }
  if (textTypes.test(file) && secret.test(readFileSync(file, 'utf8'))) {
    problems.push(`${file}: looks like it contains a credential`);
  }
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`Checked ${files.length} tracked files.`);
