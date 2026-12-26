// Плеер кадров: загрузка от грубого к точному, скользящее окно декодирования. Промежуточные фазы строит flow.js по картам движения; без WebGL2 соседние кадры просто смешиваются.
import { Flow } from './flow.js';
import { touch, light } from './data.js';
export class Sequence {
  constructor(canvas, film, onProgress, dir = '', gl = null) {
    this.dir = dir; this.gl = gl;
    this.cv = canvas; this.cx = canvas.getContext('2d', { alpha: true }); this.film = film; this.n = film.n; this.onProgress = onProgress;
    this.blobs = new Map(); this.bmp = new Map(); this.busy = new Set(); this.pos = 0; this.loaded = 0; this.set = null; this.ord = [];
    const c = navigator.connection || {};
    this.lite = !!c.saveData || /2g|3g/.test(c.effectiveType || '') || (navigator.deviceMemory && navigator.deviceMemory <= 2);
    this.light = light; this.sp = this.lat = this.i0 = 0; this.way = 1; this.keep = touch ? 7 : 11; this.hold = false; this.bytes = 0;
    if (gl) { this.wake(); gl.addEventListener('webglcontextlost', e => { e.preventDefault(); this.lost = !!this.flow; }); gl.addEventListener('webglcontextrestored', () => { if (this.lost) { this.lost = false; gl.style.display = ''; this.empty(); this.key = ''; this.wake(); } }); } // телефон может забрать видеопамять, пока страница свёрнута
  }
  wake() { try { this.flow = new Flow(this.gl); this.flow.fail = () => this.plain(); } catch { this.plain(); } }
  plain() { this.flow = null; if (this.gl) this.gl.style.display = 'none'; this.empty(); this.key = ''; } // видеокарта недоступна: рисуем по-старому
  empty() { for (const b of this.bmp.values()) { b.im?.close(); b.mo?.close(); } this.bmp.clear(); this.busy.clear(); this.flow?.clear(); this.last = null; }
  use(set) {                                    // 'd' горизонтальный монтаж, 'm' отдельный вертикальный
    if (set === this.set) return;
    this.set = set; this.gen = (this.gen || 0) + 1; this.blobs = new Map(); this.idle = []; this.loaded = 0; this.empty();
    const C = this.film[set]; this.queue = C.packs.map((p, id) => ({ id, f: p.f, s: p.s, m: p.m, k: p.k, x: p.x, lo: Math.min(...p.f), hi: Math.max(...p.f) })).filter(p => !(this.lite && p.x)); // экономный режим: без промежуточных кадров
    // no: место в полном фильме; карты движения связывают только соседей в нём
    this.no = new Map([...new Set(C.packs.flatMap(p => p.f))].sort((a, b) => a - b).map((f, i) => [f, i])); this.order(this.queue.flatMap(p => p.f)); this.k = new Map(); for (const p of this.queue) if (p.k) p.f.forEach((f, i) => this.k.set(f, p.k[i]));
    const count = a => a.reduce((n, p) => n + p.f.length, 0); this.total = count(this.queue); this.coarse = count(this.queue.slice(0, C.lead)); this.first = Math.min(6, this.total);
    this.queue.splice(C.lead, 0, ...((C.idle || {}).packs || []).map((p, id) => ({ id, f: p.f, s: p.s, x: p.x && (this.light ? 13 : 0), lite: p.x, lo: this.film.intro - 1, hi: this.film.intro + 1, idle: true })).filter(p => !(this.lite && p.lite))); // парение у первого экрана
    this.taken = 0; this.lead = C.lead;                       // первые пакеты: вступление и редкая сетка всего фильма, дальше ближайшие к текущему положению
    const gen = this.gen; for (let k = 0; k < (this.lite ? 2 : 5); k++) this.worker(gen);
  }
  order(L) { this.ord = [...new Set(L)].sort((a, b) => a - b); this.ix = new Map(this.ord.map((f, i) => [f, i])); }
  slim() { // сеть медленная: промежуточные кадры больше не качаем, фильм остаётся целым
    if (this.lite) return; this.lite = true; const C = this.film[this.set]; this.queue = this.queue.filter(p => p.idle ? !p.lite : !p.x); this.order([...C.packs.filter(p => !p.x).flatMap(p => p.f), ...this.blobs.keys()]); this.total = this.ord.length; this.key = '';
  }
  rest() { if (this.bmp.size) { this.empty(); this.key = ''; } } // фильм не на экране: память нужнее 3D
  idx(p) { const O = this.ord; let a = 0, b = O.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (O[m] <= p + 1e-4) a = m; else b = m - 1; } return a; } // последний кадр не позже p
  ahead(p) { let n = 0; for (let i = this.idx(p) + 1; i < this.ord.length && n < 12 && this.blobs.has(this.ord[i]); i++) n++; return n; } // сколько кадров подряд уже загружено
  at(p) { this.pos = p; const a = this.near(this.idx(p), -1); if (a === undefined || a < p - 8) return false; this.decode(a); return this.bmp.has(a); } // кадр (или его близкий сосед) уже можно показать
  real(p) { const O = this.ord, i = this.idx(p); return i + 1 < O.length && O[i + 1] - p < p - O[i] ? O[i + 1] : O[i]; } // ближайший существующий кадр
  next() {
    if (this.taken++ < this.lead) return this.queue.shift();
    let bi = -1, bd = 1e9; const q = this.queue;
    for (let k = 0; k < q.length; k++) { const p = q[k], d = p.lo > this.pos ? p.lo - this.pos : p.hi < this.pos ? (this.pos - p.hi) * 1.6 : 0, w = d + (p.x || 0) * 20; if (w < bd) { bd = w; bi = k; } }
    return bi < 0 ? undefined : q.splice(bi, 1)[0];
  }
  get fed() { return !this.queue.some(p => !p.x && !p.idle); } // весь фильм без промежуточных кадров уже скачан или качается
  async worker(gen) {
    let p;
    while (gen === this.gen) {
      while (this.hold && this.taken >= this.lead && gen === this.gen) await new Promise(z => setTimeout(z, 200)); // фильм уже пролистали: трафик не тратим
      if (gen !== this.gen || (p = this.next()) === undefined) return; const rate = this.bytes / (performance.now() - this.t0); if (this.bytes > (this.light ? 1.5e6 : 3e6) && rate < 400) this.slim(); if (touch && !this.light && this.film[this.set].lite && this.bytes > 2e6 && rate < 2500) { this.light = true; this.onLight?.(); } // КБ/с: на медленной сети остальные кадры берём из лёгкой копии
      const C = this.film[this.set], alt = this.light && !p.idle && C.lite, z = alt ? alt.packs[p.id] : p;
      try {
        const r = await fetch(`frames/${this.dir}${this.set}${alt ? 's' : ''}/${p.idle ? 'i' : (alt || C).tag || 'p'}${String(p.id).padStart(2, '0')}.webp`); if (!r.ok) throw new Error(r.status);
        const len = i => z.s[i] + (z.m ? z.m[i] : 0), size = p.f.reduce((a, _, i) => a + len(i), 0), buf = new Uint8Array(size), rd = r.body.getReader(), cut = (a, b) => new Blob([buf.subarray(a, b)], { type: 'image/webp' }); let n = 0, k = 0, off = 0;
        for (;;) {                                // кадры из пакета становятся доступны по мере загрузки
          const { done, value } = await rd.read(); if (gen !== this.gen) { rd.cancel(); return; } if (done) break; if (this.hold && this.taken >= this.lead && n < size * .8) { rd.cancel(); this.queue.push(p); p = null; break; } this.t0 ||= performance.now(); if (!this.hold) this.bytes += value.length;
          buf.set(value.subarray(0, size - n), n); n += value.length;
          while (k < p.f.length && n >= off + len(k)) { const f = p.f[k], a = off + z.s[k]; off += len(k); if (p.idle) this.idle[f] ||= cut(a - z.s[k], a); else if (!this.blobs.has(f)) { this.blobs.set(f, [cut(a - z.s[k], a), z.m ? cut(a, off) : null]); this.loaded++; } k++; }
          this.onProgress(this.loaded / this.total, this.loaded / this.coarse);
        }
        if (p && k < p.f.length) throw new Error('short');
      } catch { this.fail = (this.fail || 0) + 1; if (this.fail < 40) { this.queue.push(p); await new Promise(z => setTimeout(z, 700)); } }
    }
  }
  near(i, dir) { for (let k = i; k >= 0 && k < this.ord.length; k += dir) if (this.blobs.has(this.ord[k])) return this.ord[k]; }
  best(i, dir) { for (let k = i, s = 0; k >= 0 && k < this.ord.length && s < 40; k += dir, s++) if (this.bmp.has(this.ord[k])) return this.ord[k]; return -1; }
  async decode(f) {
    if (f === undefined || this.bmp.has(f) || this.busy.has(f)) return; const gen = this.gen, B = this.blobs.get(f), flow = this.flow, t0 = performance.now(); this.busy.add(f);
    try {
      const [im, mo] = await Promise.all([createImageBitmap(B[0]), flow && B[1] ? createImageBitmap(B[1], { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).catch(() => null) : null]);
      if (gen !== this.gen || flow !== this.flow) { im.close(); mo?.close(); return; } this.bmp.set(f, { im, mo }); this.lat += (performance.now() - t0 - this.lat) * .15;
    } catch { /* повреждённый кадр пропускаем */ }
    this.busy.delete(f);
  }
  away(d, st) { return touch ? d < -5 || d > (this.keep + 4) * st + 2 : Math.abs(d) > this.keep + 2; } // кадр слишком далеко, чтобы держать его в памяти
  upload(f) { const b = this.bmp.get(f); if (!b?.im) return false; this.flow.put(f, b.im, b.mo, this.k.get(f)); b.im.close(); b.mo?.close(); b.im = b.mo = null; return true; } // кадр переезжает в память видеокарты
  draw(pos) {
    const O = this.ord, dir = this.way = pos < this.pos ? -1 : pos > this.pos ? 1 : this.way, i = this.idx(pos), N = O.length, now = performance.now(), el = Math.min(.1, Math.max(.004, (now - (this.drawn || 0)) / 1000)); this.pos = pos; if (!N) return false;
    this.sp += (Math.abs(i - this.i0) / el - this.sp) * (1 - Math.exp(-el * 10)); this.i0 = i; const st = touch ? Math.max(1, Math.min(6, Math.round(this.sp / 90))) : 1; let want; // sp: кадров в секунду; при резком свайпе раскодируем не подряд, а через st кадров и с упреждением, иначе телефон не догонит прокрутку
    if (st === 1) { want = [this.near(i, -1), this.near(Math.min(i + 1, N - 1), 1)]; for (let k = 1; k < this.keep; k++) want.push(O[i + (dir > 0 ? 1 + k : -k)]); want.push(O[i - dir]); }
    else { const j = (dir > 0 ? Math.ceil((i + 1) / st) : Math.floor(i / st)) * st, s0 = Math.min(3, Math.floor(this.sp * this.lat / 1000 / st)); want = []; for (let k = s0; k < this.keep + s0; k++) want.push(O[j + dir * k * st]); }
    for (const f of want) if (this.busy.size < 6 && this.blobs.has(f)) this.decode(f);
    let a = this.best(i, -1), b = this.best(i + 1, 1); if (a < 0) a = b; if (a < 0) return false;
    if (Math.abs(a - pos) > 24 && this.last != null && this.bmp.has(this.last)) a = this.last;
    for (const [f, x] of this.bmp) if (this.away(((this.ix.get(f) ?? -999) - i) * dir, st) && f !== this.last && f !== a && f !== b) { x.im?.close(); x.mo?.close(); this.bmp.delete(f); this.flow?.drop(f); }
    let t = b > a ? Math.max(0, Math.min(1, (pos - a) / (b - a))) : 0; 
    if (b - a > 2) { // соседи ещё грузятся: далёкие кадры не смешиваем, иначе часы двоятся. Держим ближайший и коротко переходим к следующему
      const g = t > .5 ? 1 : 0, id = `${a}|${b}`; if (id !== this.farId) { this.farId = id; this.farT = g; } else this.farT += Math.max(-1, Math.min(1, (g - this.farT) * 1e3)) * Math.min(Math.abs(g - this.farT), Math.min(50, now - this.drawn) / 160); t = this.farT * this.farT * (3 - 2 * this.farT);
    } else this.farId = '';
    this.drawn = now;
    const W = this.cv.width, H = this.cv.height, key = `${a}|${b}|${pos.toFixed(4)}|${t.toFixed(3)}|${W}|${H}`, same = key === this.key; this.last = a; this.key = key;
    if (this.flow) { let n = 0; for (const f of [a, b, ...want]) if (f >= 0 && n < 2 && this.upload(f)) n++; }  // не больше двух новых кадров за раз, чтобы не было рывка
    if (!same) {
      const C = this.film[this.set], s = Math.max(W / C.w, H / C.h), w = C.w * s, h = C.h * s, D = C.dial, i0 = Math.floor(pos), u = D && this.set === 'd' && W / H < 1 ? D[i0][0] + (D[Math.min(i0 + 1, this.n - 1)][0] - D[i0][0]) * (pos - i0) : .5; this.fit = { x: Math.max(W - w, Math.min(0, W / 2 - u * w)), y: (H - h) / 2, w, h };
    }
    const { x, y, w, h } = this.fit, c = this.cx, over = this.crisp?.a > 0 || this.live?.active; if (this.light && same && over && this.painted && (this.odd = !this.odd)) return true; // на Android парение рисуется через кадр: сами рендеры идут 24 в секунду
    if (this.flow) {
      if (!same && !this.flow.draw(a, t > 0 && this.flow.has(b) ? b : null, t, [x / W, y / H, w / W, h / H], this.no.get(b) - this.no.get(a) === 1)) this.key = '';
      if (over || this.painted) c.clearRect(0, 0, W, H); this.painted = over;
    } else {
      if (same && !over && !this.painted) return true; this.painted = over;
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, W, H); c.drawImage(this.bmp.get(a).im, x, y, w, h);
      if (t) { let q = t; if (b - a <= 2) { q = Math.max(0, Math.min(1, (t - .2) / .6)); q = q * q * (3 - 2 * q); } if (q > .02) { c.globalAlpha = q; c.drawImage(this.bmp.get(b).im, x, y, w, h); c.globalAlpha = 1; } }
    }
    if (over) { this.crisp?.draw(c, x, y, w, h); this.live?.draw(c, x, y, w, h); }
    return true;
  }
}
