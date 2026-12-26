import { notFound } from 'next/navigation';
import { pageMetadata } from '@/lib/metadata';
import { findProject, projects } from '@/lib/projects';

export const dynamicParams = false;

export const generateStaticParams = () =>
  projects.map(({ slug }) => ({ slug }));

export async function generateMetadata({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const project = findProject(slug);
  if (!project) notFound();
  return pageMetadata(
    `/projects/${slug}/`,
    `${project.name} case study`,
    project.tagline
  );
}

export default function Page() {
  return null;
}
