import type { AppId, Route } from '@/lib/apps';
import type { Rect, Zone } from './geometry';

/** Where a floating window was put. No size means the app's own. */
export type Frame = { x: number; y: number; width?: number; height?: number };

export type WindowState = {
  /** Open windows, back to front. */
  order: AppId[];
  minimized: AppId[];
  maximized: AppId[];
  /** The cascade a window opened with. */
  offsets: Partial<Record<AppId, { x: number; y: number }>>;
  /**
   * Floating geometry, once dragged or resized. Snapping and maximizing lay
   * over it, so restoring brings it back.
   */
  frames: Partial<Record<AppId, Frame>>;
  snapped: Partial<Record<AppId, 'left' | 'right'>>;
  /** Last film chosen, kept while the URL points elsewhere. */
  film?: string;
  /** Open project, kept while another window is in front. */
  project?: string;
};

export type Action =
  | { type: 'route'; route: Route | null }
  | { type: 'open'; app: AppId }
  | { type: 'close'; app: AppId }
  | { type: 'closeAll' }
  | { type: 'minimize'; app: AppId }
  | { type: 'maximize'; app: AppId; value: boolean }
  | { type: 'place'; app: AppId; x: number; y: number }
  | { type: 'resize'; app: AppId; frame: Rect }
  /** Lets go of a snapped or maximized window. */
  | { type: 'float'; app: AppId }
  /** A drop on an edge. `frame` is where the window was before the drag. */
  | { type: 'snap'; app: AppId; zone: Zone; frame: Frame | undefined };

const without = (list: AppId[], app: AppId) => list.filter((id) => id !== app);

export const focusedApp = (state: WindowState): AppId | undefined =>
  state.order.findLast((id) => !state.minimized.includes(id));

export function initialState(route: Route | null): WindowState {
  return reduce(
    {
      order: [],
      minimized: [],
      maximized: [],
      offsets: {},
      frames: {},
      snapped: {}
    },
    { type: 'route', route }
  );
}

export function reduce(state: WindowState, action: Action): WindowState {
  switch (action.type) {
    case 'route': {
      // The bare desktop URL tucks windows away without losing them.
      if (!action.route) return { ...state, minimized: [...state.order] };
      const { app, item } = action.route;
      const next = reduce(state, { type: 'open', app });
      if (app === 'projects') return { ...next, project: item };
      return app === 'films' && item ? { ...next, film: item } : next;
    }
    case 'open': {
      // A newly opened window cascades once. Raising it later never moves it,
      // so a click on a background window lands where it was aimed.
      const step = state.order.length;
      const offsets = state.order.includes(action.app)
        ? state.offsets
        : { ...state.offsets, [action.app]: { x: step * 20, y: step * 10 } };
      return {
        ...state,
        offsets,
        order: [...without(state.order, action.app), action.app],
        minimized: without(state.minimized, action.app)
      };
    }
    case 'close':
      return {
        ...state,
        order: without(state.order, action.app),
        minimized: without(state.minimized, action.app),
        maximized: without(state.maximized, action.app),
        offsets: { ...state.offsets, [action.app]: undefined },
        frames: { ...state.frames, [action.app]: undefined },
        snapped: { ...state.snapped, [action.app]: undefined }
      };
    case 'closeAll':
      return {
        ...state,
        order: [],
        minimized: [],
        maximized: [],
        offsets: {},
        frames: {},
        snapped: {}
      };
    case 'minimize':
      return {
        ...state,
        minimized: [...without(state.minimized, action.app), action.app]
      };
    case 'maximize':
      return {
        ...state,
        maximized: action.value
          ? [...without(state.maximized, action.app), action.app]
          : without(state.maximized, action.app)
      };
    case 'place':
      return {
        ...state,
        frames: {
          ...state.frames,
          [action.app]: {
            ...state.frames[action.app],
            x: action.x,
            y: action.y
          }
        }
      };
    case 'resize':
      // Resizing a snapped window makes its new shape the floating one.
      return {
        ...state,
        frames: { ...state.frames, [action.app]: action.frame },
        maximized: without(state.maximized, action.app),
        snapped: { ...state.snapped, [action.app]: undefined }
      };
    case 'float':
      return {
        ...state,
        maximized: without(state.maximized, action.app),
        snapped: { ...state.snapped, [action.app]: undefined }
      };
    case 'snap': {
      const { app, zone, frame } = action;
      return {
        ...state,
        frames: { ...state.frames, [app]: frame },
        maximized:
          zone === 'max'
            ? [...without(state.maximized, app), app]
            : without(state.maximized, app),
        snapped: {
          ...state.snapped,
          [app]: zone === 'max' ? undefined : zone
        }
      };
    }
  }
}
