// Engineering projects. Every claim here should be checkable against the
// project's own code or stated by the owner; add no metrics without a source.
// This file is public: no private hosts, ports or infrastructure details.

export type Shot = {
  src: string;
  alt: string;
  caption: string;
  width: number;
  height: number;
};

/** One row of an architecture diagram; requests flow from top to bottom. */
export type Tier = { label: string; nodes: string[] };

export type Section = {
  title: string;
  paragraphs?: string[];
  bullets?: string[];
};

export type Project = {
  slug: string;
  name: string;
  /** Short product positioning, shown under the name and in the page title. */
  positioning?: string;
  /** Earlier addresses that still lead here. */
  formerSlugs?: string[];
  tier: 'Flagship' | 'Featured' | 'Experiment';
  status: string;
  tagline: string;
  /** The result worth knowing before opening the project. */
  outcome: string;
  stack: string[];
  cover?: Shot;
  architecture: Tier[];
  sections: Section[];
  shots: Shot[];
  related?: { slug: string; note: string };
  links: { label: string; href: string }[];
  /** A film on this site made with the help of the project. */
  film?: { id: string; label: string };
};

const phone = (
  name: string,
  alt: string,
  caption: string,
  height = 1391,
  width = 640
): Shot => ({
  src: `/projects/${name}.webp`,
  alt,
  caption,
  width,
  height
});

const tripsovaPlan = phone(
  'tripsova-plan',
  'TripSova trip screen for a demo trip to Iceland, with travelers, itinerary, cost, bookings and places',
  'A shared trip (App Store screenshot, demo data)'
);

export const projects: Project[] = [
  {
    slug: 'tripsova',
    name: 'TripSova',
    tier: 'Flagship',
    status: 'Public App Store release',
    tagline:
      'Collaborative trip planning with itineraries, bookings, shared expenses and group polls in one app.',
    outcome:
      '40 registered users, and used on real trips, including Puerto Rico.',
    stack: ['SwiftUI', 'TypeScript', 'Next.js', 'PostgreSQL'],
    cover: tripsovaPlan,
    architecture: [
      { label: 'Clients', nodes: ['Native iOS app (SwiftUI)', 'Web app'] },
      {
        label: 'Application',
        nodes: ['Next.js API (TypeScript)', 'Authentication', 'AI assistant']
      },
      {
        label: 'Data',
        nodes: ['PostgreSQL, raw SQL', 'Versioned migrations']
      }
    ],
    sections: [
      {
        title: 'The problem',
        paragraphs: [
          'I planned trips in Notion and split their costs in Splitwise. The plan and the money lived apart, and neither held the whole trip. TripSova brings them together.'
        ],
        bullets: [
          'Collaborative planning, itineraries and bookings',
          'Shared expenses, multi-currency allocation and settlements',
          'Group polls and AI-assisted planning'
        ]
      },
      {
        title: 'Product evolution',
        paragraphs: [
          'TripSova began on the web, and its first iOS version wrapped the web app. I replaced that wrapper with a native SwiftUI application for an experience that behaves like an iPhone app.'
        ]
      },
      {
        title: 'Financial correctness',
        bullets: [
          'Money is calculated in integer minor units, never floating point.',
          'Splits use largest-remainder allocation, so shares always add up to the total.',
          'Each expense and settlement submission carries a client request ID backed by a unique index, so a retry returns the same record instead of creating a second one.',
          'SQL is written by hand, with no ORM, so queries and constraints stay explicit.'
        ]
      },
      {
        title: 'Authentication and unreliable networks',
        bullets: [
          'Concurrent requests share one in-flight token refresh.',
          'Only reads are replayed automatically after a refresh. A write that might not be idempotent waits for the user to retry.',
          'A stalled network is not treated as a rejected session, so people stay signed in.'
        ]
      },
      {
        title: 'Shipping to installed apps',
        bullets: [
          'Old app versions stay on phones indefinitely, so API and database changes must stay compatible with every released build.',
          'Migrations run before the new code is built. A failed migration stops the deployment and leaves the current release live.',
          'Account deletion removes personal data while protecting what collaborators share, and permissions are enforced on the server.'
        ]
      },
      {
        title: 'AI-assisted engineering',
        paragraphs: [
          'I build TripSova with coding agents, including Claude Code, across research, planning, implementation, testing and review. I set the direction, challenge proposed designs and decide what is good enough to ship.'
        ]
      },
      {
        title: 'Release and lessons',
        paragraphs: [
          'TripSova is on the public App Store with 40 registered users, and it has been used to run real trips.'
        ],
        bullets: [
          'Public release changes the rules: compatibility now outranks tidiness.',
          'Money and retries deserve design up front, not a later fix.'
        ]
      }
    ],
    shots: [
      phone(
        'tripsova-balances',
        'TripSova balances screen showing who owes whom and each traveler’s net position',
        'Balances and settlements'
      ),
      phone(
        'tripsova-itinerary',
        'TripSova day-by-day itinerary with a flight and a stay pulled from bookings',
        'Itinerary with bookings and map'
      ),
      phone(
        'tripsova-polls',
        'TripSova group poll asking where to go in spring, with votes per destination',
        'Group polls'
      )
    ],
    links: [
      { label: 'Visit TripSova', href: 'https://tripsova.com' },
      {
        label: 'App Store',
        href: 'https://apps.apple.com/us/app/tripsova/id6762059023'
      }
    ]
  },
  {
    slug: 'mission-control',
    name: 'Mission Control',
    tier: 'Flagship',
    status: 'Private production system',
    tagline:
      'A personal operating system whose context stays with me, not with one AI provider, shared with assistants only as far as I allow.',
    outcome:
      'Running in production with native Apple apps, and exercised with a real ChatGPT connection.',
    stack: ['SwiftUI', 'TypeScript', 'PostgreSQL', 'MCP', 'OAuth + PKCE'],
    cover: phone(
      'mission-control-today',
      'Mission Control Today screen with a current focus and tasks, filled with synthetic data',
      'Today view (synthetic data)'
    ),
    architecture: [
      {
        label: 'Clients',
        nodes: ['iPhone, iPad and Mac app', 'AI assistant over MCP']
      },
      {
        label: 'Boundary',
        nodes: ['OAuth sign-in', 'Per-client, per-data-area permissions']
      },
      {
        label: 'Application',
        nodes: ['TypeScript API and MCP server', 'Audit log']
      },
      {
        label: 'Data',
        nodes: ['PostgreSQL', 'Encrypted backups', 'Restore drills']
      }
    ],
    sections: [
      {
        title: 'The problem: fragmented context',
        paragraphs: [
          'AI assistants lose context between conversations, and each provider has its own limits. I wanted goals, projects, tasks, notes and decisions to live in one place that any authorized assistant can use.'
        ]
      },
      {
        title: 'My role',
        paragraphs: [
          'I directed an AI-agent-assisted development process: I set the product direction, made the product decisions and accepted or rejected the results. Coding agents did much of the implementation and design work.'
        ]
      },
      {
        title: 'Authorization and revocation',
        bullets: [
          'AI access is off by default. Signing in grants nothing.',
          'Read or read-and-write is set per client and per data area, and can be revoked at any time.',
          'Permissions are read inside the same transaction as the work, so a change applies from the next request.',
          'An AI token works only on the AI endpoint, so a client cannot change its own permissions.',
          'No tool can delete records or change settings.'
        ]
      },
      {
        title: 'Write correctness',
        bullets: [
          'Idempotency keys make retries safe.',
          'Updates name the version they expect, so a stale write is rejected instead of silently overwriting.',
          'Batch writes succeed together or not at all.'
        ]
      },
      {
        title: 'Backup and recovery',
        paragraphs: [
          'Backups are encrypted. A restore drill rebuilds one into a new database, checks its contents and permissions, and removes it. Deployments and migrations pass gates before reaching production.'
        ]
      },
      {
        title: 'Limitations and next steps',
        bullets: [
          'ChatGPT is the only AI client verified in production.',
          'The apps need a connection; there is no offline editing.',
          'It is built for a single user.',
          'A backup restore can lose up to about a day of changes if other recovery options are unavailable.'
        ]
      }
    ],
    shots: [
      phone(
        'mission-control-ai-access',
        'Mission Control AI access settings with read, read and write, or off chosen for each data area',
        'AI access, per data area (synthetic data)',
        852
      )
    ],
    links: []
  },
  {
    slug: 'locallens',
    formerSlugs: ['videoai'],
    name: 'LocalLens',
    positioning: 'Local-first AI video discovery.',
    tier: 'Featured',
    status: 'Personal tool, runs locally',
    tagline:
      'Search hours of footage using natural language, visual content and spoken words. Your media stays local.',
    outcome:
      'Used to find footage for TripSova promotional videos and a Puerto Rico destination film.',
    stack: [
      'Python',
      'FastAPI',
      'Next.js',
      'Whisper',
      'CLIP',
      'Vector search',
      'Local LLMs'
    ],
    architecture: [
      { label: 'Source', nodes: ['Video archive'] },
      {
        label: 'Indexing',
        nodes: ['Whisper transcription', 'CLIP frame embeddings']
      },
      { label: 'Indexes', nodes: ['Text vectors', 'Image vectors'] },
      { label: 'Query', nodes: ['Rank fusion', 'Optional local LLM rerank'] },
      { label: 'Interfaces', nodes: ['Web UI', 'AI assistants via Homelab'] }
    ],
    sections: [
      {
        title: 'The problem of finding footage',
        paragraphs: [
          'With hours of personal footage and terabytes of media, finding the right clip was the slowest part of making a film.'
        ]
      },
      {
        title: 'Local-first search',
        paragraphs: [
          'Transcription, embeddings and ranking all run locally, so footage never leaves my hardware to be indexed.'
        ],
        bullets: [
          'Whisper transcribes speech; CLIP embeds sampled frames.',
          'Speech and pictures live in separate indexes, because their scores are not comparable.',
          'A custom rank fusion combines position and quality within each index, with an optional local LLM rerank.'
        ]
      },
      {
        title: 'Identity and incremental indexing',
        paragraphs: [
          'Assets are identified by a hash of their content, not their path, and unchanged videos are verified and skipped on the next run.'
        ]
      },
      {
        title: 'Two bugs worth keeping',
        bullets: [
          'Timestamps: the frame sampler stored a frame from about 2.5 seconds after its label. The fix corrects the time when it is read, so nothing needed re-indexing.',
          'Consistency: a long-running API cached indexes that other processes were rewriting. It now opens each index per search, under a lock.'
        ]
      },
      {
        title: 'In the filmmaking workflow',
        paragraphs: [
          'LocalLens has materially improved how I edit. Through the Homelab gateway, AI assistants can search the archive and look at matching frames. I have not measured retrieval accuracy or time saved.'
        ]
      }
    ],
    shots: [],
    related: {
      slug: 'homelab',
      note: 'LocalLens finds the footage. Homelab is how an AI assistant reaches it safely.'
    },
    links: [],
    film: {
      id: 'puerto-rico-sunday-rain',
      label: 'Watch the Puerto Rico film'
    }
  },
  {
    slug: 'homelab',
    name: 'Homelab',
    tier: 'Featured',
    status: 'Self-hosted, personal',
    tagline:
      'Self-hosted media services with a read-only gateway that lets AI assistants use them without opening up the machine.',
    outcome:
      'AI assistants can search video and photos through one narrow, read-only door.',
    stack: [
      'Docker Compose',
      'Python',
      'MCP SDK',
      'Reverse proxy',
      'Prometheus',
      'Grafana',
      'JavaScript viewer'
    ],
    architecture: [
      { label: 'Callers', nodes: ['AI assistants'] },
      { label: 'Ingress', nodes: ['Outbound tunnels only'] },
      {
        label: 'Gateway',
        nodes: ['Read-only MCP server', 'Authentication and sanitizing']
      },
      {
        label: 'Services, local only',
        nodes: ['LocalLens search', 'Photo library']
      }
    ],
    sections: [
      {
        title: 'The problem',
        paragraphs: [
          'I wanted to manage terabytes of personal media on my own infrastructure, and still be able to ask an assistant about it.'
        ]
      },
      {
        title: 'A gateway that can only read',
        bullets: [
          'Traffic arrives through tunnels; the gateway listens only on the machine itself.',
          'There is no shell, arbitrary path, delete or indexing tool.',
          'Upstream access is least-privilege: searching and downloading use separate keys.',
          'Model-facing results omit file paths, checksums and GPS coordinates, and errors are sanitized.'
        ]
      },
      {
        title: 'Delivering large files',
        bullets: [
          'Original photos are sent to an in-chat viewer in chunks, with retries and resume.',
          'Each chunk is checked, and the whole file is verified by SHA-256 before it is marked as verified.'
        ]
      },
      {
        title: 'Operations and limits',
        paragraphs: [
          'Services run with Docker Compose behind a reverse proxy, with Prometheus and Grafana for metrics. This is a personal platform: it is not a highly available or disaster-proof one.'
        ]
      }
    ],
    shots: [],
    related: {
      slug: 'locallens',
      note: 'LocalLens provides the video search that this gateway exposes.'
    },
    links: []
  },
  {
    slug: 'pomostep',
    name: 'PomoStep',
    tier: 'Experiment',
    status: 'Unreleased experiment',
    tagline:
      'Focused work sessions with movement breaks, for iPhone and Apple Watch.',
    outcome:
      'A collaborative concept, scoped down to a small local-first app. Not released, and the roadmap is undecided.',
    stack: [
      'SwiftUI',
      'watchOS',
      'ActivityKit',
      'Core Motion',
      'Watch Connectivity'
    ],
    cover: phone(
      'pomostep-focus',
      'PomoStep focus timer screen ready to start a ten minute deep work session',
      'Focus timer',
      955,
      440
    ),
    architecture: [
      { label: 'Devices', nodes: ['iPhone app', 'Apple Watch app'] },
      { label: 'Sync', nodes: ['Watch Connectivity session state'] },
      { label: 'System', nodes: ['Step tracking', 'Live Activity'] }
    ],
    sections: [
      {
        title: 'Where it came from',
        paragraphs: [
          'The idea was a friend’s. We started before AI coding agents were widespread. I later revived it with AI-assisted development and grew it into a much larger social, gamified product.'
        ]
      },
      {
        title: 'Cutting scope',
        paragraphs: [
          'After reconsidering, I reduced it to a lightweight local-first app. Neither version has been released on the App Store, and I don’t currently use it myself.'
        ]
      },
      {
        title: 'Engineering',
        bullets: [
          'Native iPhone and Apple Watch development',
          'Session state synchronized across the two devices',
          'Step tracking, app lifecycle handling and Live Activities'
        ]
      }
    ],
    shots: [],
    links: [{ label: 'Promotional site', href: 'https://pomostep.com/' }]
  }
];

export const findProject = (slug?: string) =>
  projects.find(
    (project) =>
      project.slug === slug || project.formerSlugs?.includes(slug ?? '')
  );
