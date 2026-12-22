import { ROOM, hits, plan, pursue, ray, roll, type Disc, type Pose } from './planner.ts';

// The simulated truck and room, with no drawing, so it can also run from a test.
export const SPEED = 0.75, RATE = 2.5;         // shown 2.5x faster than the truck's 0.3 m/s
export const FOV = (70 * Math.PI) / 180, RAYS = 91, RANGE = 3.2;
const START: Pose = { x: 0.5, y: 1.7, a: 0 };
const FIRST: Disc[] = [{ x: 2.05, y: 1.62, r: 0.24 }, { x: 3.25, y: 0.95, r: 0.20 }, { x: 3.5, y: 2.35, r: 0.27 }, { x: 4.55, y: 1.6, r: 0.18 }];

export type Box = Disc;
interface Belief extends Disc { t: number }     // where a box was when last seen, and when

export class World {
  boxes: Box[] = FIRST.map((d) => ({ ...d }));
  belief = new Map<Box, Belief>();
  truck: Pose = { ...START };
  goal: { x: number; y: number } | null = null;
  path: Pose[] | null = null;
  trail: Pose[] = [];
  scan: { x: number; y: number; hit: number }[] = [];
  at = 0; k = 0; t = 0; replans = 0; forgot = 0;
  memory = 3;                                   // seconds of truck time
  note = '';                                    // something the visitor should act on, if anything
  private wait = 0; private retry = 0;

  /** One LiDAR sweep. Boxes in view are stored where they are now; remembered spots seen to be empty are cleared. */
  look() {
    const { truck, boxes } = this, x = truck.x + Math.cos(truck.a) * 0.19, y = truck.y + Math.sin(truck.a) * 0.19;
    const hit = new Set<number>(); let changed = false; this.scan = [];
    for (let i = 0; i < RAYS; i++) {
      const a = truck.a + ((i / (RAYS - 1)) * 2 - 1) * FOV, r = ray(x, y, a, boxes, RANGE);
      if (r.hit === -2) continue;
      this.scan.push({ x: x + Math.cos(a) * r.r, y: y + Math.sin(a) * r.r, hit: r.hit });
      if (r.hit >= 0) hit.add(r.hit);
    }
    boxes.forEach((b, i) => {
      const m = this.belief.get(b);
      if (hit.has(i)) { if (!m) changed = true; this.belief.set(b, { x: b.x, y: b.y, r: b.r, t: this.t }); return; }
      if (!m) return;
      const d = Math.hypot(m.x - x, m.y - y), a = Math.atan2(m.y - y, m.x - x), off = Math.atan2(Math.sin(a - truck.a), Math.cos(a - truck.a));
      const empty = Math.abs(off) < FOV && d < RANGE && ray(x, y, a, boxes, RANGE + 1).r > d;
      if (!empty && this.t - m.t > this.memory) this.forgot++;
      if (empty || this.t - m.t > this.memory) { this.belief.delete(b); changed = true; }
    });
    return changed;
  }

  replan() {
    if (!this.goal) return;
    this.path = plan(this.truck, this.goal, [...this.belief.values()]); this.at = 0; this.wait = 0; this.replans++;
    this.note = this.path ? '' : 'Boxed in. Move something or pick another spot.';
  }
  setGoal(p: { x: number; y: number }) {
    if (hits({ ...p, a: 0 }, this.boxes, 0)) { this.note = "It won't fit there. Pick an open spot."; return; }
    this.goal = p; this.replans = -1; this.forgot = 0; this.replan();
  }

  step(dt: number) {
    if (this.goal) this.t += dt * RATE;          // memory only ages while it drives
    this.wait += dt;
    const changed = this.look();
    if (!this.goal) return;
    if (!this.path) { this.retry += dt; if (this.retry > 0.5) { this.retry = 0; this.replan(); } return; }
    if (this.wait > 0.35) {
      const ahead = this.path.slice(this.at + 1), known = [...this.belief.values()];
      if (changed || this.dirty || ahead.some((p) => hits(p, known, 0.015))) {
        this.replan();
        this.dirty = false; if (!this.path) return;
      }
    } else if (changed) this.dirty = true;
    // Safety gate: checks the way ahead against the room itself, whatever the plan says.
    let q: Pose = this.truck, clear = true;
    for (let i = 0; i < 5 && clear; i++) { q = roll(q, this.k, 0.05); clear = !hits(q, this.boxes, 0.004); }
    if (!clear) { this.path = null; this.retry = 0; return; }
    const p = pursue(this.truck, this.path, this.at); this.at = p.i; this.k += (p.k - this.k) * Math.min(1, dt * 12);
    const left = Math.hypot(this.goal.x - this.truck.x, this.goal.y - this.truck.y), v = SPEED * Math.min(1, 0.35 + left * 1.6);
    this.truck = roll(this.truck, this.k, v * dt);
    const e = this.trail[this.trail.length - 1];
    if (!e || Math.hypot(e.x - this.truck.x, e.y - this.truck.y) > 0.04) { this.trail.push(this.truck); if (this.trail.length > 260) this.trail.shift(); }
    if (left < 0.12 || (this.at >= this.path.length - 1 && left < 0.2)) { this.goal = null; this.path = null; this.k = 0; }
  }
  private dirty = false;

  /** Runs the course from the start, keeping boxes where the visitor put them unless one blocks the start or the goal. */
  reset() {
    const end = { x: 5.4, y: 1.75 };
    if (hits(START, this.boxes, 0.05) || hits({ ...end, a: 0 }, this.boxes, 0)) this.boxes = FIRST.map((d) => ({ ...d }));
    this.belief.clear(); this.truck = { ...START }; this.trail = []; this.k = 0; this.dirty = false;
    this.look(); this.setGoal(end);
  }
}
