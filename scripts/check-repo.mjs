// Fails if a tracked file looks like something that must not be in a public repo.
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';

const blockedTypes =
  /\.(pdf|docx?|pages|heic|tiff?|dng|cr[23]|nef|arw|mov|mp4|mts|psd)$/i;
const textTypes = /\.(c?js|mjs|tsx?|jsx|json|md|html|txt|ya?ml|xml|css|svg)$/i;
const phoneNumber = /(\(\d{3}\) ?|\b\d{3}[-. ])\d{3}[-.]\d{4}\b/;
const maxBytes = 2 * 1024 * 1024;

const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter(Boolean);

const problems = [];
for (const file of files) {
  if (blockedTypes.test(file)) problems.push(`${file}: blocked file type`);
  if (statSync(file).size > maxBytes) problems.push(`${file}: over 2 MB`);
  if (
    textTypes.test(file) &&
    file !== 'pnpm-lock.yaml' &&
    phoneNumber.test(readFileSync(file, 'utf8'))
  ) {
    problems.push(`${file}: looks like it contains a phone number`);
  }
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`Checked ${files.length} tracked files.`);
