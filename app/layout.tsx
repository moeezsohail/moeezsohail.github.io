import type { Metadata, Viewport } from 'next';
import { Gelasio, JetBrains_Mono, Schibsted_Grotesk } from 'next/font/google';
import { Desktop } from '@/components/desktop/desktop';
import { intro, person } from '@/lib/content';
import './globals.css';

const serif = Gelasio({ variable: '--font-serif', subsets: ['latin'] });
const sans = Schibsted_Grotesk({ variable: '--font-sans', subsets: ['latin'] });
const mono = JetBrains_Mono({ variable: '--font-mono', subsets: ['latin'] });

export const metadata: Metadata = {
  metadataBase: new URL(person.links.site),
  title: {
    default: `${person.name} — Software, photography and film`,
    template: `%s — ${person.name}`
  },
  description: intro.copy
};

export const viewport: Viewport = {
  themeColor: '#111214',
  viewportFit: 'cover'
};

export default function RootLayout({
  children
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${serif.variable} ${sans.variable} ${mono.variable}`}
    >
      <body>
        <Desktop>{children}</Desktop>
      </body>
    </html>
  );
}
