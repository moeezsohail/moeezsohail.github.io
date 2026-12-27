import type { Metadata } from 'next';
import { person } from '@/lib/content';

export const socialImage = {
  url: '/og.png',
  width: 1200,
  height: 630,
  alt: 'Moeez Sohail — Software Engineer and Product Builder'
};

type SocialImage = typeof socialImage & { type?: string };

export function pageMetadata(
  path: string,
  title: string,
  description: string,
  // Pages without artwork of their own share the branded card.
  image: SocialImage = socialImage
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
      siteName: person.name,
      images: [image]
    },
    twitter: { card: 'summary_large_image' }
  };
}
