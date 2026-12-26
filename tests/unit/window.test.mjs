import assert from 'node:assert/strict';
import test from 'node:test';
import {
  edges,
  minSizes,
  resizeRect,
  snapZone
} from '../../components/desktop/geometry.ts';
import {
  focusedApp,
  initialState,
  reduce
} from '../../components/desktop/window-state.ts';

const run = (state, ...actions) => actions.reduce(reduce, state);
const two = () =>
  run(
    initialState(null),
    { type: 'open', app: 'about' },
    { type: 'open', app: 'projects' }
  );
const floating = { x: 100, y: 90 };

test('only a pointer at a screen edge snaps', () => {
  assert.equal(snapZone(0, 400, 1440), 'left');
  assert.equal(snapZone(1439, 400, 1440), 'right');
  assert.equal(snapZone(700, 2, 1440), 'max');
  assert.equal(snapZone(-40, 400, 1440), 'left');
  assert.equal(snapZone(40, 400, 1440), null);
  assert.equal(snapZone(1400, 40, 1440), null);
});

const start = { x: 200, y: 100, width: 600, height: 400 };
const min = { width: 360, height: 280 };
const bounds = { left: 8, top: 8, right: 1432, bottom: 804 };
const resize = (edge, dx, dy) => resizeRect(start, edge, dx, dy, min, bounds);

test('each edge and corner moves only its own sides', () => {
  const sides = (rect) => ({
    w: rect.x,
    n: rect.y,
    e: rect.x + rect.width,
    s: rect.y + rect.height
  });
  const before = sides(start);
  for (const edge of edges) {
    const after = sides(resize(edge, 30, 20));
    for (const side of ['n', 's', 'e', 'w']) {
      const travel = side === 'e' || side === 'w' ? 30 : 20;
      assert.equal(
        after[side],
        before[side] + (edge.includes(side) ? travel : 0),
        `${edge} drag, ${side} side`
      );
    }
  }
});

test('a window stops at its minimum with the far side held', () => {
  assert.deepEqual(resize('se', -900, -900), { ...start, ...min });
  assert.deepEqual(resize('nw', 900, 900), { x: 440, y: 220, ...min });
});

test('edges stay inside the bounds', () => {
  assert.deepEqual(resize('nw', -900, -900), {
    x: 8,
    y: 8,
    width: 792,
    height: 492
  });
  assert.deepEqual(resize('se', 9000, 9000), {
    x: 200,
    y: 100,
    width: 1232,
    height: 704
  });
});

test('an edge already out of bounds does not jump back', () => {
  const low = { x: 200, y: 600, width: 600, height: 400 };
  assert.deepEqual(resizeRect(low, 's', 0, 50, min, bounds), low);
  assert.equal(resizeRect(low, 's', 0, -50, min, bounds).height, 350);
});

test('every app has a minimum size', () => {
  for (const app of ['projects', 'about', 'resume', 'photos', 'films']) {
    assert.ok(minSizes[app].width >= 360 && minSizes[app].height >= 280, app);
  }
});

test('snapping and maximizing keep the floating frame underneath', () => {
  const left = run(two(), {
    type: 'snap',
    app: 'projects',
    zone: 'left',
    frame: floating
  });
  assert.equal(left.snapped.projects, 'left');
  assert.deepEqual(left.frames.projects, floating);

  const maxed = run(left, { type: 'maximize', app: 'projects', value: true });
  const back = run(maxed, { type: 'maximize', app: 'projects', value: false });
  assert.equal(back.snapped.projects, 'left');

  const free = run(back, { type: 'float', app: 'projects' });
  assert.equal(free.snapped.projects, undefined);
  assert.deepEqual(free.frames.projects, floating);
});

test('two windows snap independently and focus follows the last raised', () => {
  let state = run(
    two(),
    { type: 'snap', app: 'projects', zone: 'left', frame: undefined },
    { type: 'snap', app: 'about', zone: 'right', frame: undefined }
  );
  assert.deepEqual(state.snapped, { projects: 'left', about: 'right' });
  // Snapping alone never reorders windows.
  assert.equal(focusedApp(state), 'projects');
  state = run(state, { type: 'open', app: 'about' });
  assert.equal(focusedApp(state), 'about');
  assert.deepEqual(state.snapped, { projects: 'left', about: 'right' });
});

test('minimizing keeps geometry and closing forgets it', () => {
  const state = run(two(), {
    type: 'resize',
    app: 'about',
    frame: start
  });
  const hidden = run(state, { type: 'minimize', app: 'about' });
  assert.deepEqual(hidden.frames.about, start);
  const closed = run(state, { type: 'close', app: 'about' });
  assert.equal(closed.frames.about, undefined);
  assert.deepEqual(run(state, { type: 'closeAll' }).frames, {});
});

test('resizing a snapped window sets it floating; moving keeps its size', () => {
  const state = run(
    two(),
    { type: 'snap', app: 'about', zone: 'right', frame: floating },
    { type: 'resize', app: 'about', frame: start },
    { type: 'place', app: 'about', x: 5, y: 9 }
  );
  assert.equal(state.snapped.about, undefined);
  assert.deepEqual(state.frames.about, { ...start, x: 5, y: 9 });
});
