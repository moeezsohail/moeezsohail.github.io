'use client';

import { useEffect, useRef, useState } from 'react';

export type Command = { label: string; run: () => void };

export function Palette({
  commands,
  onClose
}: {
  commands: Command[];
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const matches = commands.filter((command) =>
    command.label.toLowerCase().includes(query.trim().toLowerCase())
  );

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

  const run = (command: Command) => {
    onClose();
    command.run();
  };

  return (
    <dialog
      ref={dialog}
      className="palette"
      aria-label="Search and commands"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (matches[0]) run(matches[0]);
        }}
      >
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Open an app or run a command"
          aria-label="Search commands"
        />
      </form>
      <ul>
        {matches.map((command) => (
          <li key={command.label}>
            <button type="button" onClick={() => run(command)}>
              {command.label}
            </button>
          </li>
        ))}
      </ul>
      {!matches.length && <p className="pad muted">No matching command.</p>}
    </dialog>
  );
}
