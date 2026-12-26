'use client';

import { useRef } from 'react';
import type { AppId } from '@/lib/apps';
import { Icon } from '../icons';

export function AppWindow({
  id,
  label,
  layer,
  focused,
  hidden,
  maximized,
  offset,
  heading: Heading,
  onFocus,
  onMove,
  onMinimize,
  onMaximize,
  onClose,
  children
}: {
  id: AppId;
  label: string;
  layer: number;
  focused: boolean;
  hidden: boolean;
  maximized: boolean;
  offset?: { x: number; y: number };
  heading: 'h1' | 'h2';
  onFocus: () => void;
  onMove: (x: number, y: number) => void;
  onMinimize: () => void;
  onMaximize: () => void;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const section = useRef<HTMLElement>(null);
  const drag = useRef<{
    x: number;
    y: number;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  } | null>(null);

  const startDrag = (event: React.PointerEvent) => {
    const target = event.target as HTMLElement;
    if (maximized || event.button !== 0 || target.closest('button')) return;
    const box = section.current!.getBoundingClientRect();
    const x = offset?.x ?? 0;
    const y = offset?.y ?? 0;
    // Keep part of the title bar reachable.
    drag.current = {
      x: event.clientX - x,
      y: event.clientY - y,
      minX: x - box.right + 160,
      maxX: x + window.innerWidth - box.left - 160,
      minY: y - box.top + 8,
      maxY: y + window.innerHeight - box.top - 120
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveDrag = (event: React.PointerEvent) => {
    const start = drag.current;
    if (!start) return;
    const clamp = (value: number, min: number, max: number) =>
      Math.min(max, Math.max(min, value));
    onMove(
      clamp(event.clientX - start.x, start.minX, start.maxX),
      clamp(event.clientY - start.y, start.minY, start.maxY)
    );
  };

  return (
    <section
      ref={section}
      id={`window-${id}`}
      className="window"
      data-app={id}
      data-focused={focused || undefined}
      data-maximized={maximized || undefined}
      aria-labelledby={`title-${id}`}
      hidden={hidden}
      tabIndex={-1}
      style={
        {
          zIndex: (maximized ? 600 : 100) + layer,
          '--dx': `${offset?.x ?? 0}px`,
          '--dy': `${offset?.y ?? 0}px`
        } as React.CSSProperties
      }
      onPointerDown={(event) => {
        if (focused) return;
        const target = event.target as HTMLElement;
        // Internal links raise the window by navigating. Close and minimize
        // act on a background window without bringing it forward.
        if (target.closest('a[href^="/"], [data-leave]')) return;
        onFocus();
      }}
    >
      <header
        className="titlebar"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onDoubleClick={onMaximize}
      >
        <Heading id={`title-${id}`} className="window-title">
          {label}
        </Heading>
        <div className="window-controls">
          <button
            type="button"
            aria-label={`Minimize ${label}`}
            data-leave
            onClick={onMinimize}
          >
            <Icon name="min" size={13} />
          </button>
          <button
            type="button"
            aria-label={`${maximized ? 'Restore' : 'Maximize'} ${label}`}
            onClick={onMaximize}
          >
            <Icon name="max" size={13} />
          </button>
          <button
            type="button"
            aria-label={`Close ${label}`}
            data-leave
            onClick={onClose}
          >
            <Icon name="close" size={13} />
          </button>
        </div>
      </header>
      <div className="window-body">{children}</div>
    </section>
  );
}
