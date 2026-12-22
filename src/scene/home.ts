import { Vector3 } from 'three';
import { BASE, Stage, type View } from './stage';

// One view per [data-stop] block, in page order. The camera eases between them as you scroll.
const VOID = { lake: 0, wave: 0, dots: 0.8, wake: 0.25, lift: 0.62 };
const SURFACE = { lake: 0, wave: 0.6, dots: 1.1, wake: 0.1, lift: 0, sea: 1, day: 0.8 };
// rescue runs 0 to 1, then fades out on the way to 2. It stays at 2 so it never plays backwards.
const NIGHT = { rescue: 2, day: 1, dots: 1.15, scan: 1, wake: 0.7, glow: 1.3 };
const STOPS: Record<string, Partial<View>> = {
  hero: { dots: 0.45, az: 40, el: 7.5, r: 2.9, sx: 0.19, sy: 0.05 },
  mission: { az: 118, el: 5, r: 7.5, ty: 0.2, sx: 0, sy: 0.17, day: 0.35 },
  mechanical: { ...VOID, day: 0.6, az: 128, el: 17, r: 3.45, ty: 0.03, sx: 0.20, explode: 1 },
  float: { ...SURFACE, az: 116, el: 5, r: 5.0, tx: 0.95, ty: -0.22, sx: 0.205, rescue: 0.49 },
  raise: { ...SURFACE, az: 142, el: 24, r: 4.6, tx: 1.0, ty: 0, sx: 0.19, rescue: 1 },
  thruster: { ...VOID, rescue: 2, day: 0.7, az: 142, el: 6, r: 1.24, tx: -0.44, ty: -0.13, tz: 0.24, sx: 0.23, explode: 0.22, wake: 0.8 },
  electrical: { ...VOID, rescue: 2, day: 0.8, az: 160, el: 50, r: 1.42, tx: -0.05, ty: 0.26, sx: -0.22, sy: -0.04, lid: 1, boards: 1 },
  board: { ...VOID, rescue: 2, day: 0.9, az: 76, el: 50, r: 0.98, tx: -0.07, ty: 0.64, tz: 0.14, sx: -0.20, lid: 1, boards: 0.6, focus: 1 },
  sense: { ...NIGHT, az: 200, el: 19, r: 6.6, tx: 1.9, ty: 0, sx: 0.17, sy: -0.05 },
  drive: { ...NIGHT, az: 214, el: 33, r: 10.8, tx: 2.4, ty: 0, sx: 0.19, sy: -0.02, path: 1, travel: 0.60 },
  dawn: { rescue: 2, day: 2, az: 198, el: 7, r: 4.6, tx: 0.2, ty: 0.42, sx: -0.24, sy: 0.02, dots: 0.55, wake: 1, glow: 0.2, wave: 1.1 },
};
const KEYS = Object.keys(BASE) as (keyof View)[];

const ease = (f: number) => { const x = Math.min(Math.max((f - 0.1) / 0.8, 0), 1); return x * x * (3 - 2 * x); };

export function start(canvas: HTMLCanvasElement) {
  const night = matchMedia('(prefers-color-scheme: dark)');      // dark mode ends at dusk instead of dawn
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const stage = new Stage(canvas);
  const blocks = [...document.querySelectorAll<HTMLElement>('[data-stop]')];
  const journey = document.querySelector<HTMLElement>('#journey')!, contact = document.querySelector<HTMLElement>('#contact')!;
  const views = blocks.map((b) => ({ ...BASE, ...STOPS[b.dataset.stop!] }) as View);
  const dawn = views.findIndex((_, i) => blocks[i].dataset.stop === 'dawn');
  const tags = [...document.querySelectorAll<HTMLElement>('[data-anchor]')].map((el) => {
    const [part, x, y, z] = el.dataset.anchor!.split(',');
    return { el, part, left: el.classList.contains('left') || (el.dataset.small === 'left' && innerWidth / innerHeight < 0.85), wide: el.querySelector('b')!.offsetWidth + (innerWidth / innerHeight < 0.85 ? 26 : 40), off: [+x, +y, +z] as [number, number, number], stop: blocks.findIndex((b) => b.dataset.stop === el.dataset.at) };
  });
  const p = new Vector3();

  // Phones: every step's words share one spot under the model and change as the camera moves, so nothing slides across the picture.
  const words = blocks.slice(0, dawn).map((b) => ({ copy: b.querySelector<HTMLElement>('.copy')!, wrap: b.querySelector<HTMLElement>('.wrap')!, down: b.querySelector<HTMLElement>('.down') }));
  let staged = false, sized = '';
  document.fonts.ready.then(() => { sized = ''; });
  const speak = (tall: boolean) => {
    if (tall !== staged) {
      staged = tall; sized = ''; document.documentElement.classList.toggle('staged', tall);
      if (!tall) for (const { copy, down } of words) for (const el of [copy, down]) el?.removeAttribute('style');
    }
    if (!tall) return;
    const size = `${innerWidth} ${words[0].wrap.clientHeight}`;
    if (size !== sized) {
      sized = size;
      words.forEach(({ copy, wrap }, i) => { if (i) copy.style.top = `${Math.round(Math.min(wrap.clientHeight * 0.56, wrap.clientHeight - copy.offsetHeight - 22))}px`; });
    }
    journey.style.setProperty('--scrim', String(cur > dawn - 0.6 ? 0 : Math.min(1, Math.max(0, (cur - 0.55) / 0.35))));
    words.forEach(({ copy, down }, i) => {
      const d = cur - i, o = Math.min(1, Math.max(0, (0.47 - Math.abs(d)) / 0.17));
      copy.style.opacity = String(o); copy.style.pointerEvents = o > 0.5 ? 'auto' : 'none';
      copy.style.transform = `translateY(${(-d * 56).toFixed(1)}px)`;
      if (down) { down.style.opacity = String(o); down.style.pointerEvents = copy.style.pointerEvents; }
    });
  };
  journey.addEventListener('focusin', (e) => {             // tabbing to a link brings its step into view
    const i = words.findIndex((w) => w.wrap.parentElement!.contains(e.target as Node));
    if (staged && i >= 0 && Math.abs(cur - i) > 0.3) blocks[i].scrollIntoView({ block: 'center' });
  });
  let cur = -1, last = 0, px = 0, py = 0;

  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { px = e.clientX / innerWidth - 0.5; py = e.clientY / innerHeight - 0.5; } }, { passive: true });

  const where = () => {
    if (contact.getBoundingClientRect().top < innerHeight) return dawn;
    const mid = innerHeight / 2, c = blocks.slice(0, dawn).map((b) => { const r = b.getBoundingClientRect(); return r.top + r.height / 2; });
    if (c[0] >= mid) return 0;
    for (let i = 0; i < c.length - 1; i++) if (c[i + 1] >= mid) return i + (mid - c[i]) / (c[i + 1] - c[i]);
    return c.length - 1;
  };

  const frame = (now: number) => {
    requestAnimationFrame(frame);
    const covered = journey.getBoundingClientRect().bottom < 0 && contact.getBoundingClientRect().top > innerHeight;
    if (covered || document.hidden) { last = now; return; }
    const dt = Math.min((now - last) / 1000, 0.25); last = now;
    let goal = where();
    if (reduced.matches) goal = Math.round(goal);
    if (cur < 0 || reduced.matches || Math.abs(goal - cur) > 2.5) cur = goal;
    else cur += (goal - cur) * (1 - Math.exp(-dt * 7));

    views[dawn].day = night.matches ? 0 : 2;
    const i = Math.min(Math.floor(cur), views.length - 1), a = views[i], b = views[Math.min(i + 1, views.length - 1)], k = ease(cur - i);
    const tall = innerWidth / innerHeight < 0.85;
    for (const key of KEYS) stage.view[key] = a[key] + (b[key] - a[key]) * k;
    const v = stage.view;
    if (tall) {                                    // phones: model above, text below
      v.sx = 0; v.sy = 0.20; v.r *= 1.74 * (1 + 0.42 * Math.min(1, v.rescue * 2.2, Math.max(0, 2 - v.rescue)));   // the rescue is wide
      if (cur > dawn - 0.5) { v.sy = 0.30; v.r *= 1.1; }
    } else if (innerWidth / innerHeight < 1.3) v.r *= 1.25;
    const calm = reduced.matches ? 0 : 1;
    stage.still = reduced.matches;
    stage.yaw += (px * 7 * calm - stage.yaw) * 0.05; stage.pitch += (py * 3 * calm - stage.pitch) * 0.05;
    stage.render(dt); speak(tall);

    for (const t of tags) {
      const o = Math.max(0, 1 - Math.abs(cur - t.stop) * 4.5);
      t.el.style.opacity = String(o); t.el.style.visibility = o > 0.01 ? 'visible' : 'hidden';
      if (o > 0.01) {
        t.part === 'world' ? stage.projectPoint(...t.off, p) : stage.project(t.part, t.off, p);
        const flip = t.left ? p.x - t.wide > 0 : p.x + t.wide > innerWidth;      // keep labels on screen
        if (tall && p.y > parseFloat(words[t.stop].copy.style.top) - 14) t.el.style.visibility = 'hidden';      // never behind the words
        t.el.classList.toggle('left', flip);
        t.el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      }
    }
  };
  return stage.ready.then(() => { requestAnimationFrame((n) => { last = n; frame(n); canvas.classList.add('on'); }); return stage; });
}
