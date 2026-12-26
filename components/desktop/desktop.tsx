'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Suspense,
  useEffect,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore
} from 'react';
import { type AppId, appPath, apps, navApps, parseRoute } from '@/lib/apps';
import { person } from '@/lib/content';
import { hasPlaceholders, largest, srcSet, wallpapers } from '@/lib/media';
import { AboutApp } from '../apps/about';
import { FilmsApp } from '../apps/films';
import { PhotosApp } from '../apps/photos';
import { ProjectsApp } from '../apps/projects';
import { ResumeApp } from '../apps/resume';
import { Home } from '../home/home';
import { Icon } from '../icons';
import type { Zone } from './geometry';
import { Search } from './search';
import { AppWindow } from './window';
import { focusedApp, initialState, reduce } from './window-state';

const wideQuery = '(min-width: 768px)';
const isNarrow = () => !window.matchMedia(wideQuery).matches;
function watchWidth(onChange: () => void) {
  const query = window.matchMedia(wideQuery);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

/** The film and second named by a link such as /films/<id>/?t=12. */
function readCue(href: string) {
  const url = new URL(href, 'http://site');
  const film = parseRoute(url.pathname);
  const t = url.searchParams.get('t');
  const time = Number(t);
  return film?.app === 'films' && film.item && t !== null && time >= 0
    ? { film: film.item, time }
    : undefined;
}

/**
 * Reports the moment the address names, including after Back and Forward, which
 * can change the query alone. Needs a Suspense boundary in a static export.
 */
function AddressCue({
  onCue
}: {
  onCue: (cue: ReturnType<typeof readCue>) => void;
}) {
  const pathname = usePathname();
  const query = useSearchParams().toString();
  useEffect(() => {
    onCue(readCue(`${pathname}?${query}`));
  }, [pathname, query, onCue]);
  return null;
}

export function Desktop({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const route = parseRoute(pathname);
  const [state, dispatch] = useReducer(reduce, route, initialState);
  const [seenPath, setSeenPath] = useState(pathname);
  const [backdrop, setBackdrop] = useState(0);
  const [palette, setPalette] = useState(false);
  // A moment in a film, named by the address or by a search result.
  const [cue, setCue] = useState<ReturnType<typeof readCue>>();
  const [scrolled, setScrolled] = useState(false);
  // Where the window being dragged would land.
  const [preview, setPreview] = useState<Zone | null>(null);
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

  // An address under an item's former name moves to the current one.
  const movedTo = route?.moved ? appPath(route.app, route.item) : undefined;
  useEffect(() => {
    if (movedTo) router.replace(movedTo, { scroll: false });
  }, [movedTo, router]);

  /** Opens a search result and moves focus into its window. */
  const select = (url: string) => {
    const target = parseRoute(new URL(url, window.location.origin).pathname);
    if (!target) return;
    moveFocusTo.current = target.app;
    // Set here too: choosing the current address again must seek again.
    setCue(readCue(url));
    go(url);
    if (!window.matchMedia(wideQuery).matches) window.scrollTo(0, 0);
  };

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
    if (app === route?.app) {
      // Revealing Projects keeps the project it was showing.
      const item = next === 'projects' ? state.project : undefined;
      go(next ? appPath(next, item) : '/');
    }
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
    // A phone keeps the window hidden until the address has changed.
    if (!app || route?.app !== app) return;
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
      } else if (event.key === 'Escape' && focused) {
        // One step back: out of maximized first, then out of a snapped half.
        if (state.maximized.includes(focused)) {
          dispatch({ type: 'maximize', app: focused, value: false });
        } else if (state.snapped[focused]) {
          dispatch({ type: 'float', app: focused });
        }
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
        return (
          <FilmsApp
            selected={item ?? state.film}
            active={filmsShown}
            cue={cue}
          />
        );
      case 'projects':
        return (
          <ProjectsApp selected={route?.app === app ? item : state.project} />
        );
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
      <Suspense>
        <AddressCue onCue={setCue} />
      </Suspense>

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
        {home && visible.length === 0 && <Home />}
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
              snapped={state.snapped[app.id]}
              offset={state.offsets[app.id]}
              frame={state.frames[app.id]}
              // A project page brings its own page heading.
              heading={
                route?.app !== app.id
                  ? 'h2'
                  : app.id === 'projects' && route.item
                    ? 'p'
                    : 'h1'
              }
              onFocus={() => {
                dispatch({ type: 'open', app: app.id });
                const item = app.id === 'projects' ? state.project : undefined;
                router.replace(appPath(app.id, item), { scroll: false });
              }}
              onPlace={(x, y) => dispatch({ type: 'place', app: app.id, x, y })}
              onResize={(frame) =>
                dispatch({ type: 'resize', app: app.id, frame })
              }
              onFloat={() => dispatch({ type: 'float', app: app.id })}
              onSnap={(zone, frame) =>
                dispatch({ type: 'snap', app: app.id, zone, frame })
              }
              onPreview={setPreview}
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
        {preview && (
          <div
            className="snap-preview"
            data-zone={preview}
            aria-hidden="true"
            // Over every other window, under the one being dragged.
            style={{ zIndex: 99 + state.order.length * 2 - 2 }}
          />
        )}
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
        <Search
          commands={commands}
          onSelect={select}
          onClose={() => setPalette(false)}
        />
      )}
    </div>
  );
}
