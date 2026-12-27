import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { allSocialArt, SOCIAL_HEIGHT, SOCIAL_WIDTH } from '@/lib/social';

export const dynamic = 'force-static';
export const dynamicParams = false;

export const generateStaticParams = () =>
  allSocialArt.map(({ path }) => ({ path }));

/** The site's dark background, around artwork of another shape. */
const BACKGROUND = '#111214';
/** Space around and between project screenshots. */
const GAP = 32;

async function load(source: string) {
  if (source.startsWith('/')) {
    return readFile(join(process.cwd(), 'public', source));
  }
  const response = await fetch(source, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${response.status} for ${source}`);
  return Buffer.from(await response.arrayBuffer());
}

// The whole of every picture is shown: it is scaled to fit, never cropped.
async function render(sources: string[]) {
  const margin = sources.length > 1 ? GAP : 0;
  const slot = Math.floor(
    (SOCIAL_WIDTH - margin * (sources.length + 1)) / sources.length
  );
  const pictures = await Promise.all(
    sources.map(async (source) =>
      sharp(await load(source))
        .resize({
          width: slot,
          height: SOCIAL_HEIGHT - margin * 2,
          fit: 'inside'
        })
        .toBuffer({ resolveWithObject: true })
    )
  );
  const used =
    pictures.reduce((sum, { info }) => sum + info.width, 0) +
    margin * (pictures.length - 1);
  let left = Math.round((SOCIAL_WIDTH - used) / 2);
  const layers = pictures.map(({ data, info }) => {
    const layer = {
      input: data,
      left,
      top: Math.round((SOCIAL_HEIGHT - info.height) / 2)
    };
    left += info.width + margin;
    return layer;
  });
  return sharp({
    create: {
      width: SOCIAL_WIDTH,
      height: SOCIAL_HEIGHT,
      channels: 3,
      background: BACKGROUND
    }
  })
    .composite(layers)
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path } = await params;
  const found = allSocialArt.find((art) => art.path.join() === path.join());
  if (!found) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(await render(found.sources)), {
    headers: { 'Content-Type': 'image/jpeg' }
  });
}
