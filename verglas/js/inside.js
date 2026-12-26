// Часы разбираются по прокрутке: тот же плеер кадров, что в фильме, плюс подписи, привязанные к деталям.
import { Sequence } from './sequence.js';
import { grab, touch } from './data.js';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// деталь: [название, пояснение, куда уходит подпись, длина выноски в долях высоты]
const PARTS = {
  crystal: ['Стекло', 'Выпуклый сапфир', 'up', .13], bezel: ['Безель', 'Полирован, держит 300 м', 'up', .13], handm: ['Стрелки', 'Золото цвета шампань', 'down', .32], dial: ['Циферблат', '12 бриллиантов', 'up', .17],
  tourb: ['Турбийон', 'Один оборот в минуту', 'down', .27], case: ['Корпус', '40 мм, рифлёный бок', 'up', .145], bridge: ['Механизм', 'Женевский узор', 'up', .12], rotor: ['Ротор', 'Заводит часы на ходу', 'down left', .24], back: ['Задняя крышка', 'Второй сапфир', 'down', .33]
};
const MAP = [[0, 0], [.07, 3], [.45, 60], [.66, 77], [.90, 99], [1, 99]]; // доля прокрутки → кадр; на развороте деталей прокрутка идёт дольше
export async function inside(reduced, free) {      // free: 3D-модель уже загрузилась и сеть свободна
  const sec = document.getElementById('inside'), cv = document.getElementById('parts'), box = document.getElementById('labels'), A = sec.querySelector('.in-a'), B = sec.querySelector('.in-b'), stage = cv.parentElement;
  let F; try { F = await (await grab('js/parts.json')).json(); } catch { sec.hidden = true; return null; }
  const seq = new Sequence(cv, F, () => {}, 'parts-'), items = Object.entries(PARTS).map(([k, [n, d, side, len]], i) => { const e = document.createElement('li'), b = document.createElement('b'); b.textContent = n; e.append(b, d); e.className = side; box.append(e); return { k, e, side, len, i }; });
  let pos = 0, set = '', near = false, W = 0, H = 0, mx = 0, px = 0, lastY = -1, idle = 0, away = 0;
  const size = () => { W = cv.clientWidth; H = cv.clientHeight; if (!near || !W) return; set = W / H < .82 && F.m && (F.m.miss || []).length < 90 ? 'm' : 'd'; const S = seq.light && F[set].lite || F[set], q = Math.min(devicePixelRatio || 1, 2), k = Math.min(1, Math.max(S.w * 1.25 / (W * q), S.h * 1.25 / (H * q))); const cw = Math.round(W * q * k), ch = Math.round(H * q * k); if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; } seq.use(set); seq.key = ''; };
  let wait = false; const go = () => { if (free() || sec.getBoundingClientRect().top < innerHeight) { near = true; size(); } else setTimeout(go, 200); };
  new IntersectionObserver(E => { if (E.some(e => e.isIntersecting) && !wait) { wait = true; go(); } }, { rootMargin: '220% 0px' }).observe(sec); addEventListener('resize', size);
  if (matchMedia('(pointer:fine)').matches) addEventListener('pointermove', e => { px = e.clientX / innerWidth * 2 - 1; }, { passive: true });
  function place(f) {                               // подписи следуют за деталями, пока те разлетаются
    const L = F[set].labels, r = seq.fit, sc = W / cv.width, k = Math.floor(f), u = f - k, narrow = set === 'm'; box.classList.toggle('side', narrow);
    for (const t of items) { const P = L[t.k], a = P[k], b = P[Math.min(k + 1, P.length - 1)], x = (r.x + (a[0] + (b[0] - a[0]) * u) * r.w) * sc, y = (r.y + (a[1] + (b[1] - a[1]) * u) * r.h) * sc + cv.offsetTop, right = t.i % 2 === 0;
      if (narrow) { t.e.classList.toggle('r', right); t.e.style.transform = `translate(${right ? W - 18 : 18}px,${Math.max(50, Math.min(H - 52, y - (H > 760 ? 12 : 2)))}px)${right ? ' translateX(-100%)' : ''}`; }
else { const l = t.len * H, up = t.side[0] === 'u', left = t.side.endsWith('left'); t.e.style.setProperty('--l', l); t.e.style.transform = `translate(${left ? x : Math.max(14, Math.min(x, W - 206))}px,${up ? y - l - 4 : y + l}px)${up ? '' : ' translateY(-100%)'}${left ? ' translateX(-100%)' : ''}`; } }
  }
  const set_ = (e, a) => { a = Math.round(a * 1000) / 1000; if (e.v === a) return; e.v = a; e.style.opacity = a; e.style.visibility = a ? 'visible' : 'hidden'; };
  return function update(dt) {
    if (!near) return; const r = sec.getBoundingClientRect(); if (r.top > innerHeight || r.bottom < 0) { away += dt; if (away > 2) { seq.hold = r.bottom < 0 && touch; if (touch) seq.rest(); } return; } away = 0; seq.hold = false;
    if (reduced) { seq.draw(66); if (seq.fit && F[set]) { place(66); set_(box, 1); } return; }
    const p = clamp(-r.top / (r.height - innerHeight)); let t = 99; for (let i = 1; i < MAP.length; i++) if (p <= MAP[i][0]) { const a = MAP[i - 1], b = MAP[i]; t = a[1] + (b[1] - a[1]) * (p - a[0]) / (b[0] - a[0]); break; }
    if (scrollY !== lastY) { lastY = scrollY; idle = 0; } else idle += dt; if (idle > .12) t = Math.min(99, seq.real(t)); // в покое целый кадр
    pos += (t - pos) * (1 - Math.exp(-dt * 7)); if (Math.abs(t - pos) < .01) pos = t;
    mx += (px - mx) * (1 - Math.exp(-dt * 2)); const low = set === 'm' && H <= 760; cv.style.transform = `scale(${low ? 1.045 : 1.02}) translate3d(${(-mx * .7).toFixed(3)}%,${low ? 2.1 : 0}%,0)`; // на невысоком телефоне стекло опускается из-под названия
    seq.draw(pos); if (!seq.fit) return;
    const top = step(.45, -.05, r.top / innerHeight); set_(A, top * (1 - step(9, 20, pos))); set_(box, step(55, 61, pos) * (1 - step(76.5, 80, pos))); set_(B, step(93, 98.5, pos)); if (box.v) place(clamp(pos, 0, 99));
  };
}
