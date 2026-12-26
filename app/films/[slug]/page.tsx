import { notFound } from 'next/navigation';
import { itemParams, films } from '@/lib/media';
import { pageMetadata } from '@/lib/metadata';

export const dynamicParams = false;

export const generateStaticParams = () => itemParams(films);

export async function generateMetadata({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const item = films.find(({ id }) => id === slug);
  if (!item) notFound();
  return pageMetadata(`/films/${slug}/`, item.title, item.caption);
}

export default function Page() {
  return null;
}
