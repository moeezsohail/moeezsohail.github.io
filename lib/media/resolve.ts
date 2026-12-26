// Turns bucket keys into URLs. Repository placeholders are served as they are.
import type { Asset } from './types.ts';

const BASE =
  /^(https:\/\/[a-z0-9.-]+|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?)$/;

export function resolveAssets(assets: Asset[], base?: string): Asset[] {
  const url = (path: string) => {
    if (path.startsWith('/')) return path;
    if (!base || !BASE.test(base)) {
      throw new Error(
        'Set NEXT_PUBLIC_MEDIA_BASE_URL to an https origin (or a localhost one)'
      );
    }
    return `${base}/${path}`;
  };
  return assets.map((asset) => {
    if (asset.kind === 'image') {
      const sources = asset.sources.map((s) => ({ ...s, src: url(s.src) }));
      return { ...asset, sources };
    }
    return {
      ...asset,
      poster: url(asset.poster),
      sources: asset.sources.map((s) => ({ ...s, src: url(s.src) })),
      ...(asset.captions && {
        captions: { ...asset.captions, src: url(asset.captions.src) }
      })
    };
  });
}
