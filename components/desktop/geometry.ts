/* Pure window maths: where a drag snaps and how an edge resizes. */
import type { AppId } from '@/lib/apps';

export type Rect = { x: number; y: number; width: number; height: number };
export type Zone = 'left' | 'right' | 'max';
export type Edge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export const edges: Edge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

/** Below these, an app's own controls start to collide. */
export const minSizes: Record<AppId, { width: number; height: number }> = {
  projects: { width: 420, height: 320 },
  about: { width: 360, height: 280 },
  resume: { width: 400, height: 320 },
  photos: { width: 400, height: 320 },
  films: { width: 440, height: 360 }
};

/** How close to a screen edge the pointer must come before a drag snaps. */
export const snapMargin = 12;

/**
 * Judged by the pointer, not the window, so a window can sit against an edge
 * or hang past it without snapping.
 */
export function snapZone(x: number, y: number, width: number): Zone | null {
  if (y <= snapMargin) return 'max';
  if (x <= snapMargin) return 'left';
  if (x >= width - snapMargin) return 'right';
  return null;
}

/**
 * Moves the named edges by the pointer's travel. The opposite edges stay put,
 * the window never shrinks below its minimum, and an edge never leaves the
 * bounds. An edge already outside them can stay there, but goes no further.
 */
export function resizeRect(
  start: Rect,
  edge: Edge,
  dx: number,
  dy: number,
  min: { width: number; height: number },
  bounds: { left: number; top: number; right: number; bottom: number }
): Rect {
  let left = start.x;
  let top = start.y;
  let right = start.x + start.width;
  let bottom = start.y + start.height;

  // The minimum is applied last, so it wins when the two disagree.
  if (edge.includes('e')) {
    const limit = Math.max(right, bounds.right);
    right = Math.max(left + min.width, Math.min(limit, right + dx));
  }
  if (edge.includes('w')) {
    const limit = Math.min(left, bounds.left);
    left = Math.min(right - min.width, Math.max(limit, left + dx));
  }
  if (edge.includes('s')) {
    const limit = Math.max(bottom, bounds.bottom);
    bottom = Math.max(top + min.height, Math.min(limit, bottom + dy));
  }
  if (edge.includes('n')) {
    const limit = Math.min(top, bounds.top);
    top = Math.min(bottom - min.height, Math.max(limit, top + dy));
  }

  return { x: left, y: top, width: right - left, height: bottom - top };
}
