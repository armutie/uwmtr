// One sky function is shared by the dome and by the water, so reflections always match.
export const skyGLSL = /* glsl */ `
uniform vec3 uTop, uMid, uHorizon, uGlow, uShore, uVoidA, uVoidB;
uniform float uLights, uLake, uTime;

float hash(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise1(float x){ float i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(hash(i), hash(i+1.), f); }
float noise2(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(hash2(i), hash2(i+vec2(1,0)), f.x), mix(hash2(i+vec2(0,1)), hash2(i+vec2(1,1)), f.x), f.y);
}

vec3 lakeSky(vec3 d, float shoreSoft){
  float h = max(d.y, 0.);
  vec3 c = mix(uHorizon, uMid, smoothstep(0., .20, h));
  c = mix(c, uTop, smoothstep(.12, .75, h));
  vec2 az = normalize(d.xz + 1e-5);
  float sun = max(dot(az, normalize(vec2(-.82, -.57))), 0.);
  c += uGlow * pow(sun, 5.) * exp(-h * 8.);
  float a = atan(az.y, az.x);
  // far shoreline: trees, with a few lit windows
  float top = .010 + .016 * noise1(a * 9.) + .007 * noise1(a * 46.) + .003 * noise1(a * 170.);
  float shore = 1. - smoothstep(top - shoreSoft, top + shoreSoft, h);
  c = mix(c, uShore, shore * .92);
  float cell = a * 150., id = floor(cell);
  float on = step(.90, hash(id)) * smoothstep(.35, .7, noise1(a * 5. + 3.));
  float ly = .003 + .010 * hash(id + 9.);
  float dotL = exp(-pow((fract(cell) - .5) * 4.2, 2.)) * exp(-pow((h - ly) / (.0016 + shoreSoft * .9), 2.));
  c += vec3(1., .72, .42) * dotL * on * uLights;
  return c;
}
vec3 voidSky(vec3 d){ return mix(uVoidB, uVoidA, smoothstep(-.7, .55, d.y)); }
`;

export const skyVert = /* glsl */ `
varying vec3 vDir;
void main(){ vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }`;

export const skyFrag = /* glsl */ `
varying vec3 vDir;
${skyGLSL}
void main(){
  vec3 d = normalize(vDir);
  vec3 c = mix(voidSky(d), lakeSky(d, .0012), uLake);
  c += (hash2(gl_FragCoord.xy) - .5) / 180.;
  gl_FragColor = vec4(c, 1.);
}`;

export const waveGLSL = /* glsl */ `
float swell(vec2 p, float t){
  return .50 * sin(p.x * .85 + t * .70)
       + .34 * sin(p.y * 1.25 - t * .85 + p.x * .35)
       + .20 * sin((p.x + p.y) * 2.1 + t * 1.25)
       + .10 * sin((p.x * 1.4 - p.y) * 3.7 - t * 1.6);
}`;

export const waterVert = /* glsl */ `
varying vec3 vW; varying vec4 vClip;
void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vClip = projectionMatrix * viewMatrix * w; gl_Position = vClip; }`;

export const waterFrag = /* glsl */ `
varying vec3 vW; varying vec4 vClip;
uniform vec3 uDeep; uniform vec3 uBoat; uniform float uHeading, uWake, uWave;
uniform sampler2D tMirror;
${skyGLSL}
float ripple(vec2 p){
  float t = uTime;
  mat2 m = mat2(.80, .60, -.60, .80); vec2 a = p * vec2(1., 1.35);
  return noise2(a * 1.3 + vec2(t * .20, t * .11)) * .50 + noise2(m * a * 2.9 - vec2(t * .26, t * .19)) * .22 + noise2(m * m * a * 6.7 + t * .4) * .075;
}
float wake(vec2 p){
  vec2 q = p - uBoat.xz; float c = cos(uHeading), s = sin(uHeading);
  float d = -(q.x * c - q.y * s) + .35, l = abs(q.x * s + q.y * c);
  if (d < 0.) return 0.;
  float arm = exp(-pow((l - .20 - .34 * d) / (.10 + .06 * d), 2.));
  float mid = exp(-pow(l / (.22 + .05 * d), 2.)) * .35;
  return (arm * sin(d * 17. + l * 9. - uTime * 5.) + mid * sin(d * 23. - uTime * 7.)) * exp(-d * .42) * smoothstep(0., .5, d);
}
float field(vec2 p){ return ripple(p) * uWave + wake(p) * uWake * .16; }
void main(){
  vec3 V = vW - cameraPosition; float dist = length(V); V /= dist;
  float e = .02 + dist * .004;
  float f0 = field(vW.xz);
  vec2 g = vec2(field(vW.xz + vec2(e, 0.)) - f0, field(vW.xz + vec2(0., e)) - f0) / e;
  g *= .085 / (1. + dist * .13);
  vec3 N = normalize(vec3(-g.x, 1., -g.y));
  float fres = .03 + .97 * pow(1. - max(dot(-V, N), 0.), 4.2);
  vec3 R = reflect(V, N); R.y = abs(R.y);
  vec3 refl = lakeSky(normalize(R), .004 + .05 * length(g));
  vec3 c = mix(uDeep, refl, clamp(fres, 0., 1.));
  vec2 uv = vClip.xy / vClip.w * .5 + .5;
  vec4 m = texture2D(tMirror, uv + vec2(g.x * .22, g.y * .30));
  vec3 mc = pow(m.rgb, vec3(1. / 2.2));
  c = mix(c, mc * .85, m.a * clamp(fres * 1.1 + .22, 0., .8));
  c = mix(c, uHorizon * .55 + refl * .45, smoothstep(25., 110., dist) * .6);
  c = mix(voidSky(V), c, uLake);
  c += (hash2(gl_FragCoord.xy) - .5) / 180.;
  gl_FragColor = vec4(c, 1.);
}`;

// The dot field. It is water, then an engineering grid, then a LiDAR return.
export const dotsVert = /* glsl */ `
uniform float uTime, uAmp, uPx, uScan, uDots, uFar, uFloor, uSpacing, uJitter;
uniform vec3 uBoat; uniform float uHeading;
varying float vA; varying float vHit; varying float vMajor;
${waveGLSL}
void main(){
  vec3 p = position;
  vec2 cell = floor(position.xz / uSpacing + .5) + floor(uBoat.xz / uSpacing);
  p.xz = (cell + (vec2(fract(sin(dot(cell, vec2(12.99, 78.23))) * 43758.5), fract(sin(dot(cell, vec2(39.35, 11.13))) * 24634.6)) - .5) * .9 * uJitter) * uSpacing;
  float s = swell(p.xz, uTime);
  p.y = uFloor + (s * .5 + .62) * uAmp;
  vec4 mv = viewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  vec2 q = p.xz - uBoat.xz; float r = length(q);
  float dist = -mv.z;
  // forward-facing LiDAR: 140 degree fan, pulse travelling out from the bow
  float ang = atan(-q.y, q.x) - uHeading; ang = abs(mod(ang + 3.14159, 6.28318) - 3.14159);
  float fan = 1. - smoothstep(1.16, 1.24, ang);
  float front = mod(uTime * 3.4, 15.);
  float age = mod(front - r + 15., 15.);
  vHit = fan * exp(-age * .62) * smoothstep(13., 7., r) * step(.55, r) * uScan;
  vec2 k = abs(fract(p.xz / (uSpacing * 5.) + .5) - .5);
  vMajor = step(max(k.x, k.y), .02);
  float crest = smoothstep(-.6, .9, s);
  vA = uDots * mix(.30, .30 + .55 * crest, min(uAmp * 12., 1.)) * smoothstep(uFar, uFar * .25, r) * smoothstep(.15, .8, dist);
  vA += vHit * .9;
  gl_PointSize = clamp(uPx * (.0125 + .010 * vHit + .006 * vMajor * (1. - min(uAmp * 12., 1.))) / dist, 1.1, 7. * uPx / 900.);
  if (vA < .004) gl_Position = vec4(2., 2., 2., 1.);
}`;

export const dotsFrag = /* glsl */ `
uniform vec3 uDotColor, uHitColor; varying float vA; varying float vHit; varying float vMajor;
void main(){
  float d = length(gl_PointCoord - .5);
  float a = smoothstep(.5, .32, d) * min(vA, 1.);
  gl_FragColor = vec4(mix(uDotColor, uHitColor, clamp(vHit * 1.25, 0., 1.)), a);
}`;

// Things the LiDAR finds: they exist only where a pulse has just landed.
export const cloudVert = /* glsl */ `
attribute float aKind; uniform float uTime, uPx, uScan; uniform vec3 uBoat;
varying float vA; varying float vKind;
void main(){
  vec3 p = position; vec4 mv = viewMatrix * modelMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * mv;
  float r = length(p.xz - uBoat.xz);
  float age = mod(mod(uTime * 3.4, 15.) - r + 15., 15.);
  vA = uScan * (.34 + .66 * exp(-age * .5)); vKind = aKind;
  gl_PointSize = clamp(uPx * .022 / -mv.z, 1.4, 9. * uPx / 900.);
}`;
export const cloudFrag = /* glsl */ `
uniform vec3 uA, uB; varying float vA; varying float vKind;
void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(mix(uA, uB, vKind), smoothstep(.5, .3, d) * vA); }`;

export const pathVert = /* glsl */ `
attribute float aU; uniform float uPx, uPath, uTravel; varying float vA;
void main(){
  vec4 mv = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv;
  vA = (1. - smoothstep(uPath - .02, uPath, aU)) * mix(.22, 1., step(uTravel, aU));
  gl_PointSize = clamp(uPx * .040 / -mv.z, 2.2, 10. * uPx / 900.);
}`;
export const pathFrag = /* glsl */ `
uniform vec3 uColor; varying float vA;
void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(uColor, smoothstep(.5, .36, d) * vA); }`;
