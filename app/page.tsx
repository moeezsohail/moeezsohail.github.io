import { person } from '@/lib/content';
import { socialImage } from '@/lib/metadata';

export const metadata = {
  alternates: { canonical: '/' },
  openGraph: {
    url: '/',
    type: 'website',
    siteName: person.name,
    images: [socialImage]
  },
  twitter: { card: 'summary_large_image' }
};

const profile = {
  '@context': 'https://schema.org',
  '@type': 'Person',
  name: person.name,
  jobTitle: person.title,
  description: person.tagline,
  url: person.links.site,
  sameAs: [person.links.github, person.links.linkedin],
  alumniOf: 'University of Virginia'
};

// The desktop is rendered by the layout, from the URL.
export default function Page() {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(profile) }}
    />
  );
}
