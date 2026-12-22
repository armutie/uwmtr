import {
  ACESFilmicToneMapping, AmbientLight, BackSide, BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3,
  CircleGeometry, Color, DirectionalLight, DoubleSide, Group, LinearFilter, Material, MathUtils, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, Object3D, PCFShadowMap, PMREMGenerator, PerspectiveCamera, Plane, PlaneGeometry, PointLight, Points,
  RingGeometry, Scene, ShaderMaterial, ShadowMaterial, SphereGeometry, Vector3, WebGLRenderer, WebGLRenderTarget, Box3,
} from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as G from './shaders';
import { Rescue } from './rescue';

/** Everything the page can animate. Angles in degrees, lengths in metres (boat space: +x bow, +y up). */
export interface View {
  az: number; el: number; r: number;          // camera orbit around the target
  tx: number; ty: number; tz: number;         // target, relative to the boat
  sx: number; sy: number;                     // where the target sits on screen, -0.5..0.5 of the canvas
  lift: number; explode: number; lid: number; boards: number; focus: number;
  lake: number; wave: number; dots: number; scan: number; path: number; travel: number;
  day: number;                                // 0 dusk, 1 night, 2 dawn
  wake: number; glow: number;
  sea: number;                                // 1 puts the dot field at the waterline, even without the lake
  rescue: number;                             // 0..1 through the rescue concept
}

export const BASE: View = {
  az: 35, el: 9, r: 2.7, tx: 0, ty: 0.08, tz: 0, sx: 0, sy: 0, lift: 0, explode: 0, lid: 0, boards: 0, focus: 0,
  lake: 1, wave: 1, dots: 1, scan: 0, path: 0, travel: 0, day: 0, wake: 0.6, glow: 1, sea: 0, rescue: 0,
};

const hex = (h: string) => new Color().setStyle(h, 'srgb-linear'); // shader colours stay display-referred
const PAL = [
  { top: '#141a4e', mid: '#3d4796', horizon: '#9a83b4', glow: '#96483c', shore: '#12153a', deep: '#0b1036', lights: 1.0, key: '#ffb48a', keyI: 3.6, amb: '#8f9be8', ambI: 0.30, env: 0.70, dot: '#cfd4ff' },
  { top: '#05071d', mid: '#0f1440', horizon: '#2a2c6b', glow: '#2b1c4a', shore: '#05061a', deep: '#04061b', lights: 1.0, key: '#aab6ff', keyI: 1.5, amb: '#6d78d8', ambI: 0.42, env: 0.45, dot: '#8f9af0' },
  { top: '#7f9fdd', mid: '#c3c9ee', horizon: '#ffdcc4', glow: '#ff9d6a', shore: '#7a80ae', deep: '#4e62a6', lights: 0.0, key: '#ffd2a6', keyI: 3.2, amb: '#cfd8ff', ambI: 0.9, env: 1.15, dot: '#ffffff' },
].map((p) => ({ ...p, top: hex(p.top), mid: hex(p.mid), horizon: hex(p.horizon), glow: hex(p.glow), shore: hex(p.shore), deep: hex(p.deep), dot: hex(p.dot), key: new Color(p.key), amb: new Color(p.amb) }));

const WATER_Y = -0.012;
const HIT = '#ff6a4a';

// How far each part travels when the boat comes apart, in boat space (port is -z).
const APART: Record<string, [number, number, number]> = {
  Deck: [0, 0, 0], HullL: [0, -0.17, -0.13], HullR: [0, -0.17, 0.13],
  ThrusterL: [-0.10, -0.29, -0.13], ThrusterR: [-0.10, -0.29, 0.13], PropL: [-0.22, -0.29, -0.13], PropR: [-0.22, -0.29, 0.13],
  Box: [0, 0.17, 0], BoxLid: [0, 0.34, 0], CameraBox: [0.20, 0.12, 0], Lidar: [0.20, 0.25, 0],
  Escs: [0, 0.17, 0], Esp32: [0, 0.17, 0], Bucks: [0, 0.17, 0], Imu: [0, 0.17, 0], Gnss: [0, 0.17, 0], Wiring: [0, 0.17, 0],
  Battery: [0, 0.17, 0], Compute: [0, 0.17, 0], BoardPower: [0, 0.17, 0], BoardSonar: [0, 0.17, 0], ThrusterBoard: [0, 0.17, 0],
};
const RISE: Record<string, [number, number, number]> = {
  Escs: [0, 0.14, 0], Esp32: [0, 0.14, 0], Bucks: [0, 0.14, 0], Imu: [0, 0.14, 0], Gnss: [0, 0.14, 0], Wiring: [0, 0.14, 0], Battery: [0, 0.14, 0],
  Compute: [0, 0.14, 0], BoardPower: [0, 0.14, 0], BoardSonar: [0, 0.20, 0], ThrusterBoard: [0, 0.27, 0],
};
const TRUCK_APART: Record<string, [number, number, number]> = {
  Chassis: [0, 0, 0], Cab: [0.05, 0.10, 0], Mount: [0.05, 0.17, 0], Lidar: [0.11, 0.17, 0], Camera: [0.11, 0.17, 0],
  Compute: [-0.02, 0.10, 0], Battery: [0, 0.05, -0.05], Remote: [0, 0.10, 0.03], Dac: [-0.02, 0.10, 0], Imu: [0, 0.04, -0.04],
  WheelFL: [0.01, 0, -0.06], WheelFR: [0.01, 0, 0.06], WheelRL: [-0.01, 0, -0.06], WheelRR: [-0.01, 0, 0.06],
};
const TRUCK_SCALE = 2.7;

const PATH = [[0, 0], [2.2, -0.15], [3.9, -1.25], [5.7, -1.35], [7.3, 0.15], [9.0, 0.95], [10.6, 0.55]];
const BUOYS: [number, number][] = [[4.5, 0.25], [6.9, -1.75], [7.9, 1.75], [3.4, 2.5], [9.4, -1.0]];
export const TARGET: [number, number] = [11.5, 0.4];

export class Stage {
  view: View = { ...BASE };
  scene = new Scene();
  camera = new PerspectiveCamera(32, 1, 0.02, 400);
  parts: Record<string, Object3D> = {};
  boat = new Group();
  ready: Promise<void>;
  time = 8;
  still = false;
  yaw = 0; pitch = 0;                                 // small pointer / drag offset, degrees

  private renderer: WebGLRenderer;
  private uniforms: Record<string, { value: any }>;
  private mirror = new WebGLRenderTarget(4, 4, { minFilter: LinearFilter, magFilter: LinearFilter });
  private key = new DirectionalLight('#fff', 2);
  private rim = new DirectionalLight('#8ea0ff', 1.1);
  private amb = new AmbientLight('#fff', 0.5);
  private lamp = new PointLight('#ffb060', 0, 1.2, 1.6);
  private home: Record<string, Vector3> = {};
  private cableMats: Material[] = [];
  private world = new Group();
  private curve = new CatmullRomCurve3(PATH.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal');
  private ring!: Mesh;
  private w = 1; private h = 1; private dpr = 1; private maxDpr: number;
  private slow = 0; private frames = 0;
  private clip = new Plane(new Vector3(0, -1, 0), WATER_Y);
  private mirrorScale: number;

  private rescue = new Rescue();
  private water: Mesh;

  constructor(private canvas: HTMLCanvasElement, private model: 'boat' | 'truck' = 'boat') {
    const small = matchMedia('(max-width: 760px)').matches;
    this.maxDpr = small ? 1.6 : 1.8;
    this.mirrorScale = small ? 0.35 : 0.5;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const r = this.renderer;
    r.toneMapping = ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;

    const u = (value: any) => ({ value });
    this.uniforms = {
      uTop: u(new Color()), uMid: u(new Color()), uHorizon: u(new Color()), uGlow: u(new Color()), uShore: u(new Color()), uDeep: u(new Color()),
      uVoidA: u(hex('#1b1f55')), uVoidB: u(hex('#070920')), uLights: u(1), uLake: u(1), uTime: u(0),
      uBoat: u(new Vector3()), uHeading: u(0), uWake: u(0), uWave: u(1), tMirror: u(this.mirror.texture),
      uAmp: u(0.05), uPx: u(900), uScan: u(0), uDots: u(1), uFar: u(17), uFloor: u(0), uJitter: u(1), uSpacing: u(small ? 0.15 : 0.11),
      uDotColor: u(new Color()), uHitColor: u(hex(HIT)), uA: u(hex('#ffffff')), uB: u(hex(HIT)), uColor: u(hex(HIT)), uPath: u(0), uTravel: u(0),
    };
    const shader = (vertexShader: string, fragmentShader: string, extra = {}) =>
      new ShaderMaterial({ vertexShader, fragmentShader, uniforms: this.uniforms, toneMapped: false, ...extra });
    const soft = { transparent: true, depthWrite: false };

    const sky = new Mesh(new SphereGeometry(1, 48, 32), shader(G.skyVert, G.skyFrag, { side: BackSide, depthWrite: false, depthTest: false }));
    sky.frustumCulled = false; sky.renderOrder = -10;
    const water = new Mesh(new CircleGeometry(260, 96).rotateX(-Math.PI / 2), shader(G.waterVert, G.waterFrag));
    water.position.y = WATER_Y; water.renderOrder = -5; this.water = water;

    const n = small ? 200 : 320, s = this.uniforms.uSpacing.value, pos = new Float32Array(n * n * 3);
    for (let i = 0, k = 0; i < n; i++) for (let j = 0; j < n; j++) { pos[k++] = (i - n / 2) * s; pos[k++] = 0; pos[k++] = (j - n / 2) * s; }
    const dots = new Points(new BufferGeometry().setAttribute('position', new BufferAttribute(pos, 3)), shader(G.dotsVert, G.dotsFrag, soft));
    dots.frustumCulled = false; dots.renderOrder = 1;

    this.world.add(sky, water, dots, this.buildPath(shader), this.buildRing(), this.rescue);
    if (model === 'boat') this.world.add(this.buildCloud(shader));
    else {
      const floor = new Mesh(new PlaneGeometry(6, 6).rotateX(-Math.PI / 2), new ShadowMaterial({ color: '#02030f', opacity: 0.6 }));
      floor.receiveShadow = true; floor.renderOrder = 0; this.world.add(floor);
    }
    this.boat.add(this.lamp);
    this.lamp.position.set(-0.07, 0.24, 0);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
    Object.assign(this.key.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1, near: 0.5, far: 8 });
    this.key.shadow.bias = -0.0004; this.key.shadow.normalBias = 0.004; this.key.shadow.radius = 4;
    this.scene.add(this.world, this.boat, this.key, this.key.target, this.rim, this.rim.target, this.amb);
    this.scene.environment = this.buildEnv();
    this.ready = this.load();
  }

  private buildCloud(shader: (v: string, f: string, e?: object) => ShaderMaterial) {
    const p: number[] = [], kind: number[] = [];
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const [bx, bz] of BUOYS) for (let i = 0; i < 420; i++) {         // tapered marker buoys
      const h = rnd() * 0.62, rad = h < 0.16 ? 0.20 : 0.15 * (1 - (h - 0.16) / 0.62) + 0.02, a = rnd() * Math.PI * 2;
      p.push(bx + Math.cos(a) * rad, h, bz + Math.sin(a) * rad); kind.push(0);
    }
    const [tx, tz] = TARGET;
    for (let i = 0; i < 700; i++) {                                        // head, shoulders and one raised arm
      const a = rnd() * Math.PI * 2, b = Math.acos(2 * rnd() - 1), k = rnd();
      const sx = Math.sin(b) * Math.cos(a), sy = Math.cos(b), sz = Math.sin(b) * Math.sin(a);
      if (k < 0.4) p.push(tx + sx * 0.10, 0.27 + sy * 0.13, tz + sz * 0.10);
      else if (k < 0.8) p.push(tx + sx * 0.12, Math.abs(sy) * 0.13, tz + sz * 0.24);
      else { const t = rnd(); p.push(tx + sx * 0.035, 0.05 + t * 0.52, tz + 0.23 + t * 0.12 + sz * 0.035); }
      kind.push(1);
    }
    const g = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(p), 3)).setAttribute('aKind', new BufferAttribute(new Float32Array(kind), 1));
    const m = new Points(g, shader(G.cloudVert, G.cloudFrag, { transparent: true, depthWrite: false }));
    m.frustumCulled = false; m.renderOrder = 3;
    return m;
  }

  private buildPath(shader: (v: string, f: string, e?: object) => ShaderMaterial) {
    const N = 90, p = new Float32Array(N * 3), a = new Float32Array(N), v = new Vector3();
    for (let i = 0; i < N; i++) { a[i] = i / (N - 1); this.curve.getPointAt(a[i], v); p.set([v.x, 0.075, v.z], i * 3); }
    const m = new Points(new BufferGeometry().setAttribute('position', new BufferAttribute(p, 3)).setAttribute('aU', new BufferAttribute(a, 1)),
      shader(G.pathVert, G.pathFrag, { transparent: true, depthWrite: false }));
    m.frustumCulled = false; m.renderOrder = 2;
    return m;
  }

  private buildRing() {
    this.ring = new Mesh(new RingGeometry(0.94, 1, 72).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: '#ff5a36', transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false }));
    this.ring.position.set(TARGET[0], 0.09, TARGET[1]); this.ring.renderOrder = 2;
    return this.ring;
  }

  /** Dusk-coloured studio used only for reflections on the boat. */
  private buildEnv() {
    const env = new Scene();
    const add = (color: string, k: number, size: [number, number, number], at: [number, number, number]) => {
      const m = new Mesh(new BoxGeometry(...size), new MeshBasicMaterial({ color: new Color(color).multiplyScalar(k), side: DoubleSide }));
      m.position.set(...at); m.lookAt(0, 0, 0); env.add(m);
    };
    env.background = new Color('#2a3170').multiplyScalar(0.7);
    add('#0a0d2c', 1, [40, 40, 0.1], [0, -9, 0]);
    add('#dfe5ff', 5, [9, 5, 0.1], [2, 10, 3]);
    add('#ffc29a', 7, [12, 2.2, 0.1], [-10, 1.6, -7]);
    add('#8fa0ff', 3, [3, 7, 0.1], [9, 4, 8]);
    add('#ffffff', 6, [0.8, 7, 0.1], [9, 4, -7]);
    const gen = new PMREMGenerator(this.renderer), tex = gen.fromScene(env, 0.02).texture;
    gen.dispose();
    return tex;
  }

  private async load() {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    if (this.model === 'truck') return this.loadTruck(loader);
    const [boat, pcb] = await Promise.all([loader.loadAsync('/models/boat.glb'), loader.loadAsync('/models/thruster-board.glb')]);

    boat.scene.traverse((o) => {
      const m = o as Mesh; if (!m.isMesh) return;
      const mat = m.material as MeshStandardMaterial;
      const clear = mat.opacity < 1 || mat.transparent;
      m.castShadow = !clear; m.receiveShadow = !clear;
      if (clear) { mat.transparent = true; mat.depthWrite = false; mat.side = DoubleSide; mat.envMapIntensity = 1.5; mat.forceSinglePass = true; m.renderOrder = 4; }
    });
    const root = boat.scene;
    const mount = root.getObjectByName('ThrusterBoardMount')!;
    for (const name of Object.keys(APART)) { const o = root.getObjectByName(name); if (o) this.parts[name] = o; }

    // The real board, exported from the team's KiCad files, in violet solder mask.
    const paint: Record<string, [string, number, number]> = {
      mat_18: ['#2a1052', 0.60, 0], mat_20: ['#1a0d40', 0.6, 0], mat_15: ['#e0a63f', 0.32, 1], mat_16: ['#d9b36a', 0.28, 1], mat_5: ['#3b4163', 0.5, 0], mat_7: ['#2b3050', 0.5, 0], mat_8: ['#30365e', 0.35, 0.2],
    };
    pcb.scene.traverse((o) => {
      const m = o as Mesh; if (!m.isMesh) return;
      const mat = m.material as MeshStandardMaterial, p = paint[mat.name];
      m.castShadow = m.receiveShadow = true;
      if (p) { mat.color.set(p[0]); mat.roughness = p[1]; mat.metalness = p[2]; }
      if (mat.name === 'mat_18') { mat.transparent = true; mat.opacity = 0.74; mat.envMapIntensity = 0.45; m.renderOrder = 5; }
      if (mat.name === 'mat_17') { mat.transparent = true; mat.opacity = 1; mat.depthWrite = false; mat.polygonOffset = true; mat.polygonOffsetFactor = mat.polygonOffsetUnits = -6; mat.roughness = 0.9; mat.color.set('#ffffff'); mat.emissive.set('#8f93c8'); m.renderOrder = 7; }
      if (/^mat_(0|1|4|6|11|12)$/.test(mat.name)) { mat.metalness = mat.name === 'mat_12' ? 0 : 0.7; mat.roughness = 0.35; }
      if (/^mat_(2|9|13)$/.test(mat.name)) mat.roughness = 0.45;
    });
    const box = new Box3().setFromObject(pcb.scene), c = box.getCenter(new Vector3());
    pcb.scene.position.sub(new Vector3(c.x, box.min.y + 0.002, c.z));
    const holder = new Group(); holder.name = 'ThrusterBoard'; holder.add(pcb.scene);
    holder.position.copy(mount.position); holder.rotation.y = Math.PI / 2;
    mount.parent!.add(holder);
    this.parts.ThrusterBoard = holder;

    this.parts.Cables = root.getObjectByName('Cables')!;
    this.parts.Cables.traverse((o) => { const m = o as Mesh; if (m.isMesh) { const k = (m.material as Material).clone(); k.transparent = true; m.material = k; this.cableMats.push(k); } });
    for (const [k, o] of Object.entries(this.parts)) this.home[k] = o.position.clone();
    this.boat.add(root);
    this.update();
    await this.renderer.compileAsync(this.scene, this.camera);
  }

  private async loadTruck(loader: GLTFLoader) {
    const { scene: root } = await loader.loadAsync('/models/truck.glb');
    root.traverse((o) => { const m = o as Mesh; if (m.isMesh) m.castShadow = m.receiveShadow = true; });
    for (const name of Object.keys(TRUCK_APART)) { const o = root.getObjectByName(name); if (o) { this.parts[name] = o; this.home[name] = o.position.clone(); } }
    const g = new Group(); g.scale.setScalar(TRUCK_SCALE); g.add(root);
    this.boat.add(g); this.lamp.visible = false;
    this.update();
    await this.renderer.compileAsync(this.scene, this.camera);
  }

  resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    const want = Math.min(devicePixelRatio || 1, this.maxDpr);
    if (w === this.w && h === this.h && want === this.dpr) return;
    this.w = w; this.h = h; this.dpr = want;
    this.renderer.setPixelRatio(want);
    this.renderer.setSize(w, h, false);
    this.mirror.setSize(Math.round(w * want * this.mirrorScale), Math.round(h * want * this.mirrorScale));
    this.camera.aspect = w / h;
  }

  /** World position of a part plus an offset, projected to CSS pixels. */
  project(part: string, off: [number, number, number], out: Vector3) {
    const o = this.parts[part]; if (!o) return out.set(-999, -999, 2);
    o.localToWorld(out.set(...off)).project(this.camera);
    return out.set((out.x * 0.5 + 0.5) * this.w, (-out.y * 0.5 + 0.5) * this.h, out.z);
  }
  projectPoint(x: number, y: number, z: number, out: Vector3) {
    out.set(x, y, z).project(this.camera);
    return out.set((out.x * 0.5 + 0.5) * this.w, (-out.y * 0.5 + 0.5) * this.h, out.z);
  }

  private update() {
    const v = this.view, u = this.uniforms, t = this.time;
    const d = MathUtils.clamp(v.day, 0, 2), a = PAL[Math.min(Math.floor(d), 1)], b = PAL[Math.min(Math.floor(d), 1) + 1], f = d - Math.min(Math.floor(d), 1);
    for (const [k, un] of [['top', 'uTop'], ['mid', 'uMid'], ['horizon', 'uHorizon'], ['glow', 'uGlow'], ['shore', 'uShore'], ['deep', 'uDeep'], ['dot', 'uDotColor']] as const)
      u[un].value.lerpColors(a[k], b[k], f);
    u.uLights.value = MathUtils.lerp(a.lights, b.lights, f);
    const lake = MathUtils.clamp(v.lake, 0, 1), L = (x: number, y: number, k = lake) => x + (y - x) * k;
    this.key.color.lerpColors(a.key, b.key, f).lerp(WHITE, (1 - lake) * 0.75);
    this.key.intensity = L(3.2, MathUtils.lerp(a.keyI, b.keyI, f));
    this.amb.color.lerpColors(a.amb, b.amb, f);
    this.amb.intensity = L(0.6, MathUtils.lerp(a.ambI, b.ambI, f));
    this.scene.environmentIntensity = L(0.85, MathUtils.lerp(a.env, b.env, f));
    this.rim.intensity = L(1.8, 0.9);

    // boat: follows the planned path, floats, or hangs in the air
    const k = MathUtils.clamp(v.travel, 0, 1), P = this.curve.getPointAt(k, V1), T = this.curve.getTangentAt(k, V2);
    const heading = Math.atan2(-T.z, T.x) * MathUtils.smoothstep(k, 0, 0.06);
    const truck = this.model === 'truck', afloat = truck ? 0 : Math.max(lake, MathUtils.clamp(v.sea, 0, 1));
    const bob = afloat * (1 - Math.min(v.lift * 4, 1));
    this.boat.position.set(P.x, v.lift + bob * 0.010 * Math.sin(t * 1.1), P.z);
    this.boat.rotation.set(bob * 0.014 * Math.sin(t * 0.9 + 1), heading, bob * 0.012 * Math.sin(t * 1.25), 'YXZ');
    this.boat.scale.set(1, 1, 1);

    for (const [name, o] of Object.entries(this.parts)) {
      const h = this.home[name], e = (truck ? TRUCK_APART : APART)[name], r = truck ? undefined : RISE[name];
      if (!h) continue;
      o.position.copy(h);
      if (e) o.position.addScaledVector(V3.set(...e), v.explode);
      if (r) o.position.addScaledVector(V3.set(...r), v.boards);
      if (name !== 'ThrusterBoard') o.position.y -= v.focus * 1.5;                 // clear the stage for the board
    }
    const p = this.parts;
    if (p.BoxLid) p.BoxLid.rotation.x = -v.lid * 1.95;
    if (p.PropL) { const spin = t * (6 + 16 * v.wake); p.PropL.rotation.x = spin; p.PropR.rotation.x = -spin; }
    if (p.ThrusterBoard) {
      const s = 1 + v.focus * 5.2;
      p.ThrusterBoard.scale.setScalar(s);
      p.ThrusterBoard.position.addScaledVector(V3.set(0.055, 0.384, 0.07), v.focus);
    }
    if (truck) for (const n of ['WheelFL', 'WheelFR', 'WheelRL', 'WheelRR']) { const w = p[n]; if (w) w.rotation.set(0, n[5] === 'F' ? Math.sin(t * 0.5) * 0.16 * v.wake : 0, -t * 3 * v.wake, 'YXZ'); }
    const cable = MathUtils.clamp(1 - v.explode * 5, 0, 1);
    this.cableMats.forEach((m) => (m.opacity = cable));
    if (p.Cables) p.Cables.visible = cable > 0.01;
    this.lamp.intensity = v.glow * L(0.35, 0.22) * (1 + v.lid * 0.6);

    const B = this.boat.position;
    this.key.position.set(B.x - 2.6, B.y + 2.4, B.z - 1.5).addScaledVector(V3.set(3.6, 1.6, 3.4), 1 - lake);
    this.key.target.position.copy(B);
    this.rim.position.set(B.x + 2, B.y + 1.2, B.z + 3); this.rim.target.position.copy(B);

    u.uTime.value = t; u.uLake.value = lake; u.uWake.value = v.wake * bob; u.uWave.value = v.wave;
    u.uBoat.value.copy(B); u.uHeading.value = heading;
    u.uAmp.value = 0.075 * v.wave * Math.max(lake, afloat * 0.45); u.uFloor.value = 0.004 - (1 - Math.max(lake, v.sea)) * 0.30;
    this.water.visible = lake > 0.002;
    this.rescue.position.set(B.x, 0, B.z); this.rescue.rotation.y = heading; this.rescue.update(v.rescue, t, this.h * this.dpr);
    u.uJitter.value = lake * (1 - 0.8 * Math.min(v.scan, 1)); u.uDots.value = v.dots; u.uScan.value = v.scan; u.uPath.value = v.path * 1.03; u.uTravel.value = v.travel;
    u.uPx.value = this.h * this.dpr * 1.35; u.uFar.value = L(5.5, 18);
    const pulse = (t * 0.45) % 1;
    this.ring.scale.setScalar(0.35 + pulse * 0.75);
    (this.ring.material as MeshBasicMaterial).opacity = v.scan * (1 - pulse) * MathUtils.smoothstep(v.path, 0.6, 1);
    this.ring.visible = v.scan > 0.02;

    // camera
    const az = MathUtils.degToRad(v.az + this.yaw), el = MathUtils.degToRad(MathUtils.clamp(v.el + this.pitch, lake > 0.5 ? 2.5 : -25, 86));
    V1.set(v.tx, v.ty, v.tz).applyAxisAngle(UP, heading).add(B);
    this.camera.position.set(Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)).multiplyScalar(v.r).add(V1);
    this.camera.lookAt(V1);
    this.camera.setViewOffset(this.w, this.h, -v.sx * this.w, v.sy * this.h, this.w, this.h);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
  }

  render(dt: number) {
    this.resize();
    if (!this.still) this.time += Math.min(dt, 0.05);
    this.update();
    const r = this.renderer;
    if (this.view.lake > 0.02 && this.view.lift < 0.5) {            // mirror image of the boat, for the water
      const { scale, position: q } = this.boat, y = q.y;
      scale.y = -1; q.y = 2 * WATER_Y - y;
      this.world.visible = false; this.boat.updateMatrixWorld(true);
      r.shadowMap.autoUpdate = false; r.clippingPlanes = [this.clip];
      r.setRenderTarget(this.mirror); r.setClearColor(0, 0); r.clear(); r.render(this.scene, this.camera);
      r.setRenderTarget(null); r.clippingPlanes = []; r.shadowMap.autoUpdate = true;
      scale.y = 1; q.y = y; this.world.visible = true; this.boat.updateMatrixWorld(true);
    }
    r.render(this.scene, this.camera);

    // Step the resolution down on machines that cannot keep up.
    if (dt > 0 && dt < 0.2) {
      this.frames++; if (dt > 1 / 38) this.slow++;
      if (this.frames === 90) { if (this.slow > 45 && this.maxDpr > 0.8) this.maxDpr = Math.max(0.8, Math.min(this.maxDpr, this.dpr) * 0.78); this.frames = this.slow = 0; }
    }
  }
}

const WHITE = new Color('#fff'), UP = new Vector3(0, 1, 0), V1 = new Vector3(), V2 = new Vector3(), V3 = new Vector3();
