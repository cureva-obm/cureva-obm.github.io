// Живая 3D-модель. До конца фильма её камера повторяет камеру рендера, затем отъезжает и отдаёт управление посетителю.
import * as THREE from '../lib/three.module.min.js';
import { GLTFLoader } from '../lib/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../lib/meshopt_decoder.module.js';
import { DIALS, CASES, grab, touch, light } from './data.js';
const R = Math.PI / 180, TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t;
export const VIEWS = {                          // yaw, pitch, расстояние (в радиусах часов), смещение цели, сдвиг вправо от текста
  whole: { name: 'Часы целиком', y: -26, p: 9, d: 8.6, t: [0, 0, 0], s: .03 },
  dial: { name: 'Циферблат и камни', y: -9, p: 15, d: 3.9, t: [0, .16, .92], s: .05 },
  tourbillon: { name: 'Турбийон', y: 13, p: 22, d: 2.95, t: [0, -.34, .90], s: .015 },
  crown: { name: 'Заводная головка', y: -62, p: 10, d: 4.1, t: [.62, 0, .72], s: -.005 },
  back: { name: 'Задняя крышка', y: 152, p: 20, d: 5.9, t: [0, .1, .4], s: .08 },
  bracelet: { name: 'Браслет', y: -128, p: 24, d: 6.2, t: [0, -.55, -.8], s: .09 }
};
export class Viewer {
  constructor(canvas, film, busy = () => false) {
    this.cv = canvas; this.film = film; moving = busy; this.ready = false; this.t0 = performance.now(); this.yaw = 0; this.pitch = 0; this.vy = 0; this.vp = 0; this.view = 'whole'; this.cur = { d: 8.6, x: 0, y: 0, z: 0, s: .03 }; this.free = 0; this.drag = null; this.q = light ? .7 : 1; this.max = light ? (navigator.deviceMemory || 8) <= 4 ? 1.4 : 1.7 : 2; // верхняя плотность точек; q снижает её сам, если телефон не успевает
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0; r.setClearColor(0, 0);
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(30, 1, .02, 60); this.pivot = new THREE.Group(); this.scene.add(this.pivot); this.scene.environmentIntensity = 1.15;
    const k = new THREE.DirectionalLight(0xffe2bd, 2.4); k.position.set(-3, 5, 6); this.scene.add(k); const f = new THREE.DirectionalLight(0x86bfd8, .5); f.position.set(5, -2, -3); this.scene.add(f);
    canvas.addEventListener('pointerdown', e => { if (!this.on) return; this.drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', e => { if (!this.drag) return; const s = 220 / Math.min(innerWidth, 900), dx = (e.clientX - this.drag[0]) * s, dy = (e.clientY - this.drag[1]) * s; this.drag = [e.clientX, e.clientY]; this.yaw += dx; this.pitch = Math.max(-75, Math.min(75, this.pitch + (e.pointerType === 'mouse' ? dy : dy * .5))); this.vy = dx; this.free = 1; this.target = null; this.onFree?.(); });
    // телефон забрал видеопамять (свёрнутая вкладка, другое тяжёлое приложение): показываем фотографию, а когда память вернут, собираем 3D заново
    canvas.addEventListener('webglcontextlost', () => { this.gone = this.ready || this.gone; this.ready = false; this.onLost?.(true); });
    canvas.addEventListener('webglcontextrestored', () => { if (!this.gone) return; const old = this.scene.environment, env = this.scene.environment = this.studio(); for (const m of Object.values(this.mat)) if (m.envMap === old) m.envMap = env; this.size(); this.gone = false; this.ready = true; this.onLost?.(false); });
    const up = () => { this.drag = null; }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  }
  studio() {                                    // тёплая студия: софтбоксы вместо скачанной HDRI-карты
    const s = new THREE.Scene(), box = (w, h, x, y, z, c, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.12, h * 1.12), new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(c).multiplyScalar(i) } }, vertexShader: 'varying vec2 q; void main(){ q = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 q; uniform vec3 c; void main(){ vec2 e = smoothstep(vec2(1.), vec2(.72), abs(q)); float k = e.x * e.y; gl_FragColor = vec4(c * (.55 + .55 * exp(-dot(q, q) * 1.3)) * k, k); }', side: THREE.DoubleSide, transparent: true, depthWrite: false })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
    const dome = new THREE.SphereGeometry(20, 32, 24), P = dome.attributes.position, C = new Float32Array(P.count * 3); // мягкий градиент, чтобы полированное золото не проваливалось в чёрное
    for (let i = 0; i < P.count; i++) { const u = P.getY(i) / 40 + .5, v = Math.max(0, P.getZ(i) / 20); C[i * 3] = .022 + .27 * u * u + .035 * v; C[i * 3 + 1] = .012 + .225 * u * u + .026 * v; C[i * 3 + 2] = .012 + .185 * u * u + .022 * v; }
    dome.setAttribute('color', new THREE.BufferAttribute(C, 3)); s.add(new THREE.Mesh(dome, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }))); box(7, 5, -6, 6, 6, '#ffe9cc', 9); box(1.6, 11, 9, 1, 3, '#fff3e2', 11); box(9, 1.6, 0, -8, 5, '#ffc98f', 5); box(5, 5, 4, 7, -7, '#ffe2c0', 6); box(2, 9, -9, -1, -4, '#8fc6de', 2.4); box(12, 4, 0, 2, 12, '#ffeedd', .9); box(6, 6, -3, -3, -10, '#ffdcb4', 3.5);
    const g = new THREE.PMREMGenerator(this.r), t = g.fromScene(s, .008, .1, 100, { size: touch ? 256 : 512 }).texture; g.dispose(); return t;
  }
  async load() {
    // Всё по частям, с передышкой между шагами: пока модель готовится, фильм на экране не должен запинаться.
    await breath(6000); this.scene.environment = this.studio(); const txt = await (await grab(light ? 'models/watch-s.json' : 'models/watch.json')).text(), i0 = txt.indexOf('"glb"'), i1 = txt.indexOf('"', txt.indexOf(':', i0)) + 1, n64 = txt.lastIndexOf('"') - i1, step = 1 << 17, bin = new Uint8Array(Math.floor(n64 / 4) * 3); let end = 0;
    for (let i = 0; i < n64; i += step) { await breath(); const c = atob(txt.slice(i1 + i, i1 + Math.min(n64, i + step))); for (let j = 0; j < c.length; j++) bin[end + j] = c.charCodeAt(j); end += c.length; }
    const L = new GLTFLoader(); L.setMeshoptDecoder({ supported: MeshoptDecoder.supported, ready: MeshoptDecoder.ready, decodeGltfBufferAsync: async (...a) => { await breath(); return MeshoptDecoder.decodeGltfBufferAsync(...a); } }); L.register(p => { p.textureLoader = new THREE.TextureLoader(p.options.manager); return { name: 'img' }; }); await breath(); const g = await L.parseAsync(bin.buffer.slice(0, end), ''), o = g.scene, holder = new THREE.Group(); holder.rotation.x = Math.PI / 2; holder.position.z = this.film.piv; holder.add(o); this.pivot.add(holder); this.mat = {}; this.node = {};
    o.traverse(n => { if (n.name && /^(Hand[HMS]|Tourbillon|Balance|Rotor|BalanceBack)$/.test(n.name)) { this.node[n.name] = n; n.userData.q = n.quaternion.clone(); } if (n.isMesh) for (const m of [].concat(n.material)) this.mat[m.name.replace(/\.\d+$/, '')] = m; });
    const a = this.r.capabilities.getMaxAnisotropy(); for (const m of Object.values(this.mat)) for (const k of ['map', 'normalMap']) if (m[k]) m[k].anisotropy = Math.min(8, a);
    for (const [n, k] of [['AccentGold', 2.1], ['AccentGoldSatin', 1.7], ['Sapphire', .55]]) if (this.mat[n]) { this.mat[n].envMap = this.scene.environment; this.mat[n].envMapIntensity = k; } // стрелки и метки ловят больше света, стекло меньше
    const gl = this.mat.Sapphire; if (gl) { gl.transparent = true; gl.opacity = .055; gl.depthWrite = false; gl.envMapIntensity = .55; } o.updateWorldMatrix(true, true); o.traverse(n => { if (n.isMesh && n.material.name?.startsWith('Diamond')) this.gems = stones(n, o); });
    for (const m of Object.values(this.mat)) if (m.isMeshStandardMaterial && !/^(Sapphire|Diamond|Dial)/.test(m.name)) contact(m); for (const k of ['Sapphire', 'Dial']) if (this.mat[k]) this.mat[k].vertexColors = false;
    this.tex = {}; this.tl = new THREE.TextureLoader(); this.size();
    if (this.mat.Dial) { const t = await this.tl.loadAsync('img/dial-ao.webp').catch(() => null); if (t) { t.flipY = false; t.anisotropy = 8; this.mat.Dial.aoMap = t; this.mat.Dial.aoMapIntensity = .85; } } // тени меток и камней на циферблате
    // шейдеры и текстуры заранее: иначе первый кадр 3D в конце фильма заметно задумывается
    await this.style('burgundy', 'gold'); await breath(); await this.r.compileAsync(this.scene, this.cam); const T = new Set(); this.scene.traverse(n => { for (const m of n.isMesh ? [].concat(n.material) : []) for (const k in m) if (m[k]?.isTexture && m[k] !== this.scene.environment) T.add(m[k]); });
    for (const t of T) { try { await t.image.decode?.(); } catch { /* раскодируется при загрузке в видеопамять */ } await breath(); this.r.initTexture(t); } await this.warm(); this.ready = true;
  }
  // Первая отрисовка каждой детали заставляет видеокарту собирать программы и принимать вершины. Делаем это заранее и порциями, в уголке спрятанного холста:
  // иначе всё разом приходится на появление часов, и картинка замирает.
  async warm() {
    const M = [], r = this.r; this.scene.traverse(n => { if (n.isMesh) M.push([n, n.visible, n.frustumCulled]); }); this.cam.position.set(0, 0, 9); this.cam.rotation.set(0, 0, 0); this.cam.updateProjectionMatrix(); r.setScissor(0, 0, 4, 4); r.setScissorTest(true);
    for (let i = 0; i < M.length; i += 2) { await breath(); for (const [n] of M) n.visible = false; for (const [n] of M.slice(i, i + 2)) { n.visible = true; n.frustumCulled = false; } r.render(this.scene, this.cam); for (const [n, v, c] of M) { n.visible = v; n.frustumCulled = c; } }
    r.setScissorTest(false); r.clear();
  }
  async style(dial, kase) {
    const c = CASES[kase]; for (const n of ['CasePolished', 'CaseBrushed', 'CaseBrushedRadial']) this.mat[n]?.color.setRGB(...c.metal); for (const n of ['AccentGold', 'AccentGoldSatin']) this.mat[n]?.color.setRGB(...c.accent);
    const m = this.mat.Dial; if (!m || this.dial === dial) return; m.clearcoat = .12; this.dial = dial; const t = this.tex[dial] ||= await this.tl.loadAsync(`img/dial-${dial}${light ? '-s' : ''}.webp`); if (this.dial !== dial) return; t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; m.map = t; m.metalness = dial === 'ivory' ? .15 : .82; m.needsUpdate = true;
  }
  size() { const w = this.cv.clientWidth, h = this.cv.clientHeight, q = Math.min(devicePixelRatio || 1, this.max) * this.q; if (w === this.w && h === this.h && q === this.pr) return; this.pr = q; /* телефон шлёт resize, когда прячется адресная строка: холст не пересоздаём */ this.r.setPixelRatio(q); this.r.setSize(w, h, false); this.cam.aspect = w / h; this.w = w; this.h = h; }
  go(v) { this.view = v; this.target = VIEWS[v]; this.vy = 0; this.yaw = ((this.yaw + 180) % 360 + 360) % 360 - 180; if (Math.abs(this.target.y - this.yaw) > 180) this.yaw += this.target.y > this.yaw ? 360 : -360; }
  // Ровный ход важнее лишних точек: если кадры идут реже 38 в секунду, плотность падает на ступень. Не помогло (экран сам ограничен 30 кадрами,
  // например в режиме энергосбережения), значит дело не в видеокарте: возвращаем прежнюю чёткость и больше не трогаем.
  govern(ms) {
    if (!ms) return; if (this.fixed || !this.on || ms > 400) { this.gn = -12; this.gs = 0; return; } this.gn = (this.gn ?? -12) + 1; if (this.gn <= 0) { this.gs = 0; if (ms > 45) this.gn = Math.min(0, this.gn + 3); return; } this.gs += ms; if (this.gn < 40 && (this.gs < 600 || this.gn < 6)) return; const a = this.gs / this.gn; this.gn = -12; // медленному телефону решение нужно за полсекунды, а не за сорок кадров
    if (this.was) { if (a > this.was.a * .92) { this.q = this.was.q; this.was = null; this.fixed = this.calm = true; this.size(); return; } this.was = null; }
    if (a > 26 && this.q > .5) { this.was = { a, q: this.q }; this.q = Math.max(.5, this.q * (a > 45 ? .66 : .82)); this.size(); this.up = false; }
    else if (light && this.up !== false && this.q < 1 && a < 19) { this.q = Math.min(1, this.q * 1.2); this.size(); } // на Android начинаем с запасом и поднимаем чёткость, пока телефон успевает
    else this.calm = true; // чёткость под этот телефон подобрана: дальше можно беречь батарею
  }
  // f: положение фильма (кадр), out: 0..1 отъезд после фильма
  render(f, out, set, dt) {
    if (!this.ready) return; const now = performance.now(), T = this.target, still = light && this.calm && !this.drag && Math.abs(this.vy) < .02 && f === this.f0 && out === this.o0 && (!T || Math.abs(T.y - this.yaw) + Math.abs(T.p - this.pitch) < .3); this.f0 = f; this.o0 = out; // часы стоят, движется только механизм: на Android хватает половины кадров, зато телефон не греется и листается легче
    if (still && (this.odd = !this.odd)) { this.lag = dt; this.tick = 0; return; } dt += this.lag || 0; this.lag = 0; this.govern(this.tick ? now - this.tick : still ? 0 : 500); this.tick = now; const F = this.film, D = F[set].dive, asp = this.w / this.h, fa = F[set].w / F[set].h, i = Math.max(0, Math.min(D.length - 1, f - F.dive)), k = Math.floor(i), n = Math.min(k + 1, D.length - 1), u = i - k, cz = mix(D[k][0], D[n][0], u), tm = mix(D[k][1], D[n][1], u), sy = mix(D[k][2], D[n][2], u);
    const tx = set === 'd' ? tm : tm * fa, ty = set === 'd' ? tm / fa : tm, tv = asp > fa ? tx / asp : ty, e = out * out * (3 - 2 * out), wide = asp > 1, V = this.target;
    if (V) { const s = 1 - Math.exp(-dt * 3.4); this.yaw = mix(this.yaw, V.y, s); this.pitch = mix(this.pitch, V.p, s); const c = this.cur, g = wide ? 1 : V.d > 5 ? 1.32 : 1.12; c.d = mix(c.d, V.d * g, s); c.x = mix(c.x, V.t[0], s); c.y = mix(c.y, V.t[1], s); c.z = mix(c.z, V.t[2], s); c.s = mix(c.s, V.s, s); }
    else if (!this.drag) { this.yaw += this.vy; this.vy *= Math.exp(-dt * 3); }
    this.r.toneMappingExposure = mix(1.3, 1, e); const yaw = this.yaw * e, pitch = this.pitch * e, c = this.cur; this.pivot.rotation.set(pitch * R, yaw * R, 0, 'XYZ');
    const p = new THREE.Vector3(c.x, c.y, c.z).applyEuler(this.pivot.rotation).multiplyScalar(e), d = mix(cz, c.d + p.z, e); this.cam.fov = 2 * Math.atan(mix(tv, wide ? .30 : .36, e)) / R; this.cam.position.set(p.x, p.y, d); this.cam.rotation.set(0, 0, 0);
    const sx = wide ? -c.s * e : 0, off = wide ? 0 : mix(-sy, this.h > 760 ? .065 : .038, e); this.cam.setViewOffset(this.w, this.h, sx * this.w, off * this.h, this.w, this.h); this.cam.updateProjectionMatrix();
    // в фильме механизм стоит в той же фазе, что на кадре; после фильма идёт в реальном времени
    if (f < F.n - 1.5) this.live = 0; else this.live = (this.live || 0) + dt; const L = this.live, S = f / 24, N = this.node, spin = (o, a) => { if (o) o.quaternion.copy(o.userData.q).multiply(Q.setFromAxisAngle(Y, a)); };
    spin(N.HandS, -Math.floor((S + L) * 8) / 8 / 60 * TAU); spin(N.HandM, -L / 3600 * TAU); spin(N.Tourbillon, -S / 8 * TAU - L / 60 * TAU); const b = 130 * R * Math.sin(S * TAU * 1.1 + L * TAU * 2.5); spin(N.Balance, b); spin(N.BalanceBack, -b); spin(N.Rotor, .9 * Math.sin(f * .055) + f * 1.6 * R + Math.sin(yaw * R) * 2.4 + Math.sin(L * .7) * .15);
    this.r.render(this.scene, this.cam);
  }
}
let moving = () => false; // зритель листает фильм: подготовка 3D ждёт паузы, но не дольше полутора секунд на шаг
const pause = () => new Promise(r => { let n = 0; const f = () => { if (!n++) setTimeout(r); }; requestAnimationFrame(f); setTimeout(f, 60); });  // дождаться, пока браузер покажет очередной кадр
const breath = async (most = 1500) => { const t = performance.now(); do await pause(); while (moving() && performance.now() - t < most); };
// Тени в щелях запечены в вершинах (цвет COLOR_0). Закрытые места видят не студию, а соседний металл, поэтому темнеют в его же тон.
function contact(m) {
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '').replace('#include <aomap_fragment>', `
      #ifdef USE_COLOR_ALPHA
        float seen = vColor.r;
      #elif defined( USE_COLOR )
        float seen = vColor.r;
      #else
        float seen = 1.;
      #endif
      float open = clamp(seen * 1.12, 0., 1.); vec3 near = diffuseColor.rgb * diffuseColor.rgb * .32;
      float so = computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), open, max(material.roughness, .28));
      reflectedLight.indirectSpecular *= mix(near, vec3(1.), so); reflectedLight.indirectDiffuse *= mix(near, vec3(1.), open);
      float direct = smoothstep(.12, .62, open); reflectedLight.directSpecular *= direct; reflectedLight.directDiffuse *= direct;`);
  };
  m.customProgramCacheKey = () => 'contact';
}
const Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
// Бриллиант: луч входит через корону, дважды отражается от граней павильона (16 секторов, 41°) и выходит. Отсюда звезда из светлых и тёмных
// треугольников, которая вспыхивает при повороте. Показатель преломления свой для R, G и B, поэтому на гранях видны цветные искры.
const DIAMOND = new THREE.ShaderMaterial({
  vertexShader: 'attribute vec2 stone; varying vec2 vQ; varying vec3 vP; varying mat3 vB; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); vP = p.xyz; vQ = stone; vB = mat3(normalize(modelViewMatrix[0].xyz), normalize(modelViewMatrix[1].xyz), normalize(modelViewMatrix[2].xyz)); gl_Position = projectionMatrix * p; }',
  fragmentShader: `varying vec2 vQ; varying vec3 vP; varying mat3 vB;
    float box(vec3 d, vec3 c, float s){ return smoothstep(s, min(1., s + .06), dot(d, normalize(c))); }
    float env(vec3 d){ float k = .10 + .34 * smoothstep(-.4, 1., d.y); k += 5. * box(d, vec3(-1., .9, 1.), .88) + 4.2 * box(d, vec3(1., .2, .7), .90) + 3. * box(d, vec3(0., -1., .7), .90) + 3.6 * box(d, vec3(.5, 1., .3), .90) + 2.6 * box(d, vec3(-1., -.4, .3), .90); return k * (1. - .8 * box(d, vec3(0., 0., 1.), .955)); } // прямо на зрителя смотрит темнота
    vec3 cut(vec2 q, float w){ float s = 6.2831853 / 16., a = (floor(atan(q.y, q.x) / s) + .5) * s + w; return vec3(-cos(a) * .656, .755, -sin(a) * .656); }
    float path(vec3 v, vec3 n, float ior){ vec3 r = refract(v, n, 1. / ior); vec2 q = vQ * .86 + r.xz / max(.2, -r.y) * .42; r = reflect(r, cut(q, .07)); q += r.xz * 1.15; r = reflect(r, cut(q, -.07)); vec3 o = refract(r, vec3(0., -1., 0.), ior); return dot(o, o) < .1 ? .06 : env(normalize(vB * o)); }
    void main(){ vec3 nv = normalize(cross(dFdx(vP), dFdy(vP))), vv = normalize(vP), n = nv * vB, v = vv * vB; float f = .17 + .83 * pow(1. - max(0., dot(-vv, nv)), 5.);
      vec3 c = vec3(path(v, n, 2.39), path(v, n, 2.44), path(v, n, 2.50)); c = c * (1. - f) + f * .8 * env(reflect(vv, nv)); gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
// место каждой точки внутри своего камня: двенадцать камней слиты в одну сетку, центры стоят по кругу радиусом .716
function stones(mesh, root) {
  const P = mesh.geometry.attributes.position, A = new Float32Array(P.count * 2), v = new THREE.Vector3(), M = new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld);
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M); const a = Math.round(Math.atan2(v.z, v.x) / TAU * 12) / 12 * TAU; A[i * 2] = (v.x - Math.cos(a) * .716) / .031; A[i * 2 + 1] = (v.z - Math.sin(a) * .716) / .031; }
  mesh.geometry.setAttribute('stone', new THREE.BufferAttribute(A, 2)); mesh.material = DIAMOND; return A;
}
