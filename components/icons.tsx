import type { AppId } from '@/lib/apps';

const paths: Record<AppId | 'min' | 'max' | 'close', React.ReactNode> = {
  photos: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="8.5" cy="9.5" r="1.4" />
      <path d="M21 15l-5-5-11 10" />
    </>
  ),
  films: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M10 9.5l5 2.5-5 2.5z" />
    </>
  ),
  projects: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M9 10l-2.5 2L9 14M15 10l2.5 2L15 14M13 9l-2 6" />
    </>
  ),
  about: (
    <>
      <circle cx="12" cy="8.5" r="3.5" />
      <path d="M5 19.5c1.5-3.2 4-4.8 7-4.8s5.5 1.6 7 4.8" />
    </>
  ),
  resume: (
    <>
      <path d="M7 3h8l4 4v14H7z" />
      <path d="M14 3v5h5M10 13h6M10 17h4" />
    </>
  ),
  min: <path d="M5 12h14" />,
  max: <rect x="5" y="5" width="14" height="14" rx="1.5" />,
  close: <path d="M6 6l12 12M18 6L6 18" />
};

export function Icon({
  name,
  size = 18
}: {
  name: keyof typeof paths;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}
