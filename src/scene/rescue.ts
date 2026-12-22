import {
  BoxGeometry, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, LineBasicMaterial, LineSegments, MathUtils, Mesh, MeshStandardMaterial, Vector3,
  Points, ShaderMaterial,
} from 'three';

// The proposed rescue: an arm drops from the bow, a net slides under the person, its rim inflates, and it lifts them.
// It's a concept from the team's design notes, not a mechanism that exists yet.
const X0 = 0.56, LEN = 1.98, HALF = 0.43, DEEP = -0.66, FLOAT = -0.045;
const RIM = 132, SIDES = 14;
const phase = (r: number, a: number, b: number) => MathUtils.smoothstep(r, a, b);

export class Rescue extends Group {
  private rim: Mesh; private net: LineSegments; private tether: LineSegments; private person: Points; private arm: Mesh[] = [];
  private solid: MeshStandardMaterial[]; private bag: Mesh; private last = -1; private soft: ShaderMaterial; private a = new Vector3();

  constructor() {
    super();
    const black = new MeshStandardMaterial({ color: '#20222e', roughness: 0.55, metalness: 0.2 });
    const metal = new MeshStandardMaterial({ color: '#aeb4c6', roughness: 0.3, metalness: 0.9 });
    [0.052, 0.040, 0.029].forEach((w, i) => { const m = new Mesh(new BoxGeometry(w, 0.24, w), i % 2 ? metal : black); m.castShadow = true; this.arm.push(m); this.add(m); });
    this.bag = new Mesh(new BoxGeometry(0.11, 0.07, 0.40), new MeshStandardMaterial({ color: '#ff6a2a', roughness: 0.7 })); this.add(this.bag);

    this.solid = [black, metal, this.bag.material as MeshStandardMaterial];
    const g = new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(RIM * SIDES * 3), 3)).setAttribute('normal', new BufferAttribute(new Float32Array(RIM * SIDES * 3), 3));
    const ix: number[] = [];
    for (let i = 0; i < RIM; i++) for (let j = 0; j < SIDES; j++) { const a = i * SIDES + j, b = ((i + 1) % RIM) * SIDES + j, c = i * SIDES + (j + 1) % SIDES, d = ((i + 1) % RIM) * SIDES + (j + 1) % SIDES; ix.push(a, c, b, b, c, d); }
    g.setIndex(ix);
    this.rim = new Mesh(g, new MeshStandardMaterial({ color: '#ff6a2a', roughness: 0.42, side: DoubleSide, envMapIntensity: 0.9 }));
    this.rim.castShadow = true; this.solid.push(this.rim.material as MeshStandardMaterial);
    const NX = 30, NZ = 10, seg = (NX + 1) * NZ * 2 + (NZ + 1) * NX * 2;
    this.net = new LineSegments(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(seg * 3), 3)), new LineBasicMaterial({ color: '#ffd9c4', transparent: true, opacity: 0.5 }));
    this.tether = new LineSegments(new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(6), 3)), new LineBasicMaterial({ color: '#ffffff' }));
    this.soft = new ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uPx: { value: 900 }, uA: { value: 1 }, uC: { value: new Color().setStyle('#e6e9ff', 'srgb-linear') } },
      vertexShader: 'uniform float uPx; void main(){ vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = clamp(uPx * .013 / -m.z, 1.3, 5.); }',
      fragmentShader: 'uniform float uA; uniform vec3 uC; void main(){ gl_FragColor = vec4(uC, smoothstep(.5, .28, length(gl_PointCoord - .5)) * uA * .85); }',
    });
    this.person = new Points(this.figure(), this.soft); this.person.renderOrder = 8;
    for (const o of [this.rim, this.net, this.tether, this.person]) o.frustumCulled = false;
    this.add(this.rim, this.net, this.tether, this.person);
    this.visible = false;
  }

  /** A person floating on their back, as points: head toward the boat. */
  private figure() {
    const p: number[] = []; let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const limb = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, ra: number, rb: number, n: number, flat = 1) => {
      const d = new Vector3(bx - ax, by - ay, bz - az), L = d.length(); d.normalize();
      const u = new Vector3(0, 1, 0).cross(d).normalize(), v = d.clone().cross(u);
      for (let i = 0; i < n; i++) {
        const t = rnd(), a = rnd() * 6.2832, r = (ra + (rb - ra) * t) * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(2 * t - 1), 9)));
        p.push(ax + d.x * L * t + (u.x * Math.cos(a) + v.x * Math.sin(a) * flat) * r, ay + d.y * L * t + (u.y * Math.cos(a) + v.y * Math.sin(a) * flat) * r, az + d.z * L * t + (u.z * Math.cos(a) + v.z * Math.sin(a) * flat) * r);
      }
    };
    for (let i = 0; i < 620; i++) { const a = rnd() * 6.2832, b = Math.acos(2 * rnd() - 1); p.push(0.115 + Math.cos(b) * 0.118, 0.012 + Math.sin(b) * Math.sin(a) * 0.098, Math.sin(b) * Math.cos(a) * 0.08); }
    limb(0.20, 0, 0, 0.29, 0, 0, 0.055, 0.065, 120);
    limb(0.27, 0, 0, 0.60, 0, 0, 0.195, 0.150, 1300, 0.60);
    limb(0.58, 0, 0, 0.86, -0.01, 0, 0.150, 0.165, 800, 0.62);
    for (const k of [-1, 1]) {
      limb(0.31, 0, k * 0.20, 0.55, -0.03, k * 0.31, 0.052, 0.042, 330); limb(0.55, -0.03, k * 0.31, 0.80, -0.02, k * 0.33, 0.041, 0.028, 270); limb(0.80, -0.02, k * 0.33, 0.91, -0.01, k * 0.33, 0.032, 0.018, 90, 0.5);
      limb(0.84, -0.01, k * 0.088, 1.26, -0.03, k * 0.115, 0.082, 0.055, 560); limb(1.26, -0.03, k * 0.115, 1.66, -0.05, k * 0.125, 0.056, 0.036, 400); limb(1.66, -0.05, k * 0.125, 1.72, 0.09, k * 0.14, 0.038, 0.024, 120);
    }
    return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  }

  /** r runs 0 to 1 through the whole sequence. Water level is y = 0 in this group. */
  update(r: number, t: number, px: number) {
    this.visible = r > 0.001 && r < 1.45; if (!this.visible) return;
    const fade = 1 - phase(r, 1.02, 1.42); r = Math.min(r, 1);
    for (const m of this.solid) { m.transparent = fade < 1; m.opacity = fade; }
    (this.net.material as LineBasicMaterial).opacity = 0.5 * fade;
    const drop = phase(r, 0.02, 0.26), slide = phase(r, 0.24, 0.52), puff = phase(r, 0.50, 0.76), rise = phase(r, 0.70, 1);
    const y = MathUtils.lerp(DEEP, FLOAT, rise), sway = Math.sin(t * 0.9) * 0.008, armY = -0.10 - 0.46 * drop * (1 - rise * 0.94);
    this.arm.forEach((m, i) => m.position.set(0.40, MathUtils.lerp(0.0, armY + 0.10, i / 2), 0));
    this.bag.position.set(0.42, armY - 0.03, 0); this.bag.scale.set(1, 1, 1).multiplyScalar(1 - 0.55 * slide);
    this.person.position.set(0.70, MathUtils.lerp(-0.37, 0.055, Math.max(0, rise * 1.12 - 0.12)) + sway, 0);
    this.person.rotation.x = Math.sin(t * 0.7) * 0.04 * (1 - puff); this.person.rotation.z = -0.06 * (1 - rise);
    this.soft.uniforms.uPx.value = px; this.soft.uniforms.uA.value = phase(r, 0, 0.06) * fade;
    this.rim.visible = this.net.visible = slide > 0.005; this.tether.visible = slide > 0.005;
    const key = r + sway; if (key === this.last) return; this.last = key;

    const len = LEN * (0.06 + 0.94 * slide), half = HALF * (0.42 + 0.58 * Math.max(puff, slide * 0.45)), R = 0.012 + 0.078 * puff, sag = 0.10 * puff, a = this.a;
    // Folded, the net starts at arm depth. Sliding out, it stays level under the person.
    const at = (u: number) => {                                       // rounded rectangle, u in 0..1
      const e = 0.42, c = Math.cos(u * 6.2832), s = Math.sin(u * 6.2832);
      a.set(X0 + len / 2 + Math.sign(c) * Math.pow(Math.abs(c), e) * len / 2, y + sway, Math.sign(s) * Math.pow(Math.abs(s), e) * half); return a;
    };
    const P = this.rim.geometry.attributes.position as BufferAttribute, N = this.rim.geometry.attributes.normal as BufferAttribute, b = new Vector3(), c = new Vector3();
    for (let i = 0; i < RIM; i++) {
      // even spacing: warp the parameter so the corners don't bunch up
      const u = i / RIM; b.copy(at(u - 0.002)); c.copy(at(u + 0.002)); const tx = c.x - b.x, tz = c.z - b.z, l = Math.hypot(tx, tz) || 1; at(u);
      const rib = R * (1 - 0.10 * puff * Math.pow(Math.abs(Math.sin(i * 0.38)), 12) - (1 - puff) * 0.35 * Math.abs(Math.sin(i * 2.1)));
      for (let j = 0; j < SIDES; j++) {
        const q = (j / SIDES) * 6.2832, cs = Math.cos(q), sn = Math.sin(q), nx = (tz / l) * cs, nz = (-tx / l) * cs;
        P.setXYZ(i * SIDES + j, a.x + nx * rib, a.y + sn * rib, a.z + nz * rib); N.setXYZ(i * SIDES + j, nx, sn, nz);
      }
    }
    P.needsUpdate = N.needsUpdate = true;
    const Q = this.net.geometry.attributes.position as BufferAttribute; let k = 0; const NX = 30, NZ = 10;
    const pt = (i: number, j: number) => {
      const x = i / NX * 2 - 1, z = j / NZ * 2 - 1, lim = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x), 4.76)), 0.21);
      Q.setXYZ(k++, X0 + len / 2 + x * len / 2, y + sway - sag * (1 - x * x) * (1 - z * z) - R * 0.4, z * half * lim);
    };
    for (let i = 0; i <= NX; i++) for (let j = 0; j < NZ; j++) { pt(i, j); pt(i, j + 1); }
    for (let j = 0; j <= NZ; j++) for (let i = 0; i < NX; i++) { pt(i, j); pt(i + 1, j); }
    Q.needsUpdate = true;
    const T = this.tether.geometry.attributes.position as BufferAttribute; T.setXYZ(0, 0.42, armY - 0.02, 0); T.setXYZ(1, X0, y + sway, 0); T.needsUpdate = true;
  }
}
