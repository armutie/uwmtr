import { Vector3 } from 'three';
import { BASE, Stage, type View } from './stage';

// Views for the two project pages. Each label moves the camera and opens the model up as needed.
const VOID = { lake: 0, wave: 0, dots: 0.8, wake: 0.25, lift: 0.62, day: 0.6 };
const BOAT: Record<string, Partial<View>> = {
  whole: { az: 38, el: 11, r: 2.9 },
  hulls: { ...VOID, az: 58, el: 14, r: 3.0, explode: 0.75, ty: 0.02 },
  thrusters: { ...VOID, az: 142, el: 5, r: 1.7, tx: -0.44, ty: -0.05, tz: 0.12, explode: 0.2, wake: 0.9 },
  electronics: { ...VOID, az: 160, el: 50, r: 1.75, tx: -0.05, ty: 0.22, lid: 1, boards: 1 },
  board: { ...VOID, az: 76, el: 50, r: 0.95, tx: -0.07, ty: 0.69, tz: 0.14, lid: 1, boards: 0.6, focus: 1 },
  camera: { ...VOID, az: 26, el: 13, r: 1.7, tx: 0.3, ty: 0.11 },
  float: { lake: 0, wave: 0.6, wake: 0.1, sea: 1, day: 0.8, az: 128, el: 13, r: 5.6, tx: 0.85, ty: -0.12, rescue: 1 },
};
const FLOOR = { lake: 0, wave: 0, sea: 1, day: 0.6, dots: 0.7, wake: 0, glow: 0, ty: 0.24 };
const TRUCK: Record<string, Partial<View>> = {
  whole: { ...FLOOR, az: 36, el: 15, r: 2.35, wake: 1 },
  mount: { ...FLOOR, az: 26, el: 14, r: 1.65, tx: 0.16, ty: 0.38 },
  remote: { ...FLOOR, az: 146, el: 46, r: 1.6, tx: -0.10, ty: 0.22 },
  computer: { ...FLOOR, az: 198, el: 44, r: 1.5, tx: -0.20, ty: 0.20 },
  apart: { ...FLOOR, az: 48, el: 20, r: 3.0, ty: 0.36, explode: 1 },
};
const KEYS = Object.keys(BASE) as (keyof View)[];

/** Resolves to a function that moves the camera to a view. */
export function start(root: HTMLElement, calls: HTMLButtonElement[], pick: (id: string) => void) {
  const model = root.dataset.model as 'boat' | 'truck', canvas = root.querySelector('canvas')!, svg = root.querySelector<SVGSVGElement>('.leads')!;
  const stage = new Stage(canvas, model), VIEWS = model === 'boat' ? BOAT : TRUCK, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let goal = { ...BASE, ...VIEWS.whole } as View, last = 0, seen = true, dragX = 0, dragY = 0, grab: [number, number] | null = null;
  Object.assign(stage.view, goal);
  const live = { ...goal };
  stage.still = reduced;

  // Each label's underline carries on as a line to its part.
  let view = 'whole', width = 0, height = 0;
  const at = new Vector3(), make = (tag: string) => svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', tag));
  const leads = calls.map((b) => {
    const [part, x, y, z] = b.dataset.at!.split(',');
    return { b, part, off: [+x, +y, +z] as [number, number, number], line: make('polyline'), dot: make('circle'), x0: 0, x1: 0, y: 0, px: 0, py: 0 };
  });
  const measure = () => {
    width = root.clientWidth; height = root.clientHeight;
    const o = root.getBoundingClientRect();
    for (const l of leads) {
      const r = l.b.getBoundingClientRect(), left = l.b.classList.contains('left');
      l.x0 = (left ? r.left : r.right) - o.left; l.x1 = (left ? r.right : r.left) - o.left; l.y = r.bottom - o.top;
    }
  };
  const tall = () => innerWidth / innerHeight < 0.85;                             // phones show only the chosen part's label up close
  const link = () => {
    if (width !== root.clientWidth || height !== root.clientHeight) measure();
    for (const l of leads) {
      const id = l.b.dataset.view, on = id === view, reach = !l.b.hidden && (view === 'whole' || on || !!l.b.dataset.within);
      stage.project(l.part, l.off, at); l.px = at.x; l.py = at.y;
      l.line.setAttribute('points', `${l.x0},${l.y} ${l.x1},${l.y}` + (reach ? ` ${at.x.toFixed(1)},${at.y.toFixed(1)}` : ''));
      l.dot.setAttribute('cx', at.x.toFixed(1)); l.dot.setAttribute('cy', at.y.toFixed(1)); l.dot.setAttribute('r', '4.5');
      l.line.setAttribute('class', l.b.hidden || (!reach && tall()) ? 'off' : on ? 'on' : ''); l.dot.setAttribute('class', !reach ? 'off' : on ? 'on' : '');
    }
  };
  const go = (id: string) => { view = id; goal = { ...BASE, ...VIEWS[id] } as View; dragX = 0; dragY = 0; width = 0; };
  let press: [number, number] = [0, 0];
  canvas.addEventListener('pointerdown', (e) => (press = [e.offsetX, e.offsetY]));
  canvas.addEventListener('click', (e) => {                                      // the points work as buttons too
    if (Math.hypot(e.offsetX - press[0], e.offsetY - press[1]) > 5) return;
    const near = leads.filter((l) => !l.dot.classList.contains('off') && Math.hypot(l.px - e.offsetX, l.py - e.offsetY) < 24)
      .sort((a, b) => Math.hypot(a.px - e.offsetX, a.py - e.offsetY) - Math.hypot(b.px - e.offsetX, b.py - e.offsetY))[0];
    if (near && near.b.dataset.view !== view) pick(near.b.dataset.view!);
  });
  canvas.addEventListener('pointerdown', (e) => { grab = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!grab) return;
    dragX += (e.clientX - grab[0]) * 0.32; dragY = Math.max(-40, Math.min(60, dragY + (e.clientY - grab[1]) * 0.22));
    grab = [e.clientX, e.clientY];
  });
  for (const t of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(t, () => (grab = null));
  canvas.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key];
    if (step) { e.preventDefault(); dragX += step[0]; dragY = Math.max(-40, Math.min(60, dragY + step[1])); }
  });
  new IntersectionObserver(([e]) => (seen = e.isIntersecting)).observe(canvas);

  const frame = (now: number) => {
    requestAnimationFrame(frame);
    if (!seen || document.hidden) { last = now; return; }
    const dt = Math.min((now - last) / 1000, 0.25), k = reduced ? 1 : 1 - Math.exp(-dt * 3.2); last = now;
    const was = live.rescue;
    for (const key of KEYS) live[key] += (goal[key] - live[key]) * k;
    if (goal.rescue && !reduced) live.rescue = Math.min(1, was + dt / 7);        // plays at its own pace
    Object.assign(stage.view, live);
    const narrow = tall(), v = stage.view;
    v.r *= (narrow ? 1.75 * (1 + 0.42 * Math.min(1, v.rescue * 2)) : innerWidth / innerHeight < 1.3 ? 1.25 : 1);
    v.sy = narrow ? 0.09 : 0.05; v.sx = narrow ? 0 : 0.03;
    const s = reduced ? 1 : 1 - Math.exp(-dt * 10);
    stage.yaw += (dragX - stage.yaw) * s; stage.pitch += (dragY - stage.pitch) * s;
    stage.render(dt); link();
  };
  return stage.ready.then(() => requestAnimationFrame((n) => { last = n; frame(n); root.classList.add('ready'); canvas.classList.add('on'); })).then(() => go);
}
