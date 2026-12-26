import type { Metadata } from 'next';

export const socialImage = {
  url: '/og.png',
  width: 1200,
  height: 630,
  alt: 'Moeez Sohail — Software Engineer and Product Builder'
};

export function pageMetadata(
  path: string,
  title: string,
  description: string
): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      url: path,
      type: 'website',
      images: [socialImage]
    },
    twitter: { card: 'summary_large_image' }
  };
}
