import type { AppId, Route } from '@/lib/apps';

export type WindowState = {
  /** Open windows, back to front. */
  order: AppId[];
  minimized: AppId[];
  maximized: AppId[];
  offsets: Partial<Record<AppId, { x: number; y: number }>>;
  /** Last film chosen, kept while the URL points elsewhere. */
  film?: string;
  /** Open case study, kept while another window is in front. */
  project?: string;
};

export type Action =
  | { type: 'route'; route: Route | null }
  | { type: 'open'; app: AppId }
  | { type: 'close'; app: AppId }
  | { type: 'closeAll' }
  | { type: 'minimize'; app: AppId }
  | { type: 'maximize'; app: AppId; value: boolean }
  | { type: 'move'; app: AppId; x: number; y: number };

const without = (list: AppId[], app: AppId) => list.filter((id) => id !== app);

export const focusedApp = (state: WindowState): AppId | undefined =>
  state.order.findLast((id) => !state.minimized.includes(id));

export function initialState(route: Route | null): WindowState {
  return reduce(
    { order: [], minimized: [], maximized: [], offsets: {} },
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
        offsets: { ...state.offsets, [action.app]: undefined }
      };
    case 'closeAll':
      return { ...state, order: [], minimized: [], maximized: [], offsets: {} };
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
    case 'move':
      return {
        ...state,
        offsets: {
          ...state.offsets,
          [action.app]: { x: action.x, y: action.y }
        }
      };
  }
}
