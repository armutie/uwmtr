import { ROOM, TRUCK, hits } from './planner.ts';
import { World, type Box } from './world.ts';

export function start(canvas: HTMLCanvasElement, memory: HTMLInputElement, seconds: HTMLElement, say: HTMLElement) {
  const c = canvas.getContext('2d')!, reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let held: Box | undefined, moved = false, last = 0, seen = true, scale = 1, drove = false;
  const w = new World();

  const X = (v: number) => v * scale, dot = (x: number, y: number, r: number) => { c.beginPath(); c.arc(X(x), X(y), r, 0, 7); c.fill(); };
  const draw = () => {
    const wide = canvas.clientWidth, dpr = Math.min(devicePixelRatio || 1, 2), h = Math.round((wide * ROOM.h) / ROOM.w);
    if (canvas.width !== Math.round(wide * dpr)) { canvas.width = Math.round(wide * dpr); canvas.height = Math.round(h * dpr); }
    const { truck, scan, boxes, belief, trail, path, goal, at, k } = w;
    scale = wide / ROOM.w; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, wide, h);
    c.fillStyle = '#8f9af03d'; for (let x = 0.2; x < ROOM.w; x += 0.2) for (let y = 0.2; y < ROOM.h; y += 0.2) dot(x, y, 1);
    // field of view
    const lx = truck.x + Math.cos(truck.a) * 0.19, ly = truck.y + Math.sin(truck.a) * 0.19;
    c.fillStyle = '#8f9af014'; c.beginPath(); c.moveTo(X(lx), X(ly)); for (const s of scan) c.lineTo(X(s.x), X(s.y)); c.closePath(); c.fill();
    // Filled: what the truck believes, fading as the memory ages. Dashed: a box it doesn't know about, or one that has moved since.
    for (const b of boxes) {
      const m = belief.get(b);
      if (m) { const age = Math.min(1, (w.t - m.t) / w.memory); c.fillStyle = `rgba(74, 84, 190, ${0.95 - age * 0.6})`; c.beginPath(); c.arc(X(m.x), X(m.y), X(m.r), 0, 7); c.fill(); }
      if (!m || Math.hypot(m.x - b.x, m.y - b.y) > 0.02) { c.beginPath(); c.arc(X(b.x), X(b.y), X(b.r), 0, 7); c.setLineDash([5, 6]); c.strokeStyle = '#a5aefa'; c.lineWidth = 1.5; c.stroke(); c.setLineDash([]); }
    }
    c.fillStyle = '#fff'; for (const s of scan) dot(s.x, s.y, Math.max(1, scale * (s.hit >= 0 ? 0.0135 : 0.008)));
    c.lineJoin = c.lineCap = 'round';
    if (trail.length > 1) { c.strokeStyle = '#ffffff40'; c.lineWidth = 2; c.beginPath(); trail.forEach((p, i) => (i ? c.lineTo(X(p.x), X(p.y)) : c.moveTo(X(p.x), X(p.y)))); c.stroke(); }
    if (path) { c.fillStyle = '#ff6a4a'; for (let i = at; i < path.length; i++) dot(path[i].x, path[i].y, Math.max(1.6, scale * 0.017)); }
    if (goal) { c.strokeStyle = '#ff6a4a'; c.lineWidth = 2.5; c.beginPath(); c.arc(X(goal.x), X(goal.y), X(0.12), 0, 7); c.stroke(); }
    // truck, from the rear axle
    c.save(); c.translate(X(truck.x), X(truck.y)); c.rotate(truck.a);
    const L = X(TRUCK.length), W = X(TRUCK.width), R = X(TRUCK.rear);
    c.fillStyle = '#0b0e33';
    for (const wx of [0, X(TRUCK.wheelbase)]) for (const s of [-1, 1]) { c.save(); c.translate(wx, s * W * 0.46); if (wx) c.rotate(Math.atan(k * TRUCK.wheelbase)); c.fillRect(-X(0.03), -X(0.013), X(0.06), X(0.026)); c.restore(); }
    c.fillStyle = '#e4e2da'; c.beginPath(); c.roundRect(-R, -W / 2, L, W, X(0.018)); c.fill();
    c.fillStyle = '#a9a79f'; c.fillRect(-R + X(0.012), -W / 2 + X(0.012), X(0.175), W - X(0.024));
    c.fillStyle = '#2b4fb0'; c.fillRect(X(0.02), -W * 0.26, X(0.07), W * 0.52);
    c.fillStyle = '#14163a'; c.fillRect(X(0.165), -W * 0.34, X(0.04), W * 0.68);
    c.fillStyle = '#ff6a4a'; c.fillRect(X(0.2), -W * 0.12, X(0.012), W * 0.24);
    c.restore();
  };

  const point = (e: { clientX: number; clientY: number }) => { const r = canvas.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * ROOM.w, y: ((e.clientY - r.top) / r.height) * ROOM.h }; };
  const under = (p: { x: number; y: number }) => w.boxes.find((b) => Math.hypot(b.x - p.x, b.y - p.y) < b.r + 0.05);
  canvas.addEventListener('pointerdown', (e) => { held = under(point(e)); moved = false; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    const p = point(e);
    if (!held) { canvas.style.cursor = under(p) ? 'grab' : 'crosshair'; return; }
    const n = { x: Math.max(held.r, Math.min(ROOM.w - held.r, p.x)), y: Math.max(held.r, Math.min(ROOM.h - held.r, p.y)), r: held.r };
    if (hits(w.truck, [n], 0.01)) return;                        // can't drop a box on the truck
    held.x = n.x; held.y = n.y; moved = true; canvas.style.cursor = 'grabbing';
  });
  canvas.addEventListener('pointerup', (e) => { if (!held && !moved) { w.setGoal(point(e)); drove = true; } held = undefined; });
  canvas.addEventListener('pointercancel', () => (held = undefined));
  // Swiping over the floor scrolls the page. Swiping a box moves the box.
  canvas.addEventListener('touchstart', (e) => { if (under(point(e.touches[0]))) e.preventDefault(); }, { passive: false });
  // A new memory runs the course again, so the difference shows.
  memory.addEventListener('input', () => { w.memory = Number(memory.value); seconds.textContent = `${w.memory} s`; });
  memory.addEventListener('change', () => { w.reset(); drove = true; });
  new IntersectionObserver(([e]) => (seen = e.isIntersecting)).observe(canvas);

  w.look(); draw();
  if (!reduced) { w.reset(); drove = true; }
  const frame = (now: number) => {
    requestAnimationFrame(frame); const dt = Math.min((now - last) / 1000, 0.05); last = now; if (!seen || document.hidden) return;
    w.step(dt); draw();
    const n = w.forgot, text = w.note || (!drove ? '' : n ? `Forgot a box ${n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`}` : w.goal ? 'On its way' : 'Remembered every box');
    if (say.textContent !== text) say.textContent = text;
  };
  requestAnimationFrame(frame);
}
