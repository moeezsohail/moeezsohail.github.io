// The only HTML this Worker writes. No third-party requests, no inline script.

export const QUALITIES = [
  { name: '720p', label: '720p' },
  { name: '1080p', label: '1080p' },
  { name: '4k', label: '4K' }
] as const;

export const DEFAULT_QUALITY = '1080p';

const escape = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (char) => `&#${char.charCodeAt(0)};` // Numeric references cover all five.
  );

/** What a messaging app shows: nothing about the film behind the link. */
const PREVIEW_TITLE = 'A private film from Moeez Sohail';
const PREVIEW_TEXT = 'Someone shared a film with you.';

function shell(origin: string, body: string, script = false) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow, noarchive">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#111214">
<meta name="format-detection" content="telephone=no, address=no, date=no, email=no">
<title>${PREVIEW_TITLE}</title>
<meta property="og:title" content="${PREVIEW_TITLE}">
<meta property="og:description" content="${PREVIEW_TEXT}">
<meta property="og:type" content="website">
<meta property="og:image" content="${escape(origin)}/assets/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/watch.css">
${script ? '<script src="/assets/player.js" defer></script>\n' : ''}</head>
<body>
<main>
${body}
</main>
</body>
</html>
`;
}

export type Film = {
  title: string;
  description: string;
  variants: Record<string, { key: string; size: number }>;
};

export function watchPage(origin: string, token: string, film: Film) {
  const media = (name: string) => `/m/${token}/${name}`;
  const offered = QUALITIES.filter(({ name }) => film.variants[name]);
  const initial =
    offered.find(({ name }) => name === DEFAULT_QUALITY) ?? offered[0];
  const poster = film.variants.poster ? ` poster="${media('poster')}"` : '';
  const buttons = offered
    .map(
      ({ name, label }) =>
        `<button type="button" data-src="${media(name)}" aria-pressed="${name === initial.name}">${label}</button>`
    )
    .join('');

  return shell(
    origin,
    `<video controls playsinline preload="metadata"${poster} aria-label="${escape(film.title)}">
<source src="${media(initial.name)}" type="video/mp4">
</video>
<p class="error" role="alert" hidden>This film couldn’t be played. Reload the page to try again; the link may no longer be active.</p>
<div class="details">
<div>
<h1>${escape(film.title)}</h1>
${film.description ? `<p>${escape(film.description)}</p>` : ''}
</div>
<div class="quality" role="group" aria-label="Video quality" hidden>
<span>Quality</span>${buttons}
</div>
</div>`,
    true
  );
}

/** One page for unknown, expired, revoked and withdrawn links alike. */
export const unavailablePage = (origin: string) =>
  shell(
    origin,
    `<div class="notice">
<h1>This link isn’t available</h1>
<p>It may have expired or been turned off. Ask whoever sent it for a new one.</p>
</div>`
  );
