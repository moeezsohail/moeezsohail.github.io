import { notFound } from 'next/navigation';
import { pageMetadata } from '@/lib/metadata';
import { findProject, projects } from '@/lib/projects';
import { socialArt } from '@/lib/social';

export const dynamicParams = false;

export const generateStaticParams = () =>
  projects.flatMap(({ slug, formerSlugs = [] }) =>
    [slug, ...formerSlugs].map((each) => ({ slug: each }))
  );

export async function generateMetadata({
  params
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const project = findProject(slug);
  if (!project) notFound();
  return pageMetadata(
    // A former address names the current one as canonical.
    `/projects/${project.slug}/`,
    project.positioning
      ? `${project.name} — ${project.positioning.replace(/\.$/, '')}`
      : project.name,
    project.tagline,
    socialArt('projects', project.slug)
  );
}

export default function Page() {
  return null;
}
