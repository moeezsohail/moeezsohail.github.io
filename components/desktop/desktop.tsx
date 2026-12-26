'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  useEffect,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore
} from 'react';
import { type AppId, appPath, apps, navApps, parseRoute } from '@/lib/apps';
import { intro, person } from '@/lib/content';
import {
  films,
  hasPlaceholders,
  largest,
  photos,
  srcSet,
  wallpapers
} from '@/lib/media';
import { AboutApp } from '../apps/about';
import { FilmsApp } from '../apps/films';
import { PhotosApp } from '../apps/photos';
import { ProjectsApp } from '../apps/projects';
import { ResumeApp } from '../apps/resume';
import { Icon } from '../icons';
import { Picture } from '../media/picture';
import { Palette } from './palette';
import { AppWindow } from './window';
import { focusedApp, initialState, reduce } from './window-state';

const wideQuery = '(min-width: 768px)';
const isNarrow = () => !window.matchMedia(wideQuery).matches;
function watchWidth(onChange: () => void) {
  const query = window.matchMedia(wideQuery);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

export function Desktop({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const route = parseRoute(pathname);
  const [state, dispatch] = useReducer(reduce, route, initialState);
  const [seenPath, setSeenPath] = useState(pathname);
  const [backdrop, setBackdrop] = useState(0);
  const [palette, setPalette] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const moveFocusTo = useRef<AppId | null>(null);

  // The URL drives which window is in front.
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    dispatch({ type: 'route', route });
  }

  const focused = focusedApp(state);
  const visible = state.order.filter((id) => !state.minimized.includes(id));
  const home = pathname === '/';
  // Phones show only the focused window, so a film elsewhere is out of sight.
  const narrow = useSyncExternalStore(watchWidth, isNarrow, () => false);
  const filmsShown =
    visible.includes('films') && (!narrow || (focused === 'films' && !home));
  const wallpaper = wallpapers[backdrop % wallpapers.length];

  const go = (path: string) => router.push(path, { scroll: false });

  const open = (app: AppId) => {
    moveFocusTo.current = app;
    dispatch({ type: 'open', app });
    go(appPath(app));
    // Phones show one page at a time, so each app starts at its top.
    if (!window.matchMedia(wideQuery).matches) {
      window.scrollTo(0, 0);
    }
  };

  /** After a window leaves, show the next one down or the bare desktop. */
  const leave = (type: 'close' | 'minimize', app: AppId) => {
    const next = visible.filter((id) => id !== app).at(-1);
    dispatch({ type, app });
    if (app === route?.app) go(next ? appPath(next) : '/');
    document.getElementById(`dock-${app}`)?.focus();
  };

  const clear = () => dispatch({ type: 'closeAll' });

  // The mobile header turns solid once content scrolls beneath it.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [pathname]);

  useEffect(() => {
    const app = moveFocusTo.current;
    if (!app) return;
    moveFocusTo.current = null;
    document.getElementById(`window-${app}`)?.focus({ preventScroll: true });
  });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const typing = (event.target as HTMLElement).closest(
        'input:not([type="range"]), textarea'
      );
      const modal = document.querySelector('dialog[open]');
      const command = event.metaKey || event.ctrlKey;
      if (command && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPalette((value) => !value);
      } else if (modal) {
        return;
      } else if (event.key === '/' && !typing && !command) {
        event.preventDefault();
        setPalette(true);
      } else if (event.altKey && /^Digit[1-5]$/.test(event.code)) {
        event.preventDefault();
        const app = navApps[Number(event.code.slice(5)) - 1];
        if (app) open(app.id);
      } else if (
        event.key === 'Escape' &&
        focused &&
        state.maximized.includes(focused)
      ) {
        dispatch({ type: 'maximize', app: focused, value: false });
      }
    };
    window.addEventListener('keydown', onKey);
    // Tells tests that shortcuts and dock behaviour are now attached.
    document.documentElement.dataset.ready = 'true';
    return () => window.removeEventListener('keydown', onKey);
  });

  const content = (app: AppId) => {
    const item = route?.app === app ? route.item : undefined;
    switch (app) {
      case 'photos':
        return <PhotosApp selected={item} />;
      case 'films':
        return <FilmsApp selected={item ?? state.film} active={filmsShown} />;
      case 'projects':
        return <ProjectsApp />;
      case 'about':
        return <AboutApp />;
      case 'resume':
        return <ResumeApp />;
    }
  };

  const commands = [
    ...navApps.map((app) => ({
      label: `Open ${app.label}`,
      run: () => open(app.id)
    })),
    {
      label: 'Next backdrop',
      run: () => setBackdrop((value) => value + 1)
    },
    {
      label: 'Close all windows',
      run: () => {
        clear();
        go('/');
      }
    }
  ];

  return (
    <div
      className="desktop"
      data-home={home || undefined}
      data-scrolled={scrolled || undefined}
    >
      <a className="skip-link" href="#content">
        Skip to content
      </a>

      {wallpaper && (
        <div className="wallpaper" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={wallpaper.id}
            src={largest(wallpaper)}
            srcSet={srcSet(wallpaper)}
            sizes="100vw"
            alt=""
            fetchPriority="high"
          />
        </div>
      )}

      <header className="topbar">
        <Link href="/" className="brand" onClick={clear}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/ms-editorial-mark-dark.svg"
            alt=""
            width={20}
            height={20}
          />
          <span>{person.name}</span>
        </Link>
        <div className="row">
          {hasPlaceholders && <span className="pill">PLACEHOLDER MEDIA</span>}
          <button
            id="search-button"
            type="button"
            className="quiet-button"
            onClick={() => setPalette(true)}
          >
            Search
          </button>
        </div>
      </header>

      <main id="content" tabIndex={-1}>
        {children}
        {visible.length === 0 && home && (
          <div className="intro">
            <h1>{person.name}</h1>
            <p>{intro.copy}</p>
            <div className="row">
              <Link className="intro-link primary" href={appPath('photos')}>
                Open Photos
              </Link>
              {navApps.some((app) => app.id === 'films') && (
                <Link className="intro-link" href={appPath('films')}>
                  Watch Films
                </Link>
              )}
            </div>
          </div>
        )}
        {home && (
          <div className="home-feed">
            {films[0] && (
              <>
                <h2>Film</h2>
                <Link href={appPath('films', films[0].id)}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={films[0].poster}
                    alt=""
                    width={films[0].width}
                    height={films[0].height}
                    loading="lazy"
                  />
                  <span>
                    {films[0].title}
                    {films[0].placeholder && ' (placeholder)'}
                  </span>
                </Link>
              </>
            )}
            <h2>Recent photos</h2>
            {photos.slice(0, 2).map((photo) => (
              <Link key={photo.id} href={appPath('photos', photo.id)}>
                <Picture image={photo} sizes="100vw" />
                <span>
                  {photo.title}
                  {photo.placeholder && ' (placeholder)'}
                </span>
              </Link>
            ))}
            <Link className="intro-link" href={appPath('projects')}>
              Explore software projects
            </Link>
          </div>
        )}
        {apps
          .filter((app) => state.order.includes(app.id))
          .map((app) => (
            <AppWindow
              key={app.id}
              id={app.id}
              label={app.label}
              layer={state.order.indexOf(app.id)}
              focused={focused === app.id}
              hidden={state.minimized.includes(app.id)}
              maximized={state.maximized.includes(app.id)}
              offset={state.offsets[app.id]}
              heading={route?.app === app.id ? 'h1' : 'h2'}
              onFocus={() => {
                dispatch({ type: 'open', app: app.id });
                router.replace(appPath(app.id), { scroll: false });
              }}
              onMove={(x, y) => dispatch({ type: 'move', app: app.id, x, y })}
              onMinimize={() => leave('minimize', app.id)}
              onMaximize={() =>
                dispatch({
                  type: 'maximize',
                  app: app.id,
                  value: !state.maximized.includes(app.id)
                })
              }
              onClose={() => leave('close', app.id)}
            >
              {content(app.id)}
            </AppWindow>
          ))}
      </main>

      {home && wallpapers.length > 1 && visible.length === 0 && (
        <button
          type="button"
          className="quiet-button backdrop-button"
          onClick={() => setBackdrop((value) => value + 1)}
        >
          {wallpaper.title} · Next backdrop
        </button>
      )}

      <nav className="dock" aria-label="Applications">
        {navApps.map((app) => (
          <Link
            key={app.id}
            id={`dock-${app.id}`}
            href={appPath(app.id)}
            scroll={false}
            data-open={state.order.includes(app.id) || undefined}
            aria-current={focused === app.id ? 'page' : undefined}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey) return;
              event.preventDefault();
              const wide = window.matchMedia(wideQuery).matches;
              if (wide && focused === app.id) leave('minimize', app.id);
              else open(app.id);
            }}
          >
            <Icon name={app.id} />
            <span>{app.label}</span>
          </Link>
        ))}
      </nav>

      {palette && (
        <Palette commands={commands} onClose={() => setPalette(false)} />
      )}
    </div>
  );
}
