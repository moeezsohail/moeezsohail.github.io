export const person = {
  name: 'Moeez Sohail',
  title: 'Software Engineer & Product Builder',
  tagline:
    'Backend-focused full-stack software engineer with experience across Java, TypeScript, distributed systems, AWS, production engineering and native Apple development.',
  email: 'moeezsohail11@gmail.com',
  location: 'Washington DC / Northern Virginia',
  links: {
    linkedin: 'https://www.linkedin.com/in/moeezsohail',
    github: 'https://github.com/moeezsohail',
    site: 'https://moeezsohail.com'
  }
} as const;

export const about = {
  lead: 'I love building things.',
  paragraphs: [
    'I’m a software engineer with a backend foundation and a growing range across full-stack development, distributed systems, cloud infrastructure and native Apple applications.',
    'Professionally, I’m a Software Engineer II at Cvent, working on complex systems with Java, TypeScript and AWS, from technical design and service modernization to production reliability and cross-team feature delivery.',
    'Outside of work, I build products for problems I run into myself, from simplifying group travel with TripSova to making my video archive searchable with local AI.'
  ],
  principles: [
    'Experiences that are intuitive',
    'Software that performs',
    'Shipping quickly, without unnecessary complexity',
    'Security from the start'
  ],
  ai: [
    'I use Claude Code heavily and run several coding workflows at once, for research, planning, implementation, testing and review. I build reusable agent workflows and automation around that.',
    'The agents don’t own the outcome. I challenge the designs they propose, verify the results and stay responsible for product direction, engineering decisions and quality.'
  ],
  outside:
    'Beyond software, I travel, photograph and make films. Exploring a new place with a camera is another outlet for the same curiosity that drives my engineering.'
};

/** The home page's opening words. */
export const intro = {
  headline: 'Software Engineer. Product Builder.',
  copy: 'I build reliable software, design thoughtful systems and turn ideas into products. My work spans backend engineering, full-stack development, cloud infrastructure and AI-native applications.'
};

export type ExperienceItem = {
  company: string;
  location: string;
  role: string;
  range: string;
  highlights: string[];
};

export const experience: ExperienceItem[] = [
  {
    company: 'Cvent',
    location: 'McLean, VA',
    role: 'Software Engineer II',
    range: 'Mar 2025 – Present',
    highlights: [
      'Shipped Instant Book booking and checkout features to production across Java and Dropwizard microservices on AWS.',
      'Lead technical design for an in-development cross-team messaging feature spanning multiple microservices and databases, and own an implementation stream. Authored design docs and decision briefs, coordinated architecture reviews with architects and owning teams, and broke the work into tickets and swimlanes for parallel development.',
      'Completed a consolidation of legacy services and their databases.',
      'Resolve production incidents and improve the performance and reliability of booking and checkout services, while reviewing peers’ code and supporting teammates.'
    ]
  },
  {
    company: 'Cvent',
    location: 'McLean, VA',
    role: 'Software Engineer I',
    range: 'Jun 2023 – Mar 2025',
    highlights: [
      'Built new Java backend services for booking and checkout, using AWS ECS, Lambda and DynamoDB to aggregate and process booking data.',
      'Implemented full-stack search filtering with React and GraphQL, and a distributed rollback across services.',
      'Helped modernize legacy SOAP partner integrations to REST and improved external API reliability and performance.'
    ]
  },
  {
    company: 'Cvent',
    location: 'McLean, VA',
    role: 'Software Engineering Intern',
    range: 'Jun 2022 – Aug 2022',
    highlights: [
      'Refactored Apollo data sources to improve caching and performance of GraphQL queries over REST APIs.',
      'Built a React UI with React Testing Library coverage to help developers refactor and test a complex Instant Book interface.'
    ]
  }
];

export const resumeHeadline = 'Backend-focused Full-Stack Software Engineer';

export const resumePdf = '/Moeez-Sohail-Resume.pdf';

export const resumeProjects = [
  {
    name: 'TripSova',
    stack: 'SwiftUI, TypeScript, Next.js, PostgreSQL',
    highlights: [
      'Designed and shipped a collaborative travel app to the public App Store, reaching 40 registered users.',
      'Engineered multi-currency expense allocation, duplicate-safe transactions, resilient authentication and backward-compatible mobile APIs.'
    ]
  },
  {
    name: 'Mission Control',
    stack: 'SwiftUI, TypeScript, PostgreSQL, MCP',
    highlights: [
      'Directed AI-agent-assisted development of a native Apple personal operating system that connects AI assistants through MCP.',
      'Established granular AI authorization, idempotent writes, optimistic concurrency, encrypted backups and automated restore verification.'
    ]
  },
  {
    name: 'LocalLens + Homelab',
    stack: 'Python, FastAPI, Whisper, CLIP, Docker',
    highlights: [
      'Built local speech and visual search over a personal video archive, exposed to AI assistants through a secure read-only gateway.'
    ]
  }
];

export const education = {
  school: 'University of Virginia',
  degree: 'B.S. Computer Science',
  years: '2019 – 2023',
  detail: 'GPA 3.8 · Highest Distinction',
  teaching:
    'Undergraduate Teaching Assistant for Software Development Methods and Data Structures, 2020 – 2023'
};

export const skills = [
  {
    label: 'Languages',
    items: ['Java', 'TypeScript', 'JavaScript', 'Swift', 'Python']
  },
  {
    label: 'Backend',
    items: [
      'Spring Boot',
      'Dropwizard',
      'Node.js',
      'GraphQL',
      'Apollo',
      'OpenAPI'
    ]
  },
  { label: 'Frontend', items: ['React', 'Next.js', 'Redux'] },
  {
    label: 'Cloud',
    items: [
      'AWS (Lambda, API Gateway, Step Functions, EventBridge, S3, DynamoDB, ECS, EC2, RDS, IAM, VPC, CloudWatch, AWS CDK)',
      'Docker',
      'CI/CD'
    ]
  },
  {
    label: 'Data & Messaging',
    items: [
      'PostgreSQL',
      'Microsoft SQL Server',
      'SQLite',
      'OpenSearch',
      'RabbitMQ'
    ]
  },
  {
    label: 'Testing',
    items: [
      'JUnit',
      'Mockito',
      'Jest',
      'React Testing Library',
      'Karate',
      'Playwright',
      'WebdriverIO'
    ]
  },
  {
    label: 'Observability & Operations',
    items: ['Datadog', 'PagerDuty', 'production incident response']
  }
];

/** Kept for later: deployment is disabled, so no page shows it. */
export const archivedProjects = [
  {
    title: 'Humza Prints',
    period: '2026 – Present',
    category: 'Commerce',
    description:
      'An e-commerce platform for custom framing and automotive fine-art prints, with integrated payments and order fulfillment.',
    proof:
      'Production commerce stack with active customer usage, order lifecycle automation, and admin operations tooling.',
    highlights: [
      'Built a polished Next.js + TypeScript storefront across home, shop, product, cart, and post-purchase flows used by active customers.',
      'PostgreSQL + GraphQL power both the product catalog and CMS-style page editing so content updates ship without redeploys.',
      'Stripe Checkout + webhook orchestration run the purchase lifecycle end-to-end, including order confirmations and first-time discount handling.'
    ],
    tags: [
      'Next.js',
      'TypeScript',
      'PostgreSQL',
      'GraphQL',
      'Stripe',
      'Auth0',
      'Resend',
      'Playwright',
      'Vercel'
    ],
    coreStack: ['Next.js', 'TypeScript', 'PostgreSQL', 'GraphQL', 'Stripe'],
    opsQuality: ['Auth0', 'Resend', 'Playwright', 'Vercel'],
    href: 'https://humzaprints.com',
    featured: true
  }
];
