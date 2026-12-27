import { notFound } from 'next/navigation';
import { itemParams, photos } from '@/lib/media';
import { pageMetadata } from '@/lib/metadata';
import { socialArt } from '@/lib/social';

export const dynamicParams = false;

export const generateStaticParams = () => itemParams(photos);

export async function generateMetadata({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const item = photos.find(({ id }) => id === slug);
  if (!item) notFound();
  return pageMetadata(
    `/photos/${slug}/`,
    item.title,
    `${item.caption} — ${item.alt.replace(/\.$/, '')}.`,
    socialArt('photos', item.id)
  );
}

export default function Page() {
  return null;
}
