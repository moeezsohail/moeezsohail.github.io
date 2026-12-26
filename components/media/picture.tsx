import { largest, srcSet } from '@/lib/media';
import type { ImageAsset } from '@/lib/media/types';

export function Picture({
  image,
  sizes,
  eager,
  alt,
  className
}: {
  image: ImageAsset;
  sizes: string;
  eager?: boolean;
  alt?: string;
  className?: string;
}) {
  return (
    // The media CLI already produced responsive sizes.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={className}
      src={largest(image)}
      srcSet={srcSet(image)}
      sizes={sizes}
      width={image.width}
      height={image.height}
      alt={alt ?? image.alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
    />
  );
}

export function PlaceholderPill({ children }: { children: React.ReactNode }) {
  return <span className="pill">{children}</span>;
}
