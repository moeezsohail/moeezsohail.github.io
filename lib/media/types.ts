export type Source = { src: string; width: number };

type Base = {
  id: string;
  title: string;
  alt: string;
  caption: string;
  /** True for synthetic stand-ins that the UI must label. */
  placeholder: boolean;
};

export type ImageAsset = Base & {
  kind: 'image';
  collection: 'photos' | 'wallpapers' | 'projects';
  category?: string;
  width: number;
  height: number;
  sources: Source[];
};

export type VideoAsset = Base & {
  kind: 'video';
  collection: 'films';
  duration: number;
  width: number;
  height: number;
  poster: string;
  sources: {
    src: string;
    type: 'video/webm' | 'video/mp4';
    /** Media query limiting which screens use this rendition. */
    media?: string;
  }[];
  chapters: { title: string; start: number }[];
  /** True when the film contains speech, which then requires captions. */
  speech: boolean;
  captions?: { src: string; srclang: string; label: string };
};

export type Asset = ImageAsset | VideoAsset;
export type Manifest = { schemaVersion: 1; assets: Asset[] };
