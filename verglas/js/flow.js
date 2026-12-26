// Промежуточные фазы на видеокарте. У каждого кадра есть карта движения: куда уходит каждый кусочек картинки к соседнему кадру и насколько он близко.
// Два соседних кадра сдвигаются навстречу друг другу по этой карте с учётом глубины, поэтому между ними получается цельная картинка, а не наложение.
const MESH = `#version 300 es
precision highp float; precision highp sampler2D; uniform sampler2D M; uniform ivec2 G; uniform int row; uniform vec3 S; uniform float t; uniform vec4 V; uniform float zk; out vec2 uv; flat out float near; out float sure;
const ivec2 C[6] = ivec2[6](ivec2(0,0), ivec2(1,0), ivec2(0,1), ivec2(0,1), ivec2(1,0), ivec2(1,1));
vec4 at(ivec2 c){ c = clamp(c, ivec2(0), G - 1); vec3 m = texelFetch(M, ivec2(c.x, c.y + row * G.y), 0).rgb * 255.; float q = floor((m.z + .5) / 6.); return vec4((m.xy - 128.) / 127. * S.xy, q * 6. / 252., (m.z - q * 6.) / 5.); }
void main(){ int i = gl_VertexID / 6; ivec2 c = ivec2(i % G.x, i / G.x), o = C[gl_VertexID % 6]; vec4 me = at(c); float z = me.z, n = 0., k = 0.; vec2 lim = 3.5 / vec2(G); vec2 d = vec2(0.);
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { vec4 q = at(c + o - ivec2(x, y)); if (abs(q.z - z) < .06 * max(q.z, z) + .012 && all(lessThan(abs(q.xy - me.xy), abs(q.z - z) < .025 && z > 0. ? lim * 4. : lim))) { d += q.xy; k += q.w; n += 1.; } }
  d /= n; vec2 p = (vec2(c) + vec2(o) * 1.12 - .06) / vec2(G); uv = p; // клетки чуть внахлёст, чтобы между ними не оставалось щелей
  vec2 s = V.xy + (p + d * t) * V.zw; near = z * zk; sure = k / n; gl_Position = vec4(s.x * 2. - 1., 1. - s.y * 2., .98 - 1.9 * near, 1.); }`;
const PUT = `#version 300 es
precision highp float; uniform sampler2D T; in vec2 uv; flat in float near; in float sure; out vec4 o; void main(){ o = vec4(texture(T, uv).rgb, (1. + floor(clamp(near, 0., 1.) * 14. + .5) + floor(clamp(sure, 0., 1.) * 15. + .5) * 16.) / 255.); } // в прозрачности: близость (1..15) и доверие (0..15)`;
const QUAD = `#version 300 es
precision highp float; out vec2 q; void main(){ vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.; q = p; gl_Position = vec4(p.x * 2. - 1., p.y * 2. - 1., 0., 1.); }`;
const MIX = `#version 300 es
precision highp float; uniform sampler2D A, B, TA, TB, MA, MB; uniform ivec2 G, GB; uniform float t; uniform vec4 V; uniform int mode; in vec2 q; out vec4 o;
void main(){ vec2 f = (vec2(q.x, 1. - q.y) - V.xy) / V.zw; if (mode == 0) { o = vec4(texture(TA, f).rgb, 1.); return; } vec3 ta = texture(TA, f).rgb, tb = texture(TB, f).rgb, plain = mix(ta, tb, t); if (mode == 1) { o = vec4(plain, 1.); return; }
  // открывшийся фон берём из того кадра, где в этом месте тоже фон, а не часы
  ivec2 k = clamp(ivec2(f * vec2(G)), ivec2(0), G - 1); float za = texelFetch(MA, k, 0).b, zb = texelFetch(MB, clamp(ivec2(f * vec2(GB)), ivec2(0), GB - 1) + ivec2(0, GB.y), 0).b; plain = mix(ta, tb, clamp(t + smoothstep(.12, .3, za - zb) - smoothstep(.12, .3, zb - za), 0., 1.));
  ivec2 p = ivec2(gl_FragCoord.xy); vec4 a = texelFetch(A, p, 0), b = texelFetch(B, p, 0); float pa = floor(a.a * 255. + .5), pb = floor(b.a * 255. + .5), ca = floor(pa / 16.), cb = floor(pb / 16.), na = pa - ca * 16., nb = pb - cb * 16.; ca /= 15.; cb /= 15.; float d = sign(na - nb) * max(abs(na - nb) - 1., 0.) / max(max(na, nb), 2.), wa = (1. - t) * (na > 0. ? (.015 + ca * ca) * (1. + 7. * smoothstep(.10, .35, d)) : 0.), wb = t * (nb > 0. ? (.015 + cb * cb) * (1. + 7. * smoothstep(.10, .35, -d)) : 0.), w = wa + wb;
  o = vec4(w > .0002 ? (a.rgb * wa + b.rgb * wb) / w : plain, 1.); }`;
export class Flow {
  constructor(canvas) {
    const g = this.g = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !/[?&]gl/.test(location.search) }); if (!g) throw new Error('webgl2'); this.cv = canvas; this.tex = new Map(); this.free = [];
    const prog = (v, f) => { const p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, v], [g.FRAGMENT_SHADER, f]]) { const h = g.createShader(t); g.shaderSource(h, s); g.compileShader(h); g.attachShader(p, h); } g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p) || 'link'); const u = {}; for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const n = g.getActiveUniform(p, i).name; u[n] = g.getUniformLocation(p, n); } return { p, u }; };
    this.mesh = prog(MESH, PUT); this.mix = prog(QUAD, MIX); g.bindVertexArray(g.createVertexArray()); g.pixelStorei(g.UNPACK_COLORSPACE_CONVERSION_WEBGL, g.NONE); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); g.disable(g.BLEND); g.disable(g.CULL_FACE);
    canvas.addEventListener('webglcontextlost', () => { this.lost = true; this.fail?.(); });
  }
  has(i) { return this.tex.has(i); }
  image(im, near) { const g = this.g, t = (!near && this.free.pop()) || g.createTexture(), w = im.width, h = im.height; g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, t); if (t.w === w && t.h === h) g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, g.RGBA, g.UNSIGNED_BYTE, im); else { t.w = w; t.h = h; g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, im); const f = near ? g.NEAREST : g.LINEAR; for (const [k, v] of [[g.TEXTURE_MIN_FILTER, f], [g.TEXTURE_MAG_FILTER, f], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); } return t; }
  put(i, im, map, scale) { this.drop(i); this.tex.set(i, { im: this.image(im), map: map ? this.image(map, true) : null, scale, gw: map?.width, gh: map ? map.height / 2 : 0 }); }
  drop(i) { const x = this.tex.get(i); if (!x) return; this.tex.delete(i); this.free.length < 4 ? this.free.push(x.im) : this.g.deleteTexture(x.im); if (x.map) this.g.deleteTexture(x.map); }
  clear() { if (this.lost) { this.tex.clear(); this.free = []; return; } for (const i of [...this.tex.keys()]) this.drop(i); for (const t of this.free) this.g.deleteTexture(t); this.free = []; }
  target() { const g = this.g, w = this.cv.width, h = this.cv.height; if (this.fw === w && this.fh === h) return; this.fw = w; this.fh = h; for (const f of this.fbo || []) { g.deleteFramebuffer(f.f); g.deleteTexture(f.t); g.deleteRenderbuffer(f.d); }
    this.fbo = [0, 1].map(() => { const t = g.createTexture(), f = g.createFramebuffer(), d = g.createRenderbuffer(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, w, h); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.NEAREST], [g.TEXTURE_MAG_FILTER, g.NEAREST]]) g.texParameteri(g.TEXTURE_2D, k, v); g.bindFramebuffer(g.FRAMEBUFFER, f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); g.bindRenderbuffer(g.RENDERBUFFER, d); g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT24, w, h); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, d); return { t, f, d }; }); }
  // V: [x, y, w, h] кадра в долях холста; t: 0..1 между кадрами a и b
  draw(a, b, t, V, linked) {
    const g = this.g, A = this.tex.get(a), B = b == null ? null : this.tex.get(b); if (!A || this.lost) return false; const bind = (n, x, u) => { g.activeTexture(g.TEXTURE0 + n); g.bindTexture(g.TEXTURE_2D, x); g.uniform1i(u, n); }; const warp = !this.simple && B && t > .001 && linked && A.map && B.map; if (this.simple && B) { t = Math.max(0, Math.min(1, (t - .2) / .6)); t = t * t * (3 - 2 * t); } // simple: видеокарта не успевает, соседние кадры просто сменяют друг друга
    g.viewport(0, 0, this.cv.width, this.cv.height);
    if (warp) {
      this.target(); const { p, u } = this.mesh, zm = Math.max(A.scale[2], B.scale[5]); g.useProgram(p); g.enable(g.DEPTH_TEST); g.depthFunc(g.LEQUAL); g.uniform4fv(u.V, V);
      for (const [k, X, row, s, r] of [[0, A, 0, 0, t], [1, B, 1, 3, 1 - t]]) { g.bindFramebuffer(g.FRAMEBUFFER, this.fbo[k].f); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); bind(0, X.map, u.M); bind(1, X.im, u.T); g.uniform2i(u.G, X.gw, X.gh); g.uniform1i(u.row, row); g.uniform3f(u.S, X.scale[s], X.scale[s + 1], 1); g.uniform1f(u.zk, Math.sqrt(X.scale[s + 2] / zm)); g.uniform1f(u.t, r); g.drawArrays(g.TRIANGLES, 0, X.gw * X.gh * 6); }
      g.disable(g.DEPTH_TEST); g.bindFramebuffer(g.FRAMEBUFFER, null);
    }
    const { p, u } = this.mix; g.useProgram(p); bind(2, A.im, u.TA); bind(3, (B || A).im, u.TB); bind(0, warp ? this.fbo[0].t : A.im, u.A); bind(1, warp ? this.fbo[1].t : A.im, u.B); if (warp) { bind(4, A.map, u.MA); bind(5, B.map, u.MB); g.uniform2i(u.G, A.gw, A.gh); g.uniform2i(u.GB, B.gw, B.gh); } else { bind(4, A.im, u.MA); bind(5, A.im, u.MB); } g.uniform1f(u.t, t); g.uniform4fv(u.V, V); g.uniform1i(u.mode, warp ? 2 : B && t > .001 ? 1 : 0); g.drawArrays(g.TRIANGLES, 0, 3); return true;
  }
}
