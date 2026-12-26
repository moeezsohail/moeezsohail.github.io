import { notFound } from 'next/navigation';
import { itemParams, photos } from '@/lib/media';
import { pageMetadata } from '@/lib/metadata';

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
  return pageMetadata(`/photos/${slug}/`, item.title, item.caption);
}

export default function Page() {
  return null;
}
