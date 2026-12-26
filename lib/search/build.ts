// Builds the search index from the same data the pages render, so it can hold
// nothing that is not already published. Runs at build time only.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { appPath } from '@/lib/apps';
import {
  about,
  education,
  experience,
  person,
  resumeHeadline,
  resumePdf,
  resumeProjects,
  skills
} from '@/lib/content';
import { films, photos } from '@/lib/media';
import type { VideoAsset } from '@/lib/media/types';
import { projects } from '@/lib/projects';
import { parseCues, type SearchEntry } from './match';

async function captionCues(film: VideoAsset) {
  const src = film.captions?.src;
  if (!src) return [];
  // Placeholder captions live in public/; published ones on the media host.
  if (src.startsWith('/')) {
    return parseCues(
      await readFile(join(process.cwd(), 'public', src), 'utf8')
    );
  }
  const response = await fetch(src);
  if (!response.ok) throw new Error(`${src}: ${response.status}`);
  return parseCues(await response.text());
}

export async function buildSearchIndex(): Promise<SearchEntry[]> {
  const projectEntries: SearchEntry[] = projects.map((project) => ({
    type: 'Project',
    title: project.name,
    url: appPath('projects', project.slug),
    context: project.tagline,
    keywords: [...project.stack, project.tier, project.status],
    text: [
      project.positioning,
      project.outcome,
      ...project.sections.flatMap((section) => [
        section.title,
        ...(section.paragraphs ?? []),
        ...(section.bullets ?? [])
      ]),
      ...project.architecture.flatMap((tier) => [
        `${tier.label}: ${tier.nodes.join(', ')}`
      ]),
      ...[...(project.cover ? [project.cover] : []), ...project.shots].map(
        (shot) => shot.caption
      ),
      project.related?.note
    ].filter((line) => line !== undefined)
  }));

  const filmEntries: SearchEntry[] = await Promise.all(
    films.map(async (film) => ({
      type: 'Film' as const,
      title: film.title,
      url: appPath('films', film.id),
      context: film.caption,
      keywords: ['film'],
      text: [film.alt],
      cues: [
        ...film.chapters.map(({ start, title }) => ({ start, text: title })),
        ...(await captionCues(film))
      ]
    }))
  );

  const photoEntries: SearchEntry[] = photos.map((photo) => ({
    type: 'Photo',
    title: photo.title,
    url: appPath('photos', photo.id),
    // The caption is where a photograph's location is written.
    context: photo.caption,
    keywords: ['photo', ...(photo.category ? [photo.category] : [])],
    text: [photo.alt]
  }));

  const aboutEntry: SearchEntry = {
    type: 'About',
    title: `About ${person.name}`,
    url: appPath('about'),
    context: `${person.title} · ${person.location}`,
    keywords: [],
    text: [
      about.lead,
      ...about.paragraphs,
      ...about.principles,
      ...about.ai,
      about.outside
    ]
  };

  const resumeEntry: SearchEntry = {
    type: 'Résumé',
    title: 'Résumé',
    url: appPath('resume'),
    context: 'Experience, projects, technical skills and education',
    keywords: ['resume', 'CV', ...skills.flatMap((group) => group.items)],
    text: [
      `${person.name}, ${resumeHeadline}, ${person.location}`,
      ...experience.flatMap((job) => [
        `${job.role}, ${job.company} · ${job.range} · ${job.location}`,
        ...job.highlights
      ]),
      ...resumeProjects.flatMap((project) => [
        `${project.name}: ${project.stack}`,
        ...project.highlights
      ]),
      ...skills.map((group) => `${group.label}: ${group.items.join(', ')}`),
      `${education.school}, ${education.degree} · ${education.years}`,
      education.detail,
      education.teaching
    ],
    download: { title: 'Download résumé (PDF)', url: resumePdf }
  };

  return [
    ...projectEntries,
    ...filmEntries,
    ...photoEntries,
    aboutEntry,
    resumeEntry
  ];
}
