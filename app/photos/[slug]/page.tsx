import { photos } from '@/lib/media';
import { pageMetadata } from '@/lib/metadata';

export const dynamicParams = false;

export const generateStaticParams = () =>
  photos.map(({ id }) => ({ slug: id }));

export async function generateMetadata({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const item = photos.find(({ id }) => id === slug)!;
  return pageMetadata(`/photos/${slug}/`, item.title, item.caption);
}

export default function Page() {
  return null;
}
