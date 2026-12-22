// A small browser version of the rover's planning problem: Hybrid A* over (x, y, heading),
// forward only, with the real truck's size and turning circle. It is not the truck's code,
// which uses Nav2's Smac Hybrid-A* and Regulated Pure Pursuit.
export interface Pose { x: number; y: number; a: number }
export interface Disc { x: number; y: number; r: number }

export const TRUCK = { length: 0.325, width: 0.145, rear: 0.075, wheelbase: 0.20, minRadius: 0.58 };
export const ROOM = { w: 6, h: 3.4 };
const CELL = 0.1, HEADINGS = 36, STEP = 0.16, MARGIN = 0.045;
const NX = Math.round(ROOM.w / CELL), NY = Math.round(ROOM.h / CELL);

/** Clearance test: three circles along the body, against discs and the walls. */
export function hits(p: Pose, discs: Disc[], margin = MARGIN): boolean {
  const r = TRUCK.width / 2 + 0.012 + margin;
  for (const d of [-0.01, 0.0875, 0.185]) {
    const x = p.x + Math.cos(p.a) * d, y = p.y + Math.sin(p.a) * d;
    if (x < r || y < r || x > ROOM.w - r || y > ROOM.h - r) return true;
    for (const o of discs) if ((o.x - x) ** 2 + (o.y - y) ** 2 < (o.r + r) ** 2) return true;
  }
  return false;
}

class Heap {
  private a: { f: number; n: number }[] = [];
  get size() { return this.a.length; }
  push(f: number, n: number) {
    const a = this.a; let i = a.push({ f, n }) - 1;
    while (i) { const p = (i - 1) >> 1; if (a[p].f <= a[i].f) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop()!;
    if (a.length) {
      a[0] = last;
      for (let i = 0; ;) { let m = i; const l = 2 * i + 1; if (l < a.length && a[l].f < a[m].f) m = l; if (l + 1 < a.length && a[l + 1].f < a[m].f) m = l + 1; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; }
    }
    return top;
  }
}

/** Distance to the goal for a round robot. Guides the search around dead ends. */
function flood(goal: { x: number; y: number }, discs: Disc[]) {
  const d = new Float64Array(NX * NY).fill(Infinity), r = TRUCK.width / 2 + MARGIN, h = new Heap();
  const blocked = (i: number, j: number) => { const x = (i + 0.5) * CELL, y = (j + 0.5) * CELL; return discs.some((o) => (o.x - x) ** 2 + (o.y - y) ** 2 < (o.r + r) ** 2); };
  const s = Math.min(NY - 1, Math.floor(goal.y / CELL)) * NX + Math.min(NX - 1, Math.floor(goal.x / CELL));
  d[s] = 0; h.push(0, s);
  while (h.size) {
    const { f, n } = h.pop(); if (f > d[n]) continue;
    const i = n % NX, j = (n / NX) | 0;
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
      const a = i + di, b = j + dj; if ((!di && !dj) || a < 0 || b < 0 || a >= NX || b >= NY || blocked(a, b)) continue;
      const g = f + CELL * Math.hypot(di, dj), m = b * NX + a;
      if (g < d[m]) { d[m] = g; h.push(g, m); }
    }
  }
  return d;
}

export function plan(start: Pose, goal: { x: number; y: number }, discs: Disc[]): Pose[] | null {
  const far = flood(goal, discs);
  const nodes: (Pose & { g: number; from: number; k: number })[] = [{ ...start, g: 0, from: -1, k: 0 }];
  const best = new Map<number, number>(), open = new Heap();
  const id = (p: Pose) => Math.floor(p.y / 0.07) * 4096 * 64 + Math.floor(p.x / 0.07) * 64 + ((Math.round((p.a / (2 * Math.PI)) * HEADINGS) % HEADINGS) + HEADINGS) % HEADINGS;
  const h = (p: Pose) => far[Math.min(NY - 1, Math.max(0, (p.y / CELL) | 0)) * NX + Math.min(NX - 1, Math.max(0, (p.x / CELL) | 0))];
  open.push(h(start), 0);
  const K = 1 / TRUCK.minRadius;
  for (let it = 0; open.size && it < 30000; it++) {
    const n = open.pop().n, p = nodes[n];
    if (Math.hypot(p.x - goal.x, p.y - goal.y) < 0.11) {
      const path: Pose[] = []; for (let i = n; i >= 0; i = nodes[i].from) path.push(nodes[i]);
      return path.reverse();
    }
    const key = id(p); if (best.has(key)) continue; best.set(key, p.g);
    for (const k of [0, K, -K, K / 2, -K / 2]) {
      let q: Pose = p, ok = true;
      for (let s = 0; s < 3 && ok; s++) { q = roll(q, k, STEP / 3); ok = !hits(q, discs); }
      if (!ok || best.has(id(q))) continue;
      const e = h(q); if (!isFinite(e)) continue;
      const g = p.g + STEP * (1 + 0.12 * Math.abs(k / K)) + 0.03 * Math.abs(k - p.k) / K;
      nodes.push({ ...q, g, from: n, k }); open.push(g + e * 1.05, nodes.length - 1);
    }
  }
  return null;
}

/** Move along an arc of curvature k. */
export function roll(p: Pose, k: number, ds: number): Pose {
  const a = p.a + k * ds, m = p.a + (k * ds) / 2;
  return { x: p.x + Math.cos(m) * ds, y: p.y + Math.sin(m) * ds, a };
}

/** Pure pursuit: the curvature that reaches a point `look` metres along the path. */
export function pursue(p: Pose, path: Pose[], from: number, look = 0.3) {
  let i = from, near = Infinity;
  for (let j = from; j < Math.min(path.length, from + 8); j++) { const d = Math.hypot(path[j].x - p.x, path[j].y - p.y); if (d < near) { near = d; i = j; } }
  let t = i; while (t < path.length - 1 && Math.hypot(path[t].x - p.x, path[t].y - p.y) < look) t++;
  const dx = path[t].x - p.x, dy = path[t].y - p.y, side = -Math.sin(p.a) * dx + Math.cos(p.a) * dy, L = Math.max(dx * dx + dy * dy, 0.01);
  const K = 1 / TRUCK.minRadius;
  return { i, k: Math.max(-K, Math.min(K, (2 * side) / L)) };
}

/** One LiDAR ray against discs and walls. Returns the range and which disc it hit (-1 for a wall). */
export function ray(x: number, y: number, a: number, discs: Disc[], max: number) {
  const cx = Math.cos(a), cy = Math.sin(a);
  let r = max, hit = -2;
  const wall = [cx > 0 ? (ROOM.w - x) / cx : cx < 0 ? -x / cx : Infinity, cy > 0 ? (ROOM.h - y) / cy : cy < 0 ? -y / cy : Infinity];
  for (const w of wall) if (w < r) { r = w; hit = -1; }
  discs.forEach((o, i) => {
    const dx = o.x - x, dy = o.y - y, b = dx * cx + dy * cy, q = o.r ** 2 - (dx * dx + dy * dy - b * b);
    if (b > 0 && q > 0) { const d = b - Math.sqrt(q); if (d < r) { r = Math.max(d, 0); hit = i; } }
  });
  return { r, hit };
}
