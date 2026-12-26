'use client';

import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { AppId } from '@/lib/apps';
import { Icon } from '../icons';
import {
  type Edge,
  edges,
  minSizes,
  type Rect,
  resizeRect,
  snapZone,
  type Zone
} from './geometry';
import type { Frame } from './window-state';

/** Pointer travel that turns a press into a drag, so clicks move nothing. */
const slop = 4;
const isDesktop = () => window.matchMedia('(min-width: 768px)').matches;
const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

type Drag = {
  /** Where the press landed. */
  x: number;
  y: number;
  /** The pointer's position within the window. */
  grabX: number;
  grabY: number;
  /** The floating frame to go back to if this drag ends in a snap. */
  before: Frame | undefined;
  moved: boolean;
  zone: Zone | null;
};

export function AppWindow({
  id,
  label,
  layer,
  focused,
  hidden,
  maximized,
  snapped,
  offset,
  frame,
  heading: Heading,
  onFocus,
  onPlace,
  onResize,
  onFloat,
  onSnap,
  onPreview,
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
  snapped?: 'left' | 'right';
  offset?: { x: number; y: number };
  frame?: Frame;
  heading: 'h1' | 'h2' | 'p';
  onFocus: () => void;
  onPlace: (x: number, y: number) => void;
  onResize: (frame: Rect) => void;
  onFloat: () => void;
  onSnap: (zone: Zone, frame: Frame | undefined) => void;
  onPreview: (zone: Zone | null) => void;
  onMinimize: () => void;
  onMaximize: () => void;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const section = useRef<HTMLElement>(null);
  const drag = useRef<Drag | null>(null);
  const sizing = useRef<{
    edge: Edge;
    x: number;
    y: number;
    rect: Rect;
    moved: boolean;
  } | null>(null);
  // Geometry follows the pointer directly; transitions are for jumps.
  const [moving, setMoving] = useState(false);

  const startDrag = (event: React.PointerEvent) => {
    const target = event.target as HTMLElement;
    if (event.button !== 0 || target.closest('button') || !isDesktop()) return;
    const box = section.current!.getBoundingClientRect();
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      grabX: event.clientX - box.left,
      grabY: event.clientY - box.top,
      before: frame,
      moved: false,
      zone: null
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveDrag = (event: React.PointerEvent) => {
    const start = drag.current;
    if (!start) return;
    const { clientX: x, clientY: y } = event;
    if (!start.moved) {
      if (Math.hypot(x - start.x, y - start.y) < slop) return;
      start.moved = true;
      const element = section.current!;
      const wide = element.offsetWidth;
      flushSync(() => {
        setMoving(true);
        if (maximized || snapped) onFloat();
      });
      // Pulled off an edge, the window regains its floating size and stays
      // under the pointer at the same point along its title bar.
      if (maximized || snapped) {
        const width = element.offsetWidth;
        start.grabX = clamp((start.grabX / wide) * width, 24, width - 120);
      }
    }
    const width = section.current!.offsetWidth;
    // Keep part of the title bar reachable.
    onPlace(
      clamp(x - start.grabX, 160 - width, window.innerWidth - 160),
      clamp(y - start.grabY, 8, window.innerHeight - 120)
    );
    start.zone = snapZone(x, y, window.innerWidth);
    onPreview(start.zone);
  };

  const endDrag = (apply: boolean) => {
    const start = drag.current;
    if (!start) return;
    drag.current = null;
    setMoving(false);
    onPreview(null);
    if (apply && start.zone) onSnap(start.zone, start.before);
  };

  const startResize = (edge: Edge, event: React.PointerEvent) => {
    if (event.button !== 0 || !isDesktop()) return;
    // No text selection while the pointer travels.
    event.preventDefault();
    const box = section.current!.getBoundingClientRect();
    sizing.current = {
      edge,
      x: event.clientX,
      y: event.clientY,
      rect: { x: box.x, y: box.y, width: box.width, height: box.height },
      moved: false
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveResize = (event: React.PointerEvent) => {
    const start = sizing.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.moved) {
      if (dx === 0 && dy === 0) return;
      start.moved = true;
      setMoving(true);
    }
    onResize(
      resizeRect(start.rect, start.edge, dx, dy, minSizes[id], {
        left: 8,
        top: 8,
        right: window.innerWidth - 8,
        // Above the dock, which would otherwise cover the lower handles.
        bottom: window.innerHeight - 96
      })
    );
  };

  const endResize = () => {
    sizing.current = null;
    setMoving(false);
  };

  const sized = frame?.width !== undefined;

  return (
    <section
      ref={section}
      id={`window-${id}`}
      className="window"
      data-app={id}
      data-focused={focused || undefined}
      data-maximized={maximized || undefined}
      data-snap={maximized ? undefined : snapped}
      data-placed={frame ? true : undefined}
      data-sized={sized || undefined}
      data-moving={moving || undefined}
      aria-labelledby={`title-${id}`}
      hidden={hidden}
      tabIndex={-1}
      style={
        {
          zIndex: 100 + layer * 2,
          '--dx': `${offset?.x ?? 0}px`,
          '--dy': `${offset?.y ?? 0}px`,
          ...(frame && { '--x': `${frame.x}px`, '--y': `${frame.y}px` }),
          ...(sized && {
            '--w': `${frame.width}px`,
            '--h': `${frame.height}px`
          })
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
        onPointerUp={() => endDrag(true)}
        onPointerCancel={() => endDrag(false)}
        onLostPointerCapture={() => endDrag(false)}
        onDoubleClick={(event) => {
          const target = event.target as HTMLElement;
          if (!target.closest('button') && isDesktop()) onMaximize();
        }}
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
      {!maximized &&
        edges.map((edge) => (
          <div
            key={edge}
            className="resize"
            data-edge={edge}
            aria-hidden="true"
            onPointerDown={(event) => startResize(edge, event)}
            onPointerMove={moveResize}
            onPointerUp={endResize}
            onPointerCancel={endResize}
            onLostPointerCapture={endResize}
          />
        ))}
    </section>
  );
}
