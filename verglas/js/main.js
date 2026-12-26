import { Sequence } from './sequence.js';
import { Idle } from './idle.js';
import { Crisp } from './crisp.js';
import { shop, nameOf } from './shop.js';
import { inside } from './inside.js';
import { frost } from './frost.js';
import { DIALS, CASES, pieceOf, price, money, grab, touch, light } from './data.js';
import { share } from './share.js';
const $ = id => document.getElementById(id), film = $('film'), stage = film.querySelector('.stage'), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), step = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches; if (reduced) document.documentElement.classList.add('reduced');
const F = await (await grab('js/film.json')).json(), END = F.n - 1;
// ход прокрутки: PACE[k] экранов пройдено к кадру intro + k; где картинка движется быстрее, там прокрутки больше, поэтому на экране скорость ровная
const PACE = F.pace, LEN = PACE[PACE.length - 1], OUT = 1, TOTAL = LEN + OUT;
const frameAt = y => { if (y <= 0) return F.intro; if (y >= LEN) return END; let a = 0, b = PACE.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (PACE[m] <= y) a = m; else b = m; } return F.intro + a + (y - PACE[a]) / (PACE[b] - PACE[a]); };
film.style.height = reduced ? '' : `${(TOTAL + 1) * 100}vh`;
const caps = [...document.querySelectorAll('.cap')].map(e => ({ e, a: +e.dataset.in, b: +e.dataset.out }));
const seq = new Sequence($('frames'), F, (all, coarse) => { $('load').firstElementChild.style.width = `${clamp(coarse) * 100}%`; if (coarse >= 1) $('load').classList.add('off'); }, '', reduced ? null : $('gl'));
const life = new Idle(seq, F); seq.live = reduced ? null : life; const crisp = new Crisp(F); if (!reduced) seq.crisp = crisp; let power = 1, heavy = 0; const force = /[?&]gl/.test(location.search); const sharp = /[?&]sharp/.test(location.search); // power: доля полной чёткости, снижается сама, если видеокарта не успевает
let viewer = null, set = 'd', pos = 0, intro = 0, out = 0, ys = 0, yv = 0, ya = 0, off = 0, offv = 0, goal = null, dir = 1, was = 0, pace = 0, unit = innerHeight, y0 = 0, last = performance.now(), introOn = !reduced && scrollY < 40, stall = 0, vh = innerHeight; const soft = touch ? 13 : 9.5; let gone = 0; share();

function resize() {
  vh = stage.clientHeight || innerHeight; const w = stage.clientWidth; set = w / vh < .82 && (F.m.miss || []).length < 130 ? 'm' : 'd'; // пока вертикальный монтаж не готов, показываем горизонтальный с панорамированием за часами
  const q = Math.min(devicePixelRatio || 1, 2), S = F[set], small = set === 'm' && seq.light && S.lite, hq = small ? S.hq?.length : set === 'd' && !seq.lite && power === 1 && S.hq?.length && Math.max(w * q / S.w, vh * q / S.h) > 1.1, k0 = hq && !small ? 1.6 : (small && light ? 1 : 1.25) * power, G = small && light ? S.lite : S, dense = (z, k) => Math.min(1, Math.max(z.w * k / (w * q), z.h * k / (vh * q))), cap = dense(G, k0); // лёгкий фильм рисуется на меньшем холсте, чёткий кадр при остановке ложится на холст полного размера
  for (const c of [$('gl'), $('frames'), $('snow')]) { const k = c.id === 'snow' ? Math.min(cap, 1.25 * S.w / (w * q) || cap) : c.id === 'frames' && G !== S ? dense(S, power) : cap, W = Math.round(w * q * k), H = Math.round(vh * q * k); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } } if (!reduced) { seq.use(set); life.use(set); crisp.use(set, hq); if (!hq && life.fineOn) life.coarser(); } seq.key = ''; unit = film.offsetHeight / (TOTAL + 1); y0 = film.offsetTop; viewer?.size(); // единица прокрутки постоянна: на телефоне высота окна меняется, когда прячется адресная строка
}
addEventListener('resize', resize); seq.onLight = resize; resize(); const wantY = () => clamp((scrollY - y0) / unit, 0, TOTAL); ys = ya = wantY();
// прокрутка с весом: критически затухающая пружина разгоняется и останавливается без рывка при любой частоте экрана
function scroll(dt, y) { ya += (y - ya) * (1 - Math.exp(-dt * soft * 2.6)); if (Math.abs(ya - y) < 1e-5) ya = y; y = ya; const d = ys - y, c = yv + soft * d, e = Math.exp(-soft * dt); ys = y + (d + c * dt) * e; yv = (yv - soft * c * dt) * e; if (Math.abs(ys - y) < 2e-5 && Math.abs(yv) < 2e-4) { ys = y; yv = 0; } }
// сторож плавности: если кадры выходят реже, чем нужно, чуть снижаем чёткость движения и сразу проверяем, помогло ли. Не помогло (экран сам ограничен 30 кадрами), значит возвращаем как было
let gov = [], skip = 10, test = null, done = false;
function govern(ms) {
  if (done || sharp || ms > 400) return; if (skip > 0) { skip--; return; } gov.push(ms); if (gov.length < 24) return; const a = gov.sort((x, y) => x - y)[14]; gov = []; skip = 6;
  if (test) { const t = test; test = null; if (a > t.a * .92) { t.undo(); done = !!t.last; skip = 10; if (!done) lighter(a, true); return; } }
  if (a > (touch ? 24 : 35)) lighter(a);
}
function lighter(a, warp) {
  const p = power; if (!warp && p > .62) { power = p === 1 && !touch && crisp.list.length ? .99 : Math.max(.6, p * .8); test = { a, undo: () => { power = p; resize(); } }; resize(); }
  else if (seq.flow && !seq.flow.simple) { const f = seq.flow; f.simple = true; seq.key = ''; test = { a, last: 1, undo: () => { f.simple = false; seq.key = ''; } }; } else done = true;
}
// снег: редкий, с глубиной, увлекается движением камеры
const flakes = Array.from({ length: innerWidth < 800 ? 60 : 110 }, () => ({ x: Math.random(), y: Math.random(), z: .25 + Math.random() ** 2, p: Math.random() * 6.3 })), sc = $('snow').getContext('2d'); let snowOn = false;
function snow(f, dt, v) {
  const a = 1 - step(100, 122, f), W = sc.canvas.width, H = sc.canvas.height; if (a <= 0) { if (snowOn) sc.clearRect(0, 0, W, H); snowOn = false; return; } snowOn = true; sc.clearRect(0, 0, W, H); sc.fillStyle = '#fff'; const t = last / 1000;
  for (const s of flakes) { s.y += dt * (.028 + .05 * s.z) - v * .0042 * s.z; s.x += dt * (.012 + .010 * Math.sin(t * .6 + s.p)) * s.z; s.y = (s.y % 1 + 1) % 1; s.x = (s.x % 1 + 1) % 1; const r = s.z * H * .0021 + .4; sc.globalAlpha = a * (.16 + .42 * s.z); sc.beginPath(); sc.ellipse(s.x * W, s.y * H, r, r + Math.min(18, Math.abs(v) * s.z * H * .0016), 0, 0, 7); sc.fill(); }
}
// подо льдом: взвесь медленно всплывает мимо камеры и мерцает в лучах
const motes = Array.from({ length: innerWidth < 800 ? 34 : 64 }, () => ({ x: Math.random(), y: Math.random(), z: .2 + Math.random() ** 2 * 1.3, p: Math.random() * 6.3 }));
function silt(f, dt, v) {
  const a = step(158, 172, f) * (1 - step(F.dive - 4, F.dive + 14, f)); if (a <= 0) return; const W = sc.canvas.width, H = sc.canvas.height, t = last / 1000; if (!snowOn) sc.clearRect(0, 0, W, H); snowOn = true; sc.fillStyle = '#cfeaff';
  for (const s of motes) { s.y -= dt * (.010 + .020 * s.z) + v * .0030 * s.z; s.x += dt * .009 * Math.sin(t * .35 + s.p) * s.z; s.y = (s.y % 1 + 1) % 1; s.x = (s.x % 1 + 1) % 1; const q = s.z * H * .0016 + .35; sc.globalAlpha = a * (.10 + .30 * (.5 + .5 * Math.sin(t * .9 + s.p * 3)) ** 2) * (s.z > 1 ? .5 : 1); sc.beginPath(); sc.arc(s.x * W, s.y * H, q, 0, 7); sc.fill(); }
}
// дыхание камеры: стоит остановиться, кадр медленно наезжает и чуть следует за указателем, с прокруткой возвращается на место
let last0 = 0, calm = 0, breath = 0, mx = 0, my = 0, px = 0, py = 0; if (matchMedia('(pointer:fine)').matches) addEventListener('pointermove', e => { px = e.clientX / innerWidth * 2 - 1; py = e.clientY / innerHeight * 2 - 1; }, { passive: true });
function camera(dt, still) {
  calm += ((still ? 1 : 0) - calm) * (1 - Math.exp(-dt * (still ? .55 : 5))); if (!still && calm < .002) calm = 0; if (calm) breath += dt; else breath = 0; mx += (px - mx) * (1 - Math.exp(-dt * 2.2)); my += (py - my) * (1 - Math.exp(-dt * 2.2));
  $('reel').style.transform = calm ? `translate3d(${((-mx * .006 + .003 * Math.sin(breath * .42)) * calm * 100).toFixed(4)}%,${((-my * .005 + .0025 * Math.sin(breath * .31)) * calm * 100).toFixed(4)}%,0) scale(${(1 + calm * (.022 + .007 * (1 - Math.cos(breath * .35)))).toFixed(5)})` : '';
}
const desk = $('order'), room = $('inside'); let ui = false, idle = 0, lastY = -1, giant = 1, link = 0, held = false; const top_ = document.querySelector('.top'), pale = [...document.querySelectorAll('[data-tone=light]')], glass = frost(reduced); let parts = null; inside(reduced, () => viewer?.ready || document.documentElement.classList.contains('no3d')).then(f => { parts = f; });
function tick(now) {
  requestAnimationFrame(tick); const dt = Math.min(.08, (now - last) / 1000); last = now; const r = film.getBoundingClientRect(), seen = r.bottom > 0; if (document.hidden || desk.open) return; const lit = pale.some(e => { const q = e.getBoundingClientRect(); return q.top < 34 && q.bottom > 34; }); top_.classList.toggle('light', lit); const q = room.getBoundingClientRect(); top_.classList.toggle('veil', !lit && r.bottom < innerHeight - 1 && (reduced || q.top > 0 || q.bottom < innerHeight - 1)); /* пока часы разбираются, экран закреплён: под меню ничего не едет */ parts?.(dt); glass(dt); gone = !seen || out > .98 && link === 1 && !reduced ? gone + dt : 0; seq.hold = (!seen || out > .9) && (touch || !viewer?.ready); if (touch) { if (gone > 2) { seq.rest(); life.rest(); } else if (out && !seq.bmp.size) seq.at(END); } if (!seen) return; // фильм позади: на телефоне отдаём память и трафик 3D-модели
  if (scrollY !== lastY) { lastY = scrollY; idle = 0; } else idle += dt;
  if (introOn) { // вступление идёт с постоянной скоростью фильма и мягко останавливается в самом конце; если сеть не успевает, темп плавно снижается, а не обрывается
    const a = seq.ahead(intro), go = seq.loaded >= seq.first && a > 0 || (stall += dt) > 5; pace += ((go ? clamp(a / Math.min(5, Math.max(1, seq.idx(F.intro) - seq.idx(intro))), .12) : 0) - pace) * (1 - Math.exp(-dt * 6)); intro = Math.min(F.intro, intro + dt * pace * 16 * (1 + clamp(ys * 4) * 1.5) * Math.min(1, Math.sqrt(Math.max(0, F.intro - intro) / 9) + .03)); if (intro > F.intro - .01) { intro = F.intro; introOn = false; }
  }
  const near = Math.abs(pos - F.intro) < .6, yt = reduced ? TOTAL : wantY(), leave = yt > .001; if (!near) life.p = 0; if (reduced) { ys = TOTAL; yv = 0; } else if (near && leave && life.away && ys < .02) { yv *= .8; ya = ys; } else scroll(dt, yt); // часы сперва возвращаются в позу фильма
  const base = frameAt(ys), rest = idle > .15 && Math.abs(yv) < .02 && !introOn && base > F.intro + .001 && base < END - 12, o = clamp((ys - LEN) / OUT), fresh = rest && goal === null; if (Math.abs(yv) > .05) dir = Math.sign(yv); if (!rest) goal = null; else if (fresh) { goal = crisp.snap(base, dir) ?? (base < F.dive ? seq.real(base) : NaN); if (crisp.list.includes(goal)) crisp.load(goal); } const aim = rest && goal === goal ? goal - base : 0;
  if (rest) { const e = Math.exp(-4.5 * dt), d = off - aim, c = offv + 4.5 * d; off = aim + (d + c * dt) * e; offv = (offv - 4.5 * c * dt) * e; } else { offv = 0; off *= Math.exp(-Math.abs(base - was) / 6 - (base < F.intro + .5 || base > END - 12 ? dt * 6 : 0)); } was = base; if (Math.abs(aim - off) < .004 && Math.abs(offv) < .02) { off = aim; offv = 0; } // в покое кадр мягко, с разгоном и торможением, доезжает по ходу прокрутки до ближайшего самого резкого; когда листают дальше, поправка тает вместе с прокруткой и кадр не идёт ей навстречу
  const prev = pos; pos = clamp(base + off + (introOn ? intro - F.intro : 0), 0, END); out = o;
  // кадр фильма уступает место 3D-модели только тогда, когда она готова: до этого на экране остаётся последний кадр
  const got = viewer?.ready || document.documentElement.classList.contains('no3d') ? 1 : 0; link = pos < END - 8 ? got : link + (got - link) * (1 - Math.exp(-dt * 5)); if (link > .985) link = 1;
  held = !reduced && pos > END - 8 && link < 1 && (held || link === 0) && seq.at(END); const hole = reduced ? 0 : step(END - 8, END - 1, pos) * link, showFrames = !reduced && (pos < END - .4 || held); $('reel').style.opacity = (out > .02 ? 1 - link : 1) * (1 - hole); $('viewer').style.opacity = reduced || held || pos < END - .4 ? 1 : link; // последний кадр ещё не загружен: 3D проявляется прямо из темноты
  if (showFrames) { life.update(dt, !introOn && near && Math.abs(pos - F.intro) < .05, leave); crisp.update(dt, pos, !introOn && idle > .12 && (near ? !leave : pos < END - 12)); if (crisp.list.length && near && !introOn && seq.loaded >= seq.total) life.refine(); if (!introOn || intro > 10) govern(now - last0); heavy = now - last0 > 75 && now - last0 < 400 ? heavy + 1 : Math.max(0, heavy - 1); last0 = now; if (heavy > 18 && seq.flow && !force) { heavy = 0; seq.plain(); } camera(dt, !introOn && idle > .25 && pos > F.intro - 1 && pos < F.dive); seq.draw(pos); snow(pos, dt, pos - prev); silt(pos, dt, pos - prev); } else if (snowOn) snow(pos, dt, 0); $('reel').style.visibility = showFrames ? '' : 'hidden'; // циферблат во весь экран растворяется в живой 3D-сцене
  if (viewer?.ready && (pos > END - 12 || reduced)) { viewer.on = out > .55; viewer.render(pos, reduced ? 1 : out, set, dt); }
  for (const c of caps) { const a = Math.min(step(c.a - 7, c.a, pos), 1 - step(c.b - 7, c.b, pos)) * (c.a < 0 ? step(14, 34, Math.max(pos, introOn ? intro : 99)) : 1); if (a !== c.v) { c.v = a; c.e.style.opacity = a; c.e.style.visibility = a ? '' : 'hidden'; } }
  const d = F.depth[clamp(Math.round(pos), 0, END)], g = clamp((pos - F.intro) / (F.dive - F.intro)); $('gaugeMark').style.top = $('gaugeText').style.top = `${g * 100}%`; $('gaugeMark').style.setProperty('--p', g); const tx = pos < F.intro + 3 ? 'Листайте' : d < -1.9 ? `${Math.round((-d - 1.8) * 4)} м до льда` : d < 1.6 ? 'Поверхность' : `${Math.round(d * 4)} м под водой`; if ($('gaugeText').textContent !== tx) $('gaugeText').textContent = tx;
  document.querySelector('.gauge').classList.toggle('off', pos > F.dive + 8); $('skip').classList.toggle('off', pos > F.dive + 14);
  const show = reduced || out > .55, a = reduced ? 1 : step(.55, .95, out); stage.style.setProperty('--o', reduced ? 1 : step(.1, .9, out).toFixed(3)); $('pName').style.opacity = (a * giant * .9 * (reduced ? 1 : link)).toFixed(3); $('pieceUi').style.opacity = a; if (show !== ui) { ui = show; $('pieceUi').inert = !show; $('pieceUi').style.pointerEvents = 'none'; for (const c of $('pieceUi').children) c.style.pointerEvents = show ? 'auto' : 'none'; if (show && viewer?.ready && !viewer.target && !viewer.free) viewer.go('whole'); }
}
const toStore = smooth => { const y = film.offsetTop + film.offsetHeight - vh; introOn = false; stage.style.transition = 'opacity .35s'; stage.style.opacity = 0; setTimeout(() => { scrollTo({ top: y, behavior: 'instant' }); pos = END; out = 1; ys = ya = TOTAL; yv = 0; stage.style.opacity = 1; $('piece').focus({ preventScroll: true }); }, smooth ? 340 : 0); };
$('skip').onclick = () => toStore(true); for (const a of document.querySelectorAll('a[href="#piece"]')) a.onclick = e => { e.preventDefault(); toStore(true); }; if (location.hash === '#piece') toStore(false);

// --- изделие в 3D
const sel = { dial: 'burgundy', case: 'gold' };
const pen = document.createElement('canvas').getContext('2d'); // имя модели за часами: длинное слово уменьшается, чтобы не заходить на список справа
function fitName() { const n = $('pName'), t = n.textContent; pen.font = `200 100px ${getComputedStyle(n).fontFamily}`; const w = pen.measureText(t).width - 3.5 * t.length, g = parseFloat(getComputedStyle($('pieceUi')).paddingLeft) || 18, side = innerWidth > 860 || innerWidth > innerHeight ? $('views').offsetWidth + g + 26 : g; n.style.setProperty('--fit', `${Math.floor((innerWidth - 2 * side) / w * 100)}px`); }
addEventListener('resize', fitName); document.fonts?.ready.then(fitName);
function paint() {
  const p = pieceOf(sel); $('pName').textContent = p.name; fitName(); stage.style.setProperty('--pic', `url("${new URL(`img/cat/${p.id}.webp`, document.baseURI)}")`); $('viewer').setAttribute('aria-label', `${nameOf(sel)} в 3D. Потяните, чтобы повернуть.`); $('pPrice').textContent = money(price(sel)); $('pLine').textContent = `${p.line}.`; $('dialName').textContent = DIALS[sel.dial].name; $('caseName').textContent = CASES[sel.case].name; viewer?.ready && viewer.style(sel.dial, sel.case);
  for (const [id, key, map] of [['dials', 'dial', DIALS], ['cases', 'case', CASES]]) { const box = $(id); if (!box.children.length) for (const k in map) { const b = document.createElement('button'); b.type = 'button'; b.title = map[k].name; b.setAttribute('aria-label', map[k].name); b.style.setProperty('--c', map[k].c); b.dataset.k = k; b.onclick = () => { sel[key] = k; paint(); }; box.append(b); } for (const b of box.children) b.setAttribute('aria-pressed', b.dataset.k === sel[key]); }
}
const look = k => { if (!viewer?.ready) return; viewer.go(k); giant = k === 'whole' ? 1 : 0; $('pieceUi').classList.toggle('close', k !== 'whole'); for (const c of $('views').children) c.setAttribute('aria-pressed', c.dataset.k === k); };
paint();
const { add } = shop(p => { sel.dial = p.dial; sel.case = p.case; paint(); look('whole'); toStore(true); }, reduced); $('addPiece').onclick = () => add(sel);
// --- спокойная версия без анимации
if (reduced) { const s = $('still'), q = set, S = [[F.intro, 'Турбийон «Полынья»', 'Названы в честь открытой воды, которая не замерзает среди морского льда.'], [128, 'Одно озеро. Одно падение.', 'Лёд стоит четырнадцать часов и прозрачен, как оконное стекло.'], [260, 'ТОЧНОСТЬ БЕЗ ПРЕДЕЛОВ.', 'Созданы, чтобы выдержать время. Задуманы, чтобы его превзойти.']]; s.hidden = false; film.before(s); S.forEach(([f, h, p], k) => { const g = document.createElement('figure'), i = new Image(), c = document.createElement('figcaption'), t = document.createElement(k ? 'h2' : 'h1'), l = document.createElement('p'); i.src = `frames/${q}/${String(f).padStart(3, '0')}.webp`; i.alt = ''; t.textContent = h; l.textContent = p; c.append(t, l); g.append(i, c); s.append(g); }); }
requestAnimationFrame(tick); window.__film = { get pos() { return pos; }, get out() { return out; }, seq, life, get viewer() { return viewer; } };
// --- 3D грузится, не мешая фильму
const boot = async () => { try { const { Viewer, VIEWS } = await import('./viewer.js'); viewer = new Viewer($('viewer'), F, () => introOn || pos < F.deep && Math.abs(yv) > .04); viewer.onLost = x => document.documentElement.classList.toggle('no3d', x); await viewer.load(); for (const k in VIEWS) { const b = document.createElement('button'); b.type = 'button'; b.textContent = VIEWS[k].name; b.dataset.k = k; b.setAttribute('aria-pressed', k === 'whole'); b.onclick = () => look(k); $('views').append(b); } viewer.onFree = () => { for (const c of $('views').children) c.setAttribute('aria-pressed', false); }; if (ui || reduced) viewer.go('whole'); paint(); } catch (e) { stage.classList.add('no3d'); console.error('3D', e); document.documentElement.classList.add('no3d'); } };
if (reduced || location.hash === '#piece') boot(); else { let wait = 0; const w = setInterval(() => { if (introOn && stall < 5 || light && !seq.fed && pos < F.deep && wait++ < 200) return; clearInterval(w); setTimeout(boot, 350); }, 100); } // сначала фильм появляется целиком, потом готовится 3D
