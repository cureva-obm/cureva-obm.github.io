// Замёрзшее окно. Узор инея выращен моделью роста кристаллов (blender/frost.py): в текстуре лежат высота льда и время, когда он замёрз.
// Палец или мышь протирают стекло, протёртое место затягивается снова: сначала края, затем ветви.
const VS = `#version 300 es
in vec2 p; out vec2 v; void main(){ v = p * .5 + .5; v.y = 1. - v.y; gl_Position = vec4(p, 0., 1.); }`;
const FS = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D I, F, M; uniform vec2 ci, cf, px, mv; uniform float cx; uniform float g;
float tile(vec2 u, float k){ return texture(F, vec2(u.x, (clamp(u.y, .003, .997) + k) / 3.)).r; }
float smo(float a, float b, float x){ return smoothstep(a, b, x); }
vec3 pic(vec2 u, float l){ vec2 r = exp2(l) * .55 / vec2(textureSize(I, 0)); return (textureLod(I, u, l) * 2. + textureLod(I, u + r, l) + textureLod(I, u - r, l) + textureLod(I, u + vec2(r.x, -r.y), l) + textureLod(I, u + vec2(-r.x, r.y), l)).rgb / 6.; }
void main(){
  vec2 ui = (v - .5) * ci + vec2(cx, .5) + mv, uf = (v - .5) * cf + .5; float m = texture(M, v).r, w = clamp(m, 0., 1.);
  float born = tile(uf, 1.), lvl = g * 1.22 - w * 1.55, ice = smo(born - .03, born + .09, lvl), e = 1.2 / 1536.;
  vec2 d = vec2(tile(uf + vec2(e, 0.), 0.) - tile(uf - vec2(e, 0.), 0.), tile(uf + vec2(0., e * 1.78), 0.) - tile(uf - vec2(0., e * 1.78), 0.));
  vec2 gu = fract(uf * 1.7), dn = vec2(tile(gu + vec2(e, 0.), 2.) - tile(gu - vec2(e, 0.), 2.), tile(gu + vec2(0., e * 1.78), 2.) - tile(gu - vec2(0., e * 1.78), 2.));
  float h = tile(uf, 0.), n = tile(gu, 2.), haze = smo(.25, 1.05, lvl) * (.55 + .45 * n);
  vec2 mg = vec2(texture(M, v + vec2(px.x * 6., 0.)).r - texture(M, v - vec2(px.x * 6., 0.)).r, texture(M, v + vec2(0., px.y * 6.)).r - texture(M, v - vec2(0., px.y * 6.)).r); // талая кромка
  float rim = smo(.02, .16, length(mg)) * (1. - ice) * smo(.05, .3, w);
  vec2 r = d * ice * .055 + dn * haze * .02 + mg * .012 * rim; float k = clamp(ice * .72 + haze * .5, 0., 1.);
  vec3 c = pic(ui + r, k * 4.6), far = pic(ui, 6.);
  vec3 N = normalize(vec3(-(d * 1.15 * ice + dn * .7 * haze), .32)); float l = clamp(dot(N, normalize(vec3(-.45, -.62, .62))) * 1.25, 0., 1.), s = pow(max(0., dot(reflect(vec3(0., 0., -1.), N), normalize(vec3(-.4, -.6, .8)))), 24.);
  float lum = dot(far, vec3(.3, .5, .2)), feather = .5 + .5 * cos(born * 6.2832 * 24. + n * 1.6), edge = smo(.05, .30, h) * (1. - smo(.30, .62, h)), body = smo(.10, .55, h);  // фронты роста ложатся ёлочкой, как бородки пера
  vec3 white = mix(vec3(.50, .71, .86), vec3(.93, .985, 1.), clamp(l * .55 + feather * .38 + edge * .5, 0., 1.)) * (.80 + .75 * lum);
  c = mix(c, white * .78, haze * (1. - ice) * (.10 + .34 * n)); c = mix(c * (1. + .3 * ice), white, ice * body * (.26 + .34 * feather + .34 * edge)); c += s * (ice * .14 + rim * .4) * vec3(.9, .97, 1.);
  c *= 1. - .34 * pow(length(v - .5) * 1.25, 2.6); o = vec4(c, 1.);
}`;
export function frost(reduced) {
  const sec = document.getElementById('glass'), cv = document.getElementById('pane'), img = sec.querySelector('img'), btn = document.getElementById('wipe'); let gl, P, U = {}, ready = false, W = 0, H = 0, mw = 0, mh = 0, mask, bytes, grow = 0, touched = false, age = 0, auto = 0, asp = 1, mx = 0, my = 0, tx = 0, ty = 0;
  const load = src => new Promise((r, j) => { const i = new Image(); i.onload = () => r(i); i.onerror = j; i.src = src; });
  async function init() {
    gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' }); if (!gl) throw new Error('нет WebGL2');
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; }; P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P); gl.useProgram(P);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const a = gl.getAttribLocation(P, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['I', 'F', 'M', 'ci', 'cf', 'px', 'mv', 'cx', 'g']) U[n] = gl.getUniformLocation(P, n); const [i, f] = await Promise.all([load(img.currentSrc || img.src), load('img/frost.webp')]);
    const tex = (n, s, mip) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); if (s) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, mip ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, mip ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); if (mip) gl.generateMipmap(gl.TEXTURE_2D); };
    tex(0, i, true); tex(1, f); tex(2); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.uniform1i(U.I, 0); gl.uniform1i(U.F, 1); gl.uniform1i(U.M, 2); asp = i.width / i.height; ready = true; size(); cv.style.transition = 'opacity .5s'; cv.style.opacity = 1;
  }
  function size() {
    if (!ready) return; W = cv.clientWidth; H = cv.clientHeight; const q = Math.min(devicePixelRatio || 1, 1.5, 1920 / Math.max(W, H)); cv.width = Math.round(W * q); cv.height = Math.round(H * q); gl.viewport(0, 0, cv.width, cv.height);
    const a = W / H; gl.uniform2f(U.ci, ...(a > asp ? [1, asp / a] : [a / asp, 1])); gl.uniform1f(U.cx, a > asp ? .5 : Math.min(.615, 1 - a / asp / 2)); const fa = 16 / 9, z = a < 1 ? .8 : 1; gl.uniform2f(U.cf, ...(a > fa ? [1, fa / a] : [a / fa * z, z])); gl.uniform2f(U.px, 1 / cv.width, 1 / cv.height);
    mw = Math.round(a > 1 ? 256 : 256 * a); mh = Math.round(mw / a); mask = new Float32Array(mw * mh); bytes = new Uint8Array(mw * mh); gl.activeTexture(gl.TEXTURE2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, mw, mh, 0, gl.RED, gl.UNSIGNED_BYTE, bytes);
  }
  function stroke(x0, y0, x1, y1, R) {               // след пальца: мягкий край, поэтому лёд возвращается от краёв к середине
    const s = mw / W; x0 *= s; y0 *= s; x1 *= s; y1 *= s; R *= s; const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy || 1; for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - R)); y <= Math.min(mh - 1, Math.max(y0, y1) + R); y++) for (let x = Math.max(0, Math.floor(Math.min(x0, x1) - R)); x <= Math.min(mw - 1, Math.max(x0, x1) + R); x++) { const t = Math.min(1, Math.max(0, ((x - x0) * dx + (y - y0) * dy) / L)), d = Math.hypot(x - x0 - dx * t, y - y0 - dy * t) / R; if (d < 1) { const k = 1 - Math.max(0, d - .45) / .55, m = 1.28 * k * k * (3 - 2 * k), i = y * mw + x; if (m > mask[i]) mask[i] = m; } }
  }
  let last = null; const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }, rad = () => Math.max(38, Math.min(W, H) * .085);
  const move = e => { if (!ready || (e.pointerType !== 'mouse' && !last)) return; const L = e.getCoalescedEvents?.() || [e]; for (const q of L.length ? L : [e]) { const p = at(q); if (last) stroke(...last, ...p, rad()); last = p; } touched = true; tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1; };
  cv.addEventListener('pointerdown', e => { last = at(e); stroke(...last, ...last, rad()); touched = true; }); cv.addEventListener('pointermove', move); for (const n of ['pointerup', 'pointercancel', 'pointerleave']) cv.addEventListener(n, () => { last = null; });
  btn.onclick = () => { if (!ready) return; touched = true; mask.fill(1.15); };
  let started = false; new IntersectionObserver(E => { if (E.some(e => e.isIntersecting) && !started) { started = true; init().catch(e => { cv.remove(); btn.hidden = true; console.warn('иней', e.message); }); } }, { rootMargin: '120% 0px' }).observe(sec); addEventListener('resize', size);
  const path = t => [W * (.30 + .42 * t), H * (.52 + .17 * Math.sin(t * 5.2 - .4))]; // первый след рисуется сам: видно, что стекло протирается
  return function update(dt) {
    if (!ready) return; const r = sec.getBoundingClientRect(), seen = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0); if (seen <= 0) { grow = Math.min(grow, .42); age = 0; auto = 0; touched = false; return; }
    if (reduced) grow = .55; else if (seen > innerHeight * .3 || grow < .42) grow = Math.min(1, grow + dt * (grow < .42 ? .5 : .17)); if (seen > innerHeight * .6) age += dt;
    if (!reduced && !touched && age > 2.6 && auto < 1) { const a = auto; auto = Math.min(1, auto + dt / 1.7); const e = t => t * t * (3 - 2 * t); stroke(...path(e(a)), ...path(e(auto)), rad() * 1.15); }
    const back = dt * .115; for (let i = 0; i < mask.length; i++) { const m = mask[i]; if (m > 0) mask[i] = Math.max(0, m - back * (m > 1 ? .8 : 1)); bytes[i] = Math.min(255, m * 255); }
    gl.activeTexture(gl.TEXTURE2); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, mw, mh, gl.RED, gl.UNSIGNED_BYTE, bytes); mx += (tx - mx) * (1 - Math.exp(-dt * 2)); my += (ty - my) * (1 - Math.exp(-dt * 2)); gl.uniform2f(U.mv, mx * .006, my * .006); gl.uniform1f(U.g, grow); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}
