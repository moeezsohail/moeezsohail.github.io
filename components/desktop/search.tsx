'use client';

import { useEffect, useRef, useState } from 'react';
import { normalize, search, type SearchEntry } from '@/lib/search/match';

export type Command = { label: string; run: () => void };

// Fetched when search is first opened, then kept for the visit.
let cache: Promise<SearchEntry[]> | undefined;
function loadIndex() {
  cache ??= fetch('/search-index.json').then((response) => {
    if (!response.ok) throw new Error(`Search index: ${response.status}`);
    return response.json();
  });
  // A failure is not kept, so the next attempt asks again.
  cache.catch(() => (cache = undefined));
  return cache;
}

export function Search({
  commands,
  onSelect,
  onClose
}: {
  commands: Command[];
  /** Opens a result's page. */
  onSelect: (url: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [entries, setEntries] = useState<SearchEntry[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement as HTMLElement | null;
    element?.showModal();
    return () => {
      element?.close();
      // Opened by shortcut from the bare page: fall back to the trigger.
      if (opener && opener !== document.body) opener.focus();
      else document.getElementById('search-button')?.focus();
    };
  }, []);

  useEffect(() => {
    loadIndex().then(setEntries, () => setFailed(true));
  }, [attempt]);

  const typed = normalize(query);
  const results = entries ? search(entries, query) : [];
  const matching = commands.filter((command) =>
    normalize(command.label).includes(typed)
  );
  const count = results.length + matching.length;
  const selected = Math.min(active, count - 1);

  useEffect(() => {
    document
      .getElementById(`search-option-${selected}`)
      ?.scrollIntoView({ block: 'nearest' });
  }, [selected, typed]);

  const type = (value: string) => {
    setQuery(value);
    setActive(0);
  };

  const choose = (index: number) =>
    document.getElementById(`search-option-${index}`)?.click();

  const option = (index: number) => ({
    id: `search-option-${index}`,
    role: 'option',
    'aria-selected': index === selected,
    tabIndex: -1,
    onPointerMove: () => setActive(index)
  });

  return (
    <dialog
      ref={dialog}
      className="palette"
      aria-label="Search"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        className="search-bar"
        onSubmit={(event) => {
          event.preventDefault();
          if (count) choose(selected);
        }}
      >
        <input
          ref={input}
          autoFocus
          type="text"
          inputMode="search"
          enterKeyHint="go"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(event) => type(event.target.value)}
          onKeyDown={(event) => {
            const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
            if (!step || !count) return;
            event.preventDefault();
            setActive((selected + step + count) % count);
          }}
          placeholder="Search projects, films, photos..."
          role="combobox"
          aria-label="Search"
          aria-expanded={count > 0}
          aria-controls="search-results"
          aria-activedescendant={
            count ? `search-option-${selected}` : undefined
          }
        />
        {query && (
          <button
            type="button"
            className="search-action"
            aria-label="Clear search"
            onClick={() => {
              type('');
              input.current?.focus();
            }}
          >
            Clear
          </button>
        )}
        <button type="button" className="search-action" onClick={onClose}>
          Close
        </button>
      </form>
      <p className="visually-hidden" role="status">
        {typed && entries
          ? `${results.length} ${results.length === 1 ? 'result' : 'results'}`
          : ''}
      </p>
      {typed && failed && (
        <div className="pad row">
          <p className="muted">Search couldn’t load.</p>
          <button
            type="button"
            className="button"
            onClick={() => {
              setFailed(false);
              setAttempt((value) => value + 1);
            }}
          >
            Try again
          </button>
        </div>
      )}
      {typed && !entries && !failed && <p className="pad muted">Searching…</p>}
      {typed && entries && !count && (
        <p className="pad muted">
          Nothing matches “{query.trim()}”. Try a project, a place or a
          technology.
        </p>
      )}
      <div id="search-results" role="listbox" aria-label="Results">
        {results.map((result, index) => (
          <a
            key={result.url}
            {...option(index)}
            className="search-result"
            href={result.url}
            download={result.download || undefined}
            onClick={(event) => {
              // A modified click keeps the browser's own behaviour.
              if (event.metaKey || event.ctrlKey || event.shiftKey) return;
              if (!result.download) {
                event.preventDefault();
                onSelect(result.url);
              }
              onClose();
            }}
          >
            <span className="search-head">
              <span className="search-title">{result.title}</span>
              <span className="search-type">{result.type}</span>
            </span>
            <span className="search-context">{result.context}</span>
            {result.snippet && (
              <span className="search-snippet">{result.snippet}</span>
            )}
          </a>
        ))}
        {matching.map((command, index) => (
          <button
            key={command.label}
            type="button"
            {...option(results.length + index)}
            className="search-command"
            onClick={() => {
              onClose();
              command.run();
            }}
          >
            {command.label}
          </button>
        ))}
      </div>
    </dialog>
  );
}
