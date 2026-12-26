// Жизнь в покое. У первого экрана часы парят по замкнутому кругу (настоящие рендеры поверх кадра фильма), по долине идёт туман.
// Круг начинается и кончается ровно в позе кадра фильма, поэтому прокрутка подхватывает его без шва.
import { touch } from './data.js';
const ease = t => t * t * (3 - 2 * t), clamp = x => Math.min(1, Math.max(0, x));
function cloud(w, h, seed, lo, hi) {               // бесшовная облачность: несколько октав сглаженного шума, результат в прозрачности
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, v = new Float32Array(w * h); let sum = 0;
  for (let gx = 4, gy = 3, a = 1; gx <= 64; gx *= 2, gy *= 2, a *= .56) {
    const g = Float32Array.from({ length: gx * gy }, rnd); sum += a;
    for (let y = 0; y < h; y++) { const fy = y / h * gy, y0 = Math.floor(fy), ty = ease(fy - y0), r0 = y0 % gy * gx, r1 = (y0 + 1) % gy * gx; for (let x = 0; x < w; x++) { const fx = x / w * gx, x0 = Math.floor(fx), tx = ease(fx - x0), a0 = x0 % gx, a1 = (x0 + 1) % gx; v[y * w + x] += a * ((g[r0 + a0] * (1 - tx) + g[r0 + a1] * tx) * (1 - ty) + (g[r1 + a0] * (1 - tx) + g[r1 + a1] * tx) * ty); } }
  }
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), d = x.createImageData(w, h);
  for (let i = 0; i < v.length; i++) { d.data[i * 4] = 214; d.data[i * 4 + 1] = 223; d.data[i * 4 + 2] = 240; d.data[i * 4 + 3] = 255 * ease(clamp((v[i] / sum - lo) / (hi - lo))); }
  x.putImageData(d, 0, 0); return c;
}
export class Idle {
  constructor(seq, film) { this.seq = seq; this.film = film; this.bmp = new Map(); this.busy = new Set(); this.p = 0; this.rate = 0; this.fog = 0; this.t = 0; this.on = false; }
  use(set) {
    if (set === this.set) return; this.set = set; this.I = this.film[set].idle; for (const b of this.bmp.values()) b.close(); this.bmp.clear(); this.busy.clear(); this.p = this.rate = this.fog = 0; this.gen = (this.gen || 0) + 1; this.mist = this.sil = null; this.drop(); if (!this.I) return;
    this.step = this.seq.lite ? this.I.k : 1; const gen = this.gen, img = n => fetch(`frames/${set}/${n}.webp`).then(r => r.blob()).then(b => createImageBitmap(b));
    this.back = null; img('back').then(b => { if (gen === this.gen) this.back = b; }).catch(() => {});
    Promise.all([img('mist'), img('sil')]).then(([m, s]) => { if (gen !== this.gen) return; this.mist = m; this.sil = s; this.off = document.createElement('canvas'); this.off.width = m.width; this.off.height = m.height; this.ox = this.off.getContext('2d'); this.a ||= cloud(512, 256, 7, .40, .74); this.b ||= cloud(384, 256, 91, .30, .66); }).catch(() => {}); // без тумана всё остальное работает
  }
  // тот же круг в 2560x1440: догружается позже, сменяет обычный незаметно, когда готовы все кадры вокруг текущего
  drop() { for (const b of this.fine?.values() || []) b.close(); this.fine = new Map(); this.sharp = []; this.fineBack = null; this.fineOn = false; }
  async refine() {
    const Q = this.film[this.set].idleq, gen = this.gen, set = this.set; if (!Q || this.seq.lite || this.sharp.length) return; this.sharp = new Array(this.I.n); let left = this.I.n;
    try {
      const back = await createImageBitmap(await (await fetch(`frames/${set}q/back.webp`)).blob()); if (gen !== this.gen) { back.close(); return; } this.fineBack = back; let k = 0;
      const one = async () => { while (k < Q.packs.length && gen === this.gen) { const id = k++, p = Q.packs[id], r = await fetch(`frames/${set}q/i${String(id).padStart(2, '0')}.webp`); if (!r.ok) throw 0; const b = await r.arrayBuffer(); if (gen !== this.gen) return; let o = 0; p.f.forEach((i, j) => { this.sharp[i] = new Blob([b.slice(o, o + p.s[j])], { type: 'image/webp' }); o += p.s[j]; left--; }); } };
      await Promise.all([one(), one()]); if (gen === this.gen && !left) this.fineOn = true;
    } catch { if (gen === this.gen) this.fineOn = false; } // останется обычный круг
  }
  coarser() { this.fineOn = false; for (const b of this.fine.values()) b.close(); this.fine.clear(); this.fineBack = null; } // слабая видеокарта
  async decodeFine(i) { const key = `q${i}`; if (this.fine.has(i) || this.busy.has(key)) return; const gen = this.gen; this.busy.add(key); try { const b = await createImageBitmap(this.sharp[i]); if (gen !== this.gen || !this.fineOn) b.close(); else this.fine.set(i, b); } catch { /* пропускаем */ } this.busy.delete(key); }
  rest() { for (const b of this.bmp.values()) b.close(); this.bmp.clear(); for (const b of this.fine.values()) b.close(); this.fine.clear(); }
  get ready() { if (!this.I || !this.back) return false; if (this.full) return true; let n = 0; for (let i = 0; i < this.I.n; i += this.I.k) if (this.seq.idle[i]) n++; let m = 0; if (this.step === 1) for (let i = 0; i < this.I.n; i++) if (this.seq.idle[i]) m++; return this.full = n * this.I.k >= this.I.n && (this.step > 1 || m > this.I.n * .7); }
  get away() { return Math.min(this.p, 1 - this.p) > .045; } // часы ещё далеко от позы фильма
  update(dt, here, leave) {                         // here: стоим на первом экране; leave: зритель начал листать
    if (!this.I) return; this.t += dt; const run = here && !leave && this.ready; this.fog += ((here && !leave && this.mist ? 1 : 0) - this.fog) * (1 - Math.exp(-dt * (leave ? 5 : .9)));
    if (run) { this.rate = Math.min(1, this.rate + dt / 1.6); this.p = (this.p + dt * ease(this.rate) / this.I.t) % 1; }
    else if (this.p > 0) { this.rate = 0; const s = this.p < .5 ? -1 : 1, d = s < 0 ? this.p : 1 - this.p, m = Math.min(d, Math.max(d * 13, .45) * dt); this.p = d - m < 1e-4 ? 0 : this.p + s * m; } // кратчайшим путём назад, к кадру фильма
    else this.rate = 0;
    this.active = here || this.p > 0 || this.fog > .01; if (this.active && this.I) this.fill();
  }
  async decode(i) { if (this.bmp.has(i) || this.busy.has(i) || !this.seq.idle[i]) return; const gen = this.gen; this.busy.add(i); try { const b = await createImageBitmap(this.seq.idle[i]); if (gen !== this.gen) { b.close(); return; } this.bmp.set(i, b); } catch { /* пропускаем */ } this.busy.delete(i); }
  fill() {
    if (this.fineOn) { const { n } = this.I, c = Math.floor(this.p * n); for (let k = -1; k <= 8; k++) this.decodeFine((c + k + n) % n); for (const [i, b] of this.fine) if (Math.abs((i - c + n * 1.5) % n - n / 2) > 11) { b.close(); this.fine.delete(i); } }                                          // опорные кадры (каждая шестая доля) держим всегда: по ним часы быстро возвращаются; рядом с текущим положением все доли
    const { n } = this.I, c = Math.floor(this.p * n), K = this.I.k * 2; for (let k = -2; k <= 9; k++) this.decode(((c + k * this.step) % n + n) % n - (((c + k * this.step) % n + n) % n) % this.step); if (this.ready) for (let i = 0; i < n; i += K) if (this.busy.size < 5) this.decode(i);
    for (const [i, b] of this.bmp) { const d = Math.abs((i - c + n * 1.5) % n - n / 2); if (d > 14 * this.step && i % K) { b.close(); this.bmp.delete(i); } }
  }
  around(q, dir) { const { n } = this.I; for (let k = 0; k <= this.I.k * 2; k++) { const i = (q + dir * k + n * 2) % n; if (this.bmp.has(i)) return [i, k]; } return null; }
  weave(q, n) {                                     // клочья тумана: два слоя облаков, рельеф долины, вырез под часы
    const o = this.ox, w0 = this.off.width, h0 = this.off.height, t = this.t, tile = (im, sw, sh, vx, vy) => { const a = ((t * vx) % sw + sw) % sw, b = ((t * vy) % sh + sh) % sh; o.beginPath(); for (let px = a - sw; px < w0; px += sw) for (let py = b - sh; py < h0; py += sh) o.drawImage(im, px, py, sw, sh); };
    o.globalCompositeOperation = 'source-over'; o.clearRect(0, 0, w0, h0); tile(this.a, w0 * 1.25, h0 * .62, w0 * .021, 0); const off2 = this.o2 ||= Object.assign(document.createElement('canvas'), { width: w0, height: h0 }), k = off2.getContext('2d'); if (off2.width !== w0 || off2.height !== h0) { off2.width = w0; off2.height = h0; }
    k.clearRect(0, 0, w0, h0); k.globalCompositeOperation = 'source-over'; const sw = w0 * .9, sh = h0 * .8, a = ((-t * w0 * .013) % sw + sw) % sw, b = ((-t * h0 * .006) % sh + sh) % sh; for (let px = a - sw; px < w0; px += sw) for (let py = b - sh; py < h0; py += sh) k.drawImage(this.b, px, py, sw, sh);
    o.globalCompositeOperation = 'destination-in'; o.drawImage(off2, 0, 0); o.drawImage(this.mist, 0, 0);
    const i = Math.round(q / this.I.k) % (n / this.I.k), tw = this.sil.width / 8, th = this.sil.height / 8; o.globalCompositeOperation = 'destination-out'; const z = this.I.rect; o.drawImage(this.sil, i % 8 * tw, Math.floor(i / 8) * th, tw, th, z[0] * w0, z[1] * h0, z[2] * w0, z[3] * h0);
  }
  draw(c, x, y, w, h, over) {                      // over: кадр фильма лежит на отдельном холсте под этим
    if (!this.active || !this.I) return; const { n } = this.I, q = this.p * n, f = Math.floor(q), g = (f + 1) % n, fine = this.fineOn && this.fine.has(f) && this.fine.has(g), r = (fine ? this.film[this.set].idleq : this.I).rect, X = x + r[0] * w, Y = y + r[1] * h, W = r[2] * w, H = r[3] * h;
    if (this.p > 0) {
      const A = fine ? [f, 0] : this.around(f, -1), B = fine ? [g, 0] : this.around(f + 1, 1), M = fine ? this.fine : this.bmp;
      const d = Math.min(this.p, 1 - this.p) / .012, w1 = clamp(d), w2 = clamp(d - 1);  // у самого стыка вклейка проявляется поверх кадра фильма, затем под неё подкладывается чистый фон
      if (A || B) { if (w2) { c.globalAlpha = w2; c.drawImage(fine ? this.fineBack : this.back, X, Y, W, H); } c.globalAlpha = w1; c.drawImage(M.get((A || B)[0]), X, Y, W, H); c.globalAlpha = 1; if (A && B) { const t = (q - f + A[1]) / (1 + A[1] + B[1]); if (t > .02) { c.globalAlpha = t * w1; c.drawImage(M.get(B[0]), X, Y, W, H); c.globalAlpha = 1; } } }
    }
    if (this.fog > .01 && this.mist) {
      if (!touch || (this.turn = ((this.turn ?? -1) + 1) % 3) === 0) this.weave(q, n); // на телефоне туман пересчитывается через два кадра на третий: плывёт он медленно
      if (!over) c.globalCompositeOperation = 'screen'; c.globalAlpha = this.fog * (over ? 1 : .8); c.drawImage(this.off, x, y, w, h); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    }
  }
}
