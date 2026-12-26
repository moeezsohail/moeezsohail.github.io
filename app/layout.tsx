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
    default: `${person.name} — Software Engineer & Photographer`,
    template: `%s — ${person.name}`
  },
  description: intro.copy,
  // Stops iOS browsers turning captions such as place names into links to a
  // guessed map pin. Real links are written as anchors.
  formatDetection: {
    address: false,
    date: false,
    email: false,
    telephone: false
  },
  // Chrome on iOS also has its own detector.
  other: { chrome: 'nointentdetection' },
  icons: {
    icon: [
      {
        url: '/brand/favicon-light.svg',
        type: 'image/svg+xml',
        media: '(prefers-color-scheme: light)'
      },
      {
        url: '/brand/favicon-dark.svg',
        type: 'image/svg+xml',
        media: '(prefers-color-scheme: dark)'
      },
      {
        url: '/brand/favicon-32x32-light.png',
        sizes: '32x32',
        type: 'image/png',
        media: '(prefers-color-scheme: light)'
      },
      {
        url: '/brand/favicon-32x32-dark.png',
        sizes: '32x32',
        type: 'image/png',
        media: '(prefers-color-scheme: dark)'
      }
    ],
    apple: [
      {
        url: '/brand/apple-touch-icon.png',
        sizes: '180x180',
        type: 'image/png'
      }
    ]
  }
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
