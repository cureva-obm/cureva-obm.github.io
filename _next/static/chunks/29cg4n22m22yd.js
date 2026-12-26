(globalThis.TURBOPACK||(globalThis.TURBOPACK=[])).push(["object"==typeof document?document.currentScript:void 0,56262,a=>{"use strict";var b=a.i(43476),c=a.i(75056),d=a.i(98903),e=a.i(38408),f=a.i(71645),g=a.i(90072),h=a.i(38569);let i=`
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`,j=`
precision highp float;
precision highp int;

uniform vec2 uRes;
uniform float uTime;
uniform float uW[7];
uniform mat3 uR[7];
uniform vec2 uCenter;
uniform float uZoom;
uniform float uLiquid;
uniform vec3 uTouch;      // xy on the object plane, z strength
uniform float uBound;
uniform mat3 uBoxR;       // tight box around a settled shape
uniform vec3 uBoxC;
uniform vec3 uBoxH;
uniform vec3 uPlace;       // x of the three plinths
uniform vec3 uStand;       // 1 standing, 0 melted back into the pool
uniform float uEnv;
uniform float uLight;
uniform int uSteps;
uniform int uBounce;
uniform float uFloor;
uniform sampler2D uScreen;

out vec4 outColor;

const float FOCAL = 3.4;
const float EYE = 6.0;
float pixel = 0.002;     // size of one pixel at the object, set in main

mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float smin(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}
float box(vec3 p, vec3 b, float r) {
  vec3 q = abs(p) - b + r;
  return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r;
}
float cyl(vec3 p, float h, float rad, float r) {
  vec2 d = vec2(length(p.xz) - rad + r, abs(p.y) - h + r);
  return min(max(d.x, d.y), 0.0) + length(max(d, 0.0)) - r;
}
float extrude(float d2, float z, float h, float r) {
  vec2 w = vec2(d2 + r, abs(z) - h + r);
  return min(max(w.x, w.y), 0.0) + length(max(w, 0.0)) - r;
}
float flow(vec3 p) {
  float t = uTime * 0.7;
  vec3 q = p * 2.1 + vec3(0.0, t, t * 0.6);
  q += 0.7 * sin(q.yzx * 1.3 + t);
  return (sin(q.x) * sin(q.y) + sin(q.y * 0.9) * sin(q.z) + sin(q.z * 1.1) * sin(q.x)) * 0.5;
}

/* 0. Living sculpture: a band of varying thickness that turns inside out around a loop. */
float sculpture(vec3 p) {
  float t = uTime * 0.22;
  p += 0.17 * sin(p.yzx * 2.0 + vec3(t, t * 1.3, t * 0.8));
  p += 0.05 * sin(p.zxy * 4.3 - vec3(t * 1.7, t, t * 1.4));
  float a = atan(p.y, p.x);
  vec2 q = vec2(length(p.xy) - 0.80, p.z);
  q = rot(a * 1.5 + t * 1.6) * q;
  float w = 0.43 + 0.13 * sin(a * 2.0 + t * 1.2);
  float h = 0.10 + 0.05 * sin(a * 3.0 - t);
  vec2 e = abs(q) - vec2(w, h) + 0.09;
  float band = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - 0.09;
  float core = length(p - vec3(0.10 * sin(t * 1.9), 0.12 * cos(t * 1.3), 0.0)) - 0.25;
  return smin(band, core, 0.34) * 0.62;
}

/* 1. Laptop. The hinge line is the x axis at y = -0.55, z = -0.42. */
const vec3 HINGE = vec3(0.0, -0.55, -0.42);
const float LID = 0.24;
vec3 lidSpace(vec3 p) { p -= HINGE; p.yz = rot(-LID) * p.yz; return p; }
float laptop(vec3 p) {
  float base = box(p - vec3(0.0, -0.60, 0.22), vec3(1.04, 0.036, 0.66), 0.034);
  vec3 q = lidSpace(p);
  float lid = box(q - vec3(0.0, 0.66, 0.0), vec3(1.04, 0.655, 0.026), 0.024);
  return smin(base, lid, 0.03);
}

/* 2. Twisted fluted form. Its own parameters double as the polygon grid. */
const float TWIST = 1.15;
float fluteRadius(float ang, float v) {
  float s = sin(v);
  float lobe = cos(ang * 6.0);
  float waist = 0.90 + 0.20 * cos(v * 2.0) + 0.05 * cos(v * 4.0);
  return waist + 0.15 * lobe * s * s;
}
vec2 fluteParam(vec3 p) {
  float r = length(p) + 1e-4;
  return vec2(atan(p.z, p.x) + TWIST * p.y, acos(clamp(p.y / r, -1.0, 1.0)));
}
float flute(vec3 p) {
  vec2 k = fluteParam(p);
  return (length(p) - fluteRadius(k.x, k.y)) * 0.55;
}
vec3 flutePoint(vec2 k) {
  float r = fluteRadius(k.x, k.y);
  float y = r * cos(k.y);
  float a = k.x - TWIST * y;
  return vec3(r * sin(k.y) * cos(a), y, r * sin(k.y) * sin(a));
}

/* 3. Processor with fanned-out traces, folded into one quarter. */
const float PITCH = 0.105;
vec2 laneSpace(vec3 p) {
  vec2 q = abs(p.x) > abs(p.z) ? p.xz : vec2(p.z, -p.x);
  q.y *= sign(q.x);
  q.x = abs(q.x);
  return q;
}
float fan(float x) { return 1.0 + 0.95 * clamp((x - 0.86) / 0.34, 0.0, 1.0); }
float laneEnd(float n) { return 1.30 + 0.17 * sin(n * 2.4 + 0.6) + 0.10 * cos(n * 4.1); }
float chip(vec3 p) {
  float body = box(p, vec3(0.64, 0.070, 0.64), 0.03);
  float die = box(p - vec3(0.0, 0.082, 0.0), vec3(0.40, 0.034, 0.40), 0.022);
  float d = smin(body, die, 0.02);
  vec2 q = laneSpace(p);
  float f = fan(q.x);
  float n = clamp(round(q.y / f / PITCH), -4.0, 4.0);
  float lz = (q.y / f - n * PITCH) * f;
  float pin = box(vec3(q.x - 0.70, p.y + 0.015, lz), vec3(0.09, 0.026, 0.030), 0.012);
  float end = laneEnd(n);
  float seg = length(vec3(q.x - clamp(q.x, 0.74, end), p.y + 0.045, lz)) - 0.0145;
  float pad = length(vec3(q.x - end, (p.y + 0.045) * 1.3, lz)) - 0.036;
  float lane = smin(smin(pin, seg, 0.03), pad, 0.03);
  // Never step past the neighbouring trace or over the fold between two quarters.
  float room = PITCH * f - abs(lz) - 0.04;
  float fold = max(q.x - abs(q.y), 0.0) * 0.7071 + 0.012;
  float away = max(abs(p.y + 0.045) - 0.045, 0.60 - q.x);
  // The floor stays above the hit distance, otherwise the fold itself becomes visible.
  return min(d, min(lane * 0.72, max(max(min(room, fold), away), max(0.008, pixel * 1.6))));
}

/* Brand symbol. Same geometry as components/Logo.tsx, in units of 52 per half size. */
float vee(vec2 p) {
  p.x = abs(p.x);
  float y = 42.0 / 52.0 - p.y;
  float outer = (p.x - 46.0 / 52.0) * 0.9191 + y * 0.3939;
  vec2 q = vec2(p.x, 34.5 / 52.0 - y);
  float along = dot(q, vec2(0.3939, 0.9191));
  float open = along > 0.0 ? q.x * 0.9191 - q.y * 0.3939 : length(q);
  float d = max(outer, 14.0 / 52.0 - open);
  return max(d, abs(p.y) - 42.0 / 52.0);
}
const vec3 DROP = vec3(0.0, 7.5 / 52.0, 0.0);
float symbolV(vec3 p) {
  vec3 q = p + 0.010 * sin(p.yzx * 3.0 + uTime * vec3(0.4, 0.6, 0.5));
  float v = extrude(vee(q.xy), q.z, 0.14, 0.045) * 0.95;
  float drop = length(p - DROP - vec3(0.0, 0.025 * sin(uTime * 0.9), 0.0)) - 0.173;
  return min(v, drop);
}
float letterV(vec3 p) {
  vec3 q = p + 0.018 * sin(p.yzx * 3.4 + uTime * vec3(0.5, 0.7, 0.6));
  return extrude(vee(q.xy), q.z, 0.36, 0.125) * 0.9;
}

/* 4. Metal that ran across the floor and stood up as three plinths with exhibits. */
float museum(vec3 p) {
  float a = atan(p.z, p.x);
  float edge = 1.78 + 0.10 * sin(a * 3.0 + uTime * 0.25) + 0.07 * sin(a * 5.0 - uTime * 0.2);
  edge *= mix(0.60, 1.0, clamp((uStand.x + uStand.y + uStand.z - 1.0) * 0.5, 0.0, 1.0));
  // The squeeze and the wavy shore stretch the distance up to about 1.9 times, so take it back.
  vec2 f = vec2((length(p.xz * vec2(1.0, 1.55)) - edge) * 0.55, abs(p.y + 0.82) - 0.018);
  float pool = (min(max(f.x, f.y), 0.0) + length(max(f, 0.0)) - 0.02) * 0.95;
  float d = pool;
  vec3 s = uStand;
  if (s.x > 0.02) d = smin(d, cyl(p - vec3(uPlace.x, -0.82 + 0.20 * s.x, 0.05), 0.20 * s.x, 0.27 * s.x, 0.03 * s.x), 0.22 * s.x);
  if (s.y > 0.02) d = smin(d, cyl(p - vec3(uPlace.y, -0.82 + 0.30 * s.y, -0.10), 0.30 * s.y, 0.30 * s.y, 0.03 * s.y), 0.22 * s.y);
  if (s.z > 0.02) d = smin(d, cyl(p - vec3(uPlace.z, -0.82 + 0.20 * s.z, 0.05), 0.20 * s.z, 0.27 * s.z, 0.03 * s.z), 0.22 * s.z);
  s = max(s, 0.02);

  vec3 r1 = (p - vec3(uPlace.x, 0.0, 0.05)) / s.x;
  r1.xz = rot(uTime * 0.25) * r1.xz;
  float ring = length(vec2(length(r1.xy) - 0.19, r1.z)) - 0.055;
  vec3 r2 = (p - vec3(uPlace.z, -0.02, 0.05)) / s.z;
  r2.xz = rot(-uTime * 0.2 + 0.6) * r2.xz;
  r2.y = r2.y - 0.115 * clamp(round(r2.y / 0.115), -1.0, 1.0);
  float slabs = box(r2, vec3(0.19, 0.030, 0.19), 0.02);
  vec3 r3 = (p - vec3(uPlace.y, 0.20, -0.10)) / s.y;
  r3.xz = rot(sin(uTime * 0.3) * 0.5) * r3.xz;
  float mark = extrude(vee(r3.xy / 0.33) * 0.33, r3.z, 0.055, 0.015);
  mark = min(mark, length(r3 - DROP * 0.33) - 0.057);
  // A melted exhibit leaves nothing behind.
  vec3 gone = step(uStand, vec3(0.02)) * 9.0;
  return min(d, min(mark * s.y + gone.y, min(ring * s.x + gone.x, slabs * s.z + gone.z)));
}

float map(vec3 p) {
  float d = 0.0;
  if (uW[0] > 0.002) d += uW[0] * sculpture(uR[0] * p);
  if (uW[1] > 0.002) d += uW[1] * laptop(uR[1] * p);
  if (uW[2] > 0.002) d += uW[2] * flute(uR[2] * p);
  if (uW[3] > 0.002) d += uW[3] * chip(uR[3] * p);
  if (uW[4] > 0.002) d += uW[4] * museum(uR[4] * p);
  if (uW[5] > 0.002) d += uW[5] * symbolV(uR[5] * p);
  if (uW[6] > 0.002) d += uW[6] * letterV(uR[6] * p);
  if (uLiquid > 0.004) {
    float blob = length(p * vec3(0.92, 1.05, 1.0)) - 0.80;
    d = mix(d, blob, uLiquid * 0.55) + flow(p) * 0.085 * uLiquid;
  }
  if (uTouch.z > 0.003) {
    vec2 m = p.xy - uTouch.xy;
    float reach = exp(-dot(m, m) * 5.0) * smoothstep(-0.6, 0.6, p.z);
    d -= uTouch.z * reach * (0.075 + 0.02 * sin(length(m) * 18.0 - uTime * 5.0));
  }
  return d;
}

// One call site inside a loop: the compiler inlines the whole map only once.
vec3 normalAt(vec3 p, float e) {
  vec3 n = vec3(0.0);
  for (int i = min(uSteps, 0); i < 4; i++) {
    vec3 k = 0.5773 * (2.0 * vec3(float(((i + 3) >> 1) & 1), float((i >> 1) & 1), float(i & 1)) - 1.0);
    n += k * map(p + k * e);
  }
  return normalize(n);
}

vec2 bound(vec3 ro, vec3 rd) {
  float b = dot(ro, rd), c = dot(ro, ro) - uBound * uBound, h = b * b - c;
  if (h < 0.0) return vec2(1.0, -1.0);
  h = sqrt(h);
  vec3 o = uBoxR * ro - uBoxC, d = uBoxR * rd;
  vec3 m = 1.0 / (d + vec3(1e-6)), n = m * o, k = abs(m) * uBoxH;
  vec3 t1 = -n - k, t2 = -n + k;
  float near = max(-b - h, max(max(t1.x, t1.y), t1.z));
  float far = min(-b + h, min(min(t2.x, t2.y), t2.z));
  return near > far ? vec2(1.0, -1.0) : vec2(near, far);
}

/* Photo studio: softboxes in a dark room. This is what the chrome reflects. */
float softbox(vec3 d, vec3 c, vec3 up, vec2 s, float blur) {
  float k = dot(d, c);
  if (k <= 0.0) return 0.0;
  vec3 r = normalize(cross(up, c));
  vec3 u = cross(c, r);
  vec2 q = abs(vec2(dot(d, r), dot(d, u)) / k) - s;
  float e = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  return smoothstep(blur, -blur, e);
}
vec3 studio(vec3 d) {
  d.xz = rot(uEnv) * d.xz;
  vec3 c = mix(vec3(0.004, 0.0045, 0.006), vec3(0.085, 0.094, 0.11), smoothstep(-0.25, 0.95, d.y));
  c += vec3(0.15, 0.168, 0.20) * exp(-(d.y - 0.03) * (d.y - 0.03) * 49.0);
  float top = softbox(d, normalize(vec3(-0.15, 1.0, 0.32)), vec3(0.0, 0.0, 1.0), vec2(1.05, 0.34), 0.12);
  c += vec3(1.0, 1.0, 1.02) * top * mix(0.22, 1.9, smoothstep(-0.85, 0.75, d.x - d.z * 0.5));
  float left = softbox(d, normalize(vec3(-1.0, 0.22, 0.42)), vec3(0.0, 1.0, 0.0), vec2(0.17, 1.15), 0.05);
  c += vec3(0.92, 0.96, 1.0) * 2.0 * left;
  float right = softbox(d, normalize(vec3(1.0, 0.05, 0.10)), vec3(0.0, 1.0, 0.0), vec2(0.42, 0.95), 0.32);
  c += vec3(0.60, 0.68, 0.78) * 0.85 * right;
  // Wide window behind the viewer: gives flat faces a diagonal sweep instead of plain grey.
  float sweep = dot(d, normalize(vec3(0.62, 0.55, 0.0)));
  float window = smoothstep(0.02, 0.20, sweep) * smoothstep(0.62, 0.30, sweep) * smoothstep(0.35, 0.8, d.z);
  c += vec3(0.70, 0.75, 0.82) * 0.80 * window;
  float front = softbox(d, normalize(vec3(-0.36, 0.20, 1.0)), vec3(0.25, 1.0, 0.0), vec2(0.035, 0.75), 0.03);
  c += vec3(1.0) * 0.9 * front;
  float rim = softbox(d, normalize(vec3(0.55, -0.12, -1.0)), vec3(0.0, 1.0, 0.0), vec2(0.30, 0.55), 0.22);
  c += vec3(1.15, 0.78, 0.34) * rim;
  float under = softbox(d, normalize(vec3(-0.3, -1.0, 0.25)), vec3(0.0, 0.0, 1.0), vec2(0.7, 0.10), 0.10);
  c += vec3(0.72, 0.52, 0.26) * 0.32 * under;
  return c;
}

float march(vec3 ro, vec3 rd, float t, float far, int steps, float px, out float cover) {
  float best = 1e3;
  cover = 0.0;
  for (int i = 0; i < 120; i++) {
    if (i >= steps || t > far) break;
    float d = map(ro + rd * t);
    float cone = px * t;
    if (d < cone * 0.5) { cover = 1.0; return t; }
    best = min(best, d / cone);
    t += d * 0.95;
  }
  cover = clamp(1.0 - best, 0.0, 1.0);
  return -1.0;
}

float edgeLine(vec3 p, vec3 a, vec3 b, float w) {
  vec3 ab = b - a, ap = p - a;
  float d = length(ap - ab * clamp(dot(ap, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0));
  return smoothstep(w, w * 0.35, d);
}

/* The drop inside the brand symbol is a lamp: the one warm thing in a black and silver house. */
const vec3 LAMP_CORE = vec3(1.0, 0.90, 0.66);
const vec3 LAMP_RIM = vec3(1.0, 0.70, 0.27);
float lampAt(vec3 p) { return uW[5] > 0.6 && length(uR[5] * p - DROP) < 0.205 ? smoothstep(0.6, 0.98, uW[5]) : 0.0; }
vec3 lampGlow(float facing) { return mix(LAMP_RIM * 0.95, LAMP_CORE * 2.6, facing * facing); }
/* Light in the air around the lamp, for the ray that leaves the eye. */
vec3 lampAir(vec3 ro, vec3 rd) {
  if (uW[5] < 0.6) return vec3(0.0);
  vec3 c = transpose(uR[5]) * DROP - ro;
  float d = length(c - rd * dot(c, rd));
  return LAMP_RIM * smoothstep(0.6, 0.98, uW[5]) * (0.17 * exp(-d * 5.0) + 0.16 * exp(-d * d * 26.0));
}

/* What each shape adds to plain chrome: grid, screen, keyboard, signals in the traces. */
void surface(vec3 p, float px, inout vec3 n, inout vec3 base, inout vec3 glow, inout float metal) {
  if (uW[2] > 0.6) {
    float on = smoothstep(0.6, 0.97, uW[2]);
    vec3 q = uR[2] * p;
    // The cut travels slowly, so the grid keeps opening on a different part of the surface.
    float cut = dot(p, normalize(vec3(0.9, 0.35, 0.25))) - 0.10 - 0.22 * sin(uTime * 0.35);
    float open = smoothstep(0.0, 0.015, cut - (1.0 - on) * 1.6);
    if (open > 0.0) {
      vec2 cells = vec2(36.0, 20.0);
      vec2 k = fluteParam(q) * cells / vec2(6.28318, 3.14159);
      vec2 id = floor(k), f = k - id;
      vec2 s = vec2(6.28318, 3.14159) / cells;
      vec3 a = flutePoint(id * s), b = flutePoint((id + vec2(1.0, 1.0)) * s);
      vec3 c = f.x > f.y ? flutePoint((id + vec2(1.0, 0.0)) * s) : flutePoint((id + vec2(0.0, 1.0)) * s);
      vec3 face = normalize(cross(b - a, c - a));
      face *= sign(dot(face, q));
      float w = max(0.0068, px * 9.0);
      float line = max(edgeLine(q, a, b, w), max(edgeLine(q, a, c, w), edgeLine(q, b, c, w)));
      n = normalize(mix(n, transpose(uR[2]) * face, open));
      base = mix(base, vec3(0.30, 0.33, 0.38), open);
      glow += open * line * vec3(1.0, 0.80, 0.46) * 0.95;
      glow += exp(-abs(cut - (1.0 - on) * 1.6) * 55.0) * vec3(1.0, 0.76, 0.40) * 0.35 * on;
    }
  }
  if (uW[1] > 0.55) {
    float on = smoothstep(0.55, 0.98, uW[1]);
    vec3 q = uR[1] * p;
    vec3 l = lidSpace(q) - vec3(0.0, 0.66, 0.0);
    vec2 half2 = vec2(0.985, 0.605);
    vec2 e = abs(l.xy) - half2;
    if (l.z > 0.012 && max(e.x, e.y) < 0.02 && l.y > -0.64) {
      float inside = smoothstep(0.004, -0.004, max(e.x, e.y));
      vec3 ui = texture(uScreen, l.xy / half2 * 0.5 + 0.5).rgb;
      metal = mix(1.0, 0.03, on);
      glow += ui * ui * inside * on * 1.05;
    } else if (q.y > -0.572 && q.y < -0.555 && q.z < 0.40 && q.z > -0.32 && abs(q.x) < 0.92) {
      vec2 g = vec2(q.x / 0.1315, (q.z + 0.32) / 0.120);
      vec2 cell = abs(fract(g) - 0.5);
      float key = smoothstep(0.44, 0.40, max(cell.x, cell.y));
      base = mix(base, mix(vec3(0.10), vec3(0.035, 0.038, 0.045), key), on);
    } else if (q.y > -0.572 && q.y < -0.555) {
      vec2 t = abs(vec2(q.x, q.z - 0.62)) - vec2(0.30, 0.16);
      base = mix(base, vec3(max(t.x, t.y) < 0.0 ? 0.50 : 0.72), on);
    }
  }

  float lamp = lampAt(p);
  if (lamp > 0.0) {
    metal = mix(1.0, 0.06, lamp);
    glow += lamp * lampGlow(clamp(n.z, 0.0, 1.0));
  }

  if (uW[3] > 0.6) {
    float on = smoothstep(0.6, 0.98, uW[3]);
    vec3 q = uR[3] * p;
    vec2 l = laneSpace(q);
    if (l.x > 0.80) {
      float id = clamp(round(l.y / fan(l.x) / PITCH), -4.0, 4.0);
      float side = floor((atan(q.z, q.x) + 0.7854) / 1.5708);
      float phase = fract(l.x * 0.55 - uTime * 0.22 + fract(sin(id * 12.9 + side * 7.7) * 43.7));
      float pulse = smoothstep(0.80, 0.98, phase) * smoothstep(1.0, 0.98, phase);
      glow += on * vec3(1.0, 0.74, 0.36) * (0.10 + pulse * 2.6) * smoothstep(-0.2, 0.8, n.y + 0.5);
    }
    vec2 d = abs(q.xz);
    if (q.y > 0.112 && max(d.x, d.y) < 0.37) {
      float mark = vee(vec2(q.x, -q.z) / 0.22);
      base *= mix(1.0, mark < 0.0 ? 0.12 : 0.85, on);
    } else if (max(d.x, d.y) < 0.645) base *= mix(1.0, 0.13, on);
  }
}

float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - uRes) / uRes.y;
  // A lamp behind the metal lights the wall, so that its dark sides have an outline.
  float reach = length((uv - uCenter) * vec2(0.74, 0.86));
  float halo = smoothstep(1.35, 0.0, reach);
  halo = 0.42 * halo * halo + exp(-reach * reach * 4.2);
  uv = (uv - uCenter) / uZoom;
  float px = 1.0 / (uRes.y * 0.5 * uZoom * FOCAL);
  pixel = px * EYE;

  vec3 ro = vec3(0.0, 0.0, EYE);
  vec3 rd = normalize(vec3(uv, -FOCAL));
  vec3 color = vec3(0.0), through = vec3(1.0);
  float hits = 0.0, edge = 0.0, level = -1.32;
  bool stone = false;

  // One path: eye, then (sometimes) the stone floor, then the metal, then its reflection in itself.
  for (int leg = 0; leg < 4; leg++) {
    vec2 b = bound(ro, rd);
    float t = -1.0, cover = 0.0;
    int steps = hits > 0.0 ? uBounce : stone ? uSteps / 2 : uSteps;
    if (b.y > 0.0 && steps > 0) t = march(ro, rd, max(b.x, hits > 0.0 ? 0.02 : 0.0), b.y, steps, hits > 0.0 ? 0.004 : px, cover);

    if (t < 0.0) {
      if (hits > 0.0) { color += through * studio(rd); break; }
      if (cover > 0.0 && !stone) {
        // Silhouette: a dim grazing reflection hides the staircase.
        edge = cover * 0.6;
        color += through * edge * studio(reflect(rd, normalize(vec3(uv, 0.35)))) * 0.45;
        through *= 1.0 - edge;
      }
      if (!stone) color += through * vec3(0.145, 0.106, 0.043) * halo;
      if (stone || uFloor < 0.01 || rd.y > -0.01) break;
      // Black stone: only the reflection is visible, and it dies out quickly.
      ro += rd * (level - ro.y) / rd.y;
      float fade = exp(-dot(ro.xz, ro.xz) * 0.42) * uFloor;
      if (fade < 0.02) break;
      color += through * vec3(0.013, 0.0155, 0.02) * fade;
      through *= 0.30 * fade;
      rd.y = -rd.y;
      stone = true;
      continue;
    }

    vec3 p = ro + rd * t;
    vec3 n = normalAt(p, hits > 0.0 ? 0.004 : max(0.0018, px * 9.0));
    vec3 base = vec3(1.0), glow = vec3(0.0);
    float metal = 1.0;
    if (hits < 0.5) surface(p, px, n, base, glow, metal);
    else glow += lampAt(p) * LAMP_CORE * 1.6;
    if (stone) through *= exp(-(p.y - level) * 1.7);

    float ndv = clamp(dot(n, -rd), 0.0, 1.0);
    vec3 fresnel = mix(vec3(0.74, 0.775, 0.81), vec3(1.0), pow(1.0 - ndv, 5.0));
    color += through * glow;
    through *= fresnel * base * metal;
    if (hits < 0.5) {
      float ao = 0.35;
      for (int i = min(uSteps, 0); i < 2; i++) {
        float h = i == 0 ? 0.10 : 0.28;
        ao += map(p + n * h) / h * (i == 0 ? 0.45 : 0.30);
      }
      through *= mix(0.35, 1.0, clamp(ao, 0.0, 1.0));
    }
    rd = reflect(rd, n);
    ro = p + n * 0.02;
    hits += 1.0;
    if (hits > 1.5) { color += through * studio(rd); break; }
  }

  color += lampAir(vec3(0.0, 0.0, EYE), normalize(vec3(uv, -FOCAL)));
  color *= uLight;
  color = (color * (2.51 * color + 0.03)) / (color * (2.43 * color + 0.59) + 0.14);
  color = pow(clamp(color, 0.0, 1.0), vec3(1.0 / 2.2));
  color += (grain(gl_FragCoord.xy + fract(uTime)) - 0.5) / 255.0;
  outColor = vec4(color, 1.0);
}
`,k=`
precision highp float;
uniform sampler2D uImage;
uniform vec2 uTexel;
uniform vec2 uView;
uniform float uFade;
out vec4 outColor;

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

void main() {
  vec2 uv = gl_FragCoord.xy / uView;
  vec3 m = texture(uImage, uv).rgb;
  float nw = luma(texture(uImage, uv + vec2(-1.0, 1.0) * uTexel).rgb);
  float ne = luma(texture(uImage, uv + vec2(1.0, 1.0) * uTexel).rgb);
  float sw = luma(texture(uImage, uv + vec2(-1.0, -1.0) * uTexel).rgb);
  float se = luma(texture(uImage, uv + vec2(1.0, -1.0) * uTexel).rgb);
  float lm = luma(m);
  float lo = min(lm, min(min(nw, ne), min(sw, se)));
  float hi = max(lm, max(max(nw, ne), max(sw, se)));
  vec3 c = m;
  if (hi - lo > 0.06) {
    vec2 dir = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
    float red = max((nw + ne + sw + se) * 0.03125, 0.0078);
    dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), -6.0, 6.0) * uTexel;
    vec3 a = 0.5 * (texture(uImage, uv - dir / 6.0).rgb + texture(uImage, uv + dir / 6.0).rgb);
    vec3 b = a * 0.5 + 0.25 * (texture(uImage, uv - dir * 0.5).rgb + texture(uImage, uv + dir * 0.5).rgb);
    float lb = luma(b);
    c = lb < lo || lb > hi ? a : b;
  }
  outColor = vec4(max(c * uFade, vec3(5.0 / 255.0)), 1.0);
}
`,l={high:{pixels:15e5,steps:96,bounce:26,floor:1},medium:{pixels:72e4,steps:76,bounce:14,floor:0},low:{pixels:3e5,steps:60,bounce:0,floor:0}},m=[{x:.25,y:-.35,sway:.25,spin:.09,follow:.5,bound:1.7,center:[0,0,0],half:[1.62,1.62,.98]},{x:.2,y:-.5,sway:.1,spin:0,follow:.4,bound:1.7,center:[0,.045,.075],half:[1.08,.72,.84]},{x:.18,y:0,sway:.06,spin:.16,follow:.4,bound:1.3,center:[0,0,0],half:[1.3,1.3,1.3]},{x:.82,y:.62,sway:.12,spin:0,follow:.35,bound:1.98,center:[0,.01,0],half:[1.72,.14,1.72]},{x:.3,y:0,sway:.08,spin:0,follow:.25,bound:2.25,center:[0,-.17,0],half:[2,.72,1.3]},{x:.04,y:-.35,sway:.28,spin:0,follow:.55,bound:1.4,center:[0,0,0],half:[.93,.85,.2]},{x:.06,y:-.5,sway:.3,spin:0,follow:.6,bound:1.45,center:[0,0,0],half:[1,.94,.5]}],n=["x","y","z"],o=(a,b,c,d)=>b+(a-b)*Math.exp(-c*d);function p({tier:a,still:b,budget:c}){let{gl:q,size:r,invalidate:s}=(0,e.f)(),t=l[a],u=(0,f.useMemo)(()=>{let a,b,c,d,e,f,l=((a=document.createElement("canvas")).width=1024,a.height=630,b=a.getContext("2d"),(c=new g.Nk(a)).colorSpace=g.Ik,c.minFilter=g.VV,c.magFilter=g.VV,c.generateMipmaps=!1,d=(a,c,d,e,f,g)=>{b.fillStyle=g,b.beginPath(),b.roundRect(a,c,d,e,f),b.fill()},e=(a,c,d,e,f,g)=>{b.font=`${f} ${e}px "Geologica", system-ui, sans-serif`,b.fillStyle=g,b.fillText(a,c,d)},f=(a,c,d,e,f)=>{let g=b.createLinearGradient(a,c,a+d,c+e),h=a=>Math.min(1,Math.max(0,a));return g.addColorStop(0,"#14171c"),g.addColorStop(h(.28+.1*f),"#59626d"),g.addColorStop(h(.42+.1*f),"#f2f5f8"),g.addColorStop(h(.52+.1*f),"#707b88"),g.addColorStop(h(.74+.1*f),"#1b1f26"),g.addColorStop(1,"#ffd98c"),g},{texture:c,draw:function(a){let g=a%14/14,h=a=>a*a*(3-2*a),i=g<.25?0:g<.45?h((g-.25)/.2):g<.7?1:g<.9?1-h((g-.7)/.2):0,j=Math.sin(.8*a);b.fillStyle="#0b0d11",b.fillRect(0,0,1024,630),b.save(),b.translate(0,-(470*i)),e("Сайт, который",64,236,78,300,"#f5f5f5"),e("работает",64,322,78,300,"#f5f5f5"),e("Одна страница и понятный следующий шаг.",66,380,24,300,"#bfc6ce"),d(64,420,196,58,29,"#f5f5f5"),b.textAlign="center",e("Начать",162,457,24,500,"#050505"),b.textAlign="left",b.save(),b.beginPath(),b.ellipse(818,300,142+10*j,136-10*j,.25*j,0,2*Math.PI),b.fillStyle=f(676,164,284,272,j),b.fill(),b.beginPath(),b.ellipse(798,276,60-6*j,52+6*j,.5,0,2*Math.PI),b.fillStyle=f(738,224,120,104,-j),b.fill(),b.restore();for(let a=0;a<3;a++){let b=64+306*a;d(b,610,284,330,18,"#191c21"),d(b+18,628,248,178,10,f(b,628,260+40*a,178,j*(a-1))),d(b+18,832,170-24*a,14,7,"#bfc6ce"),d(b+18,862,220,10,5,"#3a404a"),d(b+18,884,190-18*a,10,5,"#3a404a")}b.restore(),b.fillStyle="rgba(11,13,17,0.92)",b.fillRect(0,0,1024,92),e("студия",64,58,28,500,"#f5f5f5"),b.textAlign="right",e("Работы",740,57,20,300,"#bfc6ce"),e("О нас",838,57,20,300,"#bfc6ce"),e("Контакты",960,57,20,300,"#bfc6ce"),b.textAlign="left",c.needsUpdate=!0},dispose:()=>c.dispose()}),m=new g.qL(4,4,{minFilter:g.VV,magFilter:g.VV,depthBuffer:!1,type:g.Zi}),n=new g.or({glslVersion:g.n,vertexShader:`in vec3 position;
${i}`,fragmentShader:j,depthTest:!1,depthWrite:!1,uniforms:{uRes:{value:new g.wq(4,4)},uTime:{value:0},uW:{value:h.p.map((a,b)=>+(0===b))},uR:{value:h.p.map(()=>new g.hm)},uCenter:{value:new g.wq},uZoom:{value:1},uLiquid:{value:0},uTouch:{value:new g.cE},uBound:{value:1.6},uBoxR:{value:new g.hm},uBoxC:{value:new g.cE},uBoxH:{value:new g.cE(9,9,9)},uPlace:{value:new g.cE(-1.06,0,1.06)},uStand:{value:new g.cE(1,1,1)},uEnv:{value:0},uLight:{value:0},uSteps:{value:t.steps},uBounce:{value:t.bounce},uFloor:{value:t.floor},uScreen:{value:l.texture}}}),o=new g.or({glslVersion:g.n,vertexShader:`in vec3 position;
${i}`,fragmentShader:k,depthTest:!1,depthWrite:!1,uniforms:{uImage:{value:m.texture},uTexel:{value:new g.wq},uView:{value:new g.wq},uFade:{value:1}}}),p=new g.CQ(2,2),q=new g.P6().add(new g.kE(p,n)),r=new g.P6().add(new g.kE(p,o));return q.children[0].frustumCulled=!1,r.children[0].frustumCulled=!1,{screen:l,target:m,metal:n,composite:o,geometry:p,metalScene:q,screenScene:r,camera:new g.Sc}},[t]),v=(0,f.useRef)({weights:h.p.map((a,b)=>+(0===b)),pose:null,time:3,clock:0,pointer:new g.wq,aim:new g.wq,touch:0,light:0,env:0,scale:1,ceiling:1,samples:0,slow:0,drawnScreen:-1,warm:0,budget:c,before:null});return(0,f.useEffect)(()=>()=>{u.screen.dispose(),u.target.dispose(),u.metal.dispose(),u.composite.dispose(),u.geometry.dispose()},[u]),(0,f.useEffect)(()=>{let a=a=>{"touch"!==a.pointerType&&v.current.aim.set(a.clientX/innerWidth*2-1,1-a.clientY/innerHeight*2)},b=0,c=a=>{clearTimeout(b);let c=a.touches[0];v.current.aim.set(c.clientX/innerWidth*3-1.5,1-c.clientY/innerHeight*2)},d=()=>{b=window.setTimeout(()=>v.current.aim.set(0,0),900)};return addEventListener("pointermove",a,{passive:!0}),addEventListener("touchstart",c,{passive:!0}),addEventListener("touchmove",c,{passive:!0}),addEventListener("touchend",d,{passive:!0}),addEventListener("touchcancel",d,{passive:!0}),()=>{clearTimeout(b),removeEventListener("pointermove",a),removeEventListener("touchstart",c),removeEventListener("touchmove",c),removeEventListener("touchend",d),removeEventListener("touchcancel",d)}},[]),(0,f.useEffect)(()=>{if(!b)return;let a=()=>s();return h.S.listeners.add(a),document.fonts?.ready.then(a),a(),()=>void h.S.listeners.delete(a)},[b,s,r]),(0,d.f)((a,c)=>{let d;if(h.S.covered)return;let e=v.current,f=u.metal.uniforms,i=Math.min(c,.05),{from:j,to:k,t:l}=h.S.blend,p=(0,h.f)(j,r.width,r.height),s=(0,h.f)(k,r.width,r.height),w=a=>p[a]+(s[a]-p[a])*l,x={x:w("x"),y:w("y"),size:w("size"),light:w("light")};b||(e.time+=i);let y=b?1e4:h.S.speed;for(let a of(h.p.forEach((a,b)=>{let c=(j.shape===a?1-l:0)+(k.shape===a?l:0);e.weights[b]=o(e.weights[b],c,y,i),.0015>Math.abs(e.weights[b]-c)&&(e.weights[b]=c)}),e.pose??={...x},["x","y","size"]))e.pose[a]=o(e.pose[a],x[a],y,i);let z=(l<.5?j:k).solo;if(n.forEach((a,b)=>{f.uStand.value[a]=o(f.uStand.value[a],+(void 0===z||z===b),1.3*y,i),f.uPlace.value[a]=o(f.uPlace.value[a],z===b?0:(b-1)*1.06,1.3*y,i)}),e.light=o(e.light,x.light,b?1e4:2.6,i),e.light<.004&&0===x.light){q.setRenderTarget(null),q.setClearColor(328965,1),q.clear();return}b||e.pointer.lerp(e.aim,1-Math.exp(-3.2*i));let A=e.weights.reduce((a,b)=>a+b,0)||1,B=e.weights.map(a=>a/A),C=Math.max(...B),D=Math.min(1,(1-C)*2);f.uLiquid.value=D*D*(3-2*D);let E=0,F=new g.FS,G=new g.nd;m.forEach((a,b)=>{B[b]<=.002||(E=Math.max(E,a.bound),F.set(a.x-.35*e.pointer.y*a.follow+Math.sin(.31*e.time)*a.sway*.35,a.y+.9*e.pointer.x*a.follow+Math.sin(.23*e.time)*a.sway+e.time*a.spin,0,"XYZ"),G.makeRotationFromEuler(F),f.uR.value[b].setFromMatrix4(G).transpose())});let H=Math.min(r.height,.92*r.width)/r.height;f.uTime.value=e.time,f.uW.value=B,f.uBound.value=E+.08;let I=B.indexOf(C);C>.998?(f.uBoxR.value.copy(f.uR.value[I]),f.uBoxC.value.fromArray(m[I].center),f.uBoxH.value.fromArray(m[I].half)):f.uBoxH.value.set(9,9,9),f.uZoom.value=e.pose.size*H*1.18,f.uCenter.value.set(e.pose.x*r.width/r.height,e.pose.y),e.env=.28*e.pointer.x+.18*Math.sin(.11*e.time),f.uEnv.value=e.env,f.uLight.value=e.light;let J=f.uZoom.value*(3.4/6),K=(e.pointer.x*r.width/r.height-f.uCenter.value.x)/J,L=(e.pointer.y-f.uCenter.value.y)/J,M=+(1.7>Math.hypot(K,L));if(e.touch=o(e.touch,b?0:M*(B[0]+.45*B[6]+.6*f.uLiquid.value),3,i),f.uTouch.value.set(K,L,Math.min(1,e.touch)),B[1]>.4&&e.time-e.drawnScreen>1/24?(u.screen.draw(e.time),e.drawnScreen=e.time):b&&B[1]>.4&&u.screen.draw(3),e.warm++,!b&&e.warm>40&&c<.1&&(e.samples++,e.slow+=c,24===e.samples)){let a=e.slow/24;e.before&&e.scale<=.7*e.before.scale&&a>.95*e.before.average?(e.budget=1.15*a,e.scale=e.ceiling=e.before.scale,e.before=null):a>e.budget&&e.scale>.5?(e.before??={average:a,scale:e.scale},e.ceiling=.94*e.scale,e.scale=Math.max(.5,e.scale*(a>1.4*e.budget?.8:.9))):a<=e.budget&&(e.before=null,a<.9*e.budget&&e.scale<e.ceiling&&(e.scale=Math.min(e.ceiling,1.04*e.scale))),e.samples=0,e.slow=0}let N=(d=t.pixels,Math.min(devicePixelRatio,2,Math.sqrt(d/Math.max(1,r.width*r.height)))*e.scale),O=Math.max(2,Math.round(r.width*N)),P=Math.max(2,Math.round(r.height*N));(u.target.width!==O||u.target.height!==P)&&u.target.setSize(O,P),f.uRes.value.set(O,P);let Q=u.composite.uniforms;Q.uTexel.value.set(1/O,1/P),q.getDrawingBufferSize(Q.uView.value),q.setRenderTarget(u.target),q.render(u.metalScene,u.camera),q.setRenderTarget(null),q.render(u.screenScene,u.camera)},1),null}a.s(["default",0,function({tier:a,still:d,paused:e,budget:f,onLost:g}){return(0,b.jsx)(c.f,{frameloop:e?"never":d?"demand":"always",dpr:[1,2],gl:{antialias:!1,alpha:!1,depth:!1,stencil:!1,powerPreference:"high-performance"},flat:!0,onCreated:({gl:a})=>{let b=0;a.domElement.addEventListener("webglcontextlost",()=>{b=window.setTimeout(()=>g?.(),1500)}),a.domElement.addEventListener("webglcontextrestored",()=>clearTimeout(b))},style:{pointerEvents:"none"},children:(0,b.jsx)(p,{tier:a,still:d,budget:f})})}],56262)},17898,function(a){a.n(a.i(56262))}]);