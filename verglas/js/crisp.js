// Резкость в покое: когда прокрутка остановилась, поверх кадра фильма проявляется тот же кадр в 2560x1440 без смаза движения.
export class Crisp {
  constructor(film) { this.film = film; this.bmp = new Map(); this.busy = new Set(); this.a = 0; this.f = -1; }
  use(set, on) { const L = on && this.film[set].hq || []; if (set === this.set && L.length === this.list?.length) return; this.set = set; this.list = L; for (const b of this.bmp.values()) b.close(); this.bmp.clear(); this.a = 0; this.gen = (this.gen || 0) + 1; }
  snap(p, dir = 0) { let r = null, best = 2.7; for (const f of this.list) { const c = Math.abs(f - p) + ((f - p) * dir < 0 ? 1.2 : 0); if (c < best) { best = c; r = f; } } return r; } // ближайший чёткий кадр, если он рядом; охотнее по ходу прокрутки
  async load(f) {
    if (this.bmp.has(f) || this.busy.has(f)) return; this.busy.add(f); const gen = this.gen;
    try { const r = await fetch(`frames/${this.set}q/${String(f).padStart(3, '0')}.webp`); if (!r.ok) throw 0; const b = await createImageBitmap(await r.blob()); if (gen !== this.gen) { b.close(); return; } this.bmp.set(f, b); for (const [k, v] of this.bmp) if (this.bmp.size > 3 && k !== this.f && k !== f && k !== this.film.intro) { v.close(); this.bmp.delete(k); } } catch { /* останется обычный кадр */ } finally { this.busy.delete(f); }
  }
  update(dt, pos, still) {
    const f = Math.round(pos), here = still && Math.abs(pos - f) < .02 && this.list.includes(f); if (here) { if (f !== this.f) { this.f = f; this.a = 0; } this.load(f); }
    const up = here && this.bmp.has(this.f); this.a = Math.max(0, Math.min(1, this.a + (up ? dt / .45 : -dt / .12)));
  }
  draw(c, x, y, w, h) { const b = this.a && this.bmp.get(this.f); if (b) { c.globalAlpha = this.a * this.a * (3 - 2 * this.a); c.drawImage(b, x, y, w, h); c.globalAlpha = 1; } }
}
