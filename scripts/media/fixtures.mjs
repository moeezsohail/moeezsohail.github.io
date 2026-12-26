// Draws synthetic placeholder media into a temporary folder and publishes it.
// No photographs are involved. Run with: pnpm media:fixtures
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { publish } from './publish.mjs';

// Sky top, sky bottom, sun, far ridge, near ridge.
const PALETTES = {
  dawn: ['#27344f', '#e0a890', '#ffe2bd', '#5d5a74', '#171a28'],
  blue: ['#0f2238', '#7fa3bd', '#e9f1f4', '#365570', '#0b141d'],
  amber: ['#43302a', '#eab464', '#fff0c4', '#8a5a3c', '#1f1512'],
  moss: ['#1d2f2c', '#a9c2a5', '#f1f4da', '#4b6b55', '#101a15'],
  dusk: ['#1b1630', '#b86a7c', '#ffd1b0', '#53405f', '#100c1a'],
  slate: ['#202328', '#b9bcc0', '#f4f2ec', '#62676f', '#14161a']
};

/** Layered ridges under a sky; the seed varies the skyline. */
export function scene(palette, seed, width = 2400, height = 1500) {
  const [top, bottom, sun, far, near] = PALETTES[palette];
  let state = seed;
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
  const ridge = (base, amplitude, color, opacity = 1) => {
    let path = `M0 ${height}L0 ${height * base}`;
    for (let x = 0; x <= width; x += width / 12) {
      path += `L${x} ${height * (base + (random() - 0.5) * amplitude)}`;
    }
    return `<path d="${path}L${width} ${height}Z" fill="${color}" opacity="${opacity}"/>`;
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${top}"/><stop offset="0.72" stop-color="${bottom}"/>
    </linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#sky)"/>
    <circle cx="${width * (0.2 + random() * 0.6)}" cy="${height * 0.34}" r="${height * 0.07}" fill="${sun}"/>
    ${ridge(0.6, 0.22, far, 0.75)}${ridge(0.72, 0.2, far)}${ridge(0.86, 0.14, near)}
  </svg>`;
}

const png = (svg) => sharp(Buffer.from(svg)).png();

const images = [
  ['wallpapers', 'wp-ridge', 'Ridge', 'blue', 7],
  ['wallpapers', 'wp-dawn', 'Dawn', 'dawn', 11],
  ['wallpapers', 'wp-amber', 'Amber', 'amber', 23],
  ['wallpapers', 'wp-moss', 'Moss', 'moss', 31],
  ['photos', 'blue-hour-ridge', 'Blue-hour ridge', 'blue', 41, 'Travel'],
  ['photos', 'first-light', 'First light', 'dawn', 53, 'Travel'],
  ['photos', 'long-shadows', 'Long shadows', 'amber', 61, 'Architecture'],
  ['photos', 'quiet-valley', 'Quiet valley', 'moss', 71, 'Travel'],
  ['photos', 'evening-road', 'Evening road', 'dusk', 83, 'Automotive'],
  ['photos', 'overcast-study', 'Overcast study', 'slate', 97, 'City'],
  ['projects', 'project-humza-prints', 'Humza Prints preview', 'amber', 101],
  ['projects', 'project-tripsova', 'TripSova preview', 'moss', 113],
  ['projects', 'project-pomostep', 'PomoStep preview', 'dusk', 139],
  ['projects', 'project-cvent', 'Booking systems preview', 'slate', 127]
];

const videos = [
  ['film-ridge-pass', 'Ridge pass', 'blue', 131],
  ['film-evening-light', 'Evening light', 'dusk', 149]
];

export async function makeFixtures(directory) {
  const items = [];
  for (const [collection, id, title, palette, seed, category] of images) {
    await png(scene(palette, seed)).toFile(join(directory, `${id}.png`));
    items.push({
      file: `${id}.png`,
      id,
      collection,
      title,
      alt: `Placeholder artwork: ${title.toLowerCase()}, drawn layered hills under a plain sky`,
      caption: 'Synthetic placeholder, not a photograph.',
      placeholder: true,
      ...(category ? { category } : {})
    });
  }
  for (const [id, title, palette, seed] of videos) {
    const still = join(directory, `${id}-still.png`);
    await png(scene(palette, seed, 1920, 1080)).toFile(still);
    execFileSync('ffmpeg', [
      ...[
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-loop',
        '1',
        '-i',
        still
      ],
      '-vf',
      "zoompan=z='1+0.0008*on':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=288:s=1280x720:fps=24",
      ...['-frames:v', '288', '-c:v', 'libx264', '-pix_fmt', 'yuv420p'],
      join(directory, `${id}.mp4`)
    ]);
    writeFileSync(
      join(directory, `${id}.vtt`),
      'WEBVTT\n\n00:00.000 --> 00:06.000\n[Placeholder caption] The clip is silent.\n\n00:06.000 --> 00:12.000\n[Placeholder caption] A slow zoom over drawn hills.\n'
    );
    items.push({
      file: `${id}.mp4`,
      id,
      collection: 'films',
      title,
      alt: `Placeholder clip: slow zoom over drawn hills titled ${title}`,
      caption: 'Synthetic placeholder clip, silent.',
      placeholder: true,
      speech: false,
      ...(id === 'film-ridge-pass' ? { captions: `${id}.vtt` } : {}),
      chapters: [
        { title: 'Opening', start: 0 },
        { title: 'Middle', start: 4 },
        { title: 'Ending', start: 8 }
      ]
    });
  }
  writeFileSync(
    join(directory, 'media.json'),
    JSON.stringify({ items }, null, 2)
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const directory = mkdtempSync(join(tmpdir(), 'fixtures-'));
  try {
    await makeFixtures(directory);
    console.log((await publish(directory)).join('\n'));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
