// Каталог, фильтр и корзина. Данные о моделях лежат в data.js.
import { order } from './order.js';
import { DIALS, CASES, PIECES, pieceOf, price, money, what, titleOf, cap } from './data.js';
const $ = id => document.getElementById(id), el = (t, o = {}, ...c) => { const e = Object.assign(document.createElement(t), o); e.append(...c); return e; };
export const nameOf = titleOf;
export function shop(open, reduced) {
  const card = p => {
    const img = el('img', { src: `img/cat/${p.id}-m.webp`, srcset: `img/cat/${p.id}-s.webp 480w, img/cat/${p.id}-m.webp 960w, img/cat/${p.id}.webp 1600w`, sizes: '(max-width:860px) 100vw, 56vw', alt: `«${p.name}»: ${what(p)}, ${p.where}`, loading: 'lazy', width: 960, height: 1200 });
    const pic = el('button', { type: 'button', className: 'pic', onclick: () => open(p) }, img); pic.setAttribute('aria-label', `«${p.name}», посмотреть в 3D`);
    const see = el('button', { type: 'button', className: 'link see', textContent: 'Посмотреть в 3D', onclick: () => open(p) }), buy = el('button', { type: 'button', className: 'link', textContent: 'В корзину', onclick: () => add(p) }); buy.setAttribute('aria-label', `«${p.name}», добавить в корзину`); see.setAttribute('aria-label', `«${p.name}», посмотреть в 3D`);
    const a = el('article', {}, pic, el('div', { className: 'txt' }, el('h3', { textContent: p.name }), el('b', { textContent: money(price(p)) }), el('p', { textContent: p.line }), el('p', { className: 'small', textContent: cap(what(p)) }), el('div', { className: 'acts' }, see, buy))); a.style.viewTransitionName = `w-${p.id}`; return a;
  };
  const cards = new Map(PIECES.map(p => [p, card(p)])), fill = (id, L) => $(id).append(...L.map(([value, textContent]) => el('option', { value, textContent })));
  fill('fDial', [['', 'с любым циферблатом'], ...Object.entries(DIALS).map(([k, d]) => [k, d.with])]);
  fill('fCase', [['', 'в любом корпусе'], ...Object.entries(CASES).map(([k, c]) => [k, c.in])]);
  fill('fSort', [['', 'по порядку коллекции'], ['up', 'сначала дешевле'], ['down', 'сначала дороже'], ['az', 'по названию']]);
  const ruler = document.createElement('canvas').getContext('2d');  // список шириной ровно в выбранные слова, чтобы фраза читалась
  const fit = () => { for (const id of ['fDial', 'fCase', 'fSort']) { const s = $(id); ruler.font = getComputedStyle(s).font; s.style.width = `${Math.ceil(ruler.measureText(s.selectedOptions[0].textContent).width) + 6}px`; } };
  const count = new Intl.PluralRules('ru');
  const show = () => {
    const d = $('fDial').value, c = $('fCase').value, o = $('fSort').value; let L = PIECES.filter(p => (!d || p.dial === d) && (!c || p.case === c));
    if (o === 'az') L.sort((a, b) => a.name.localeCompare(b.name, 'ru')); else if (o) L.sort((a, b) => (price(a) - price(b)) * (o === 'up' ? 1 : -1));
    $('grid').replaceChildren(...L.map(p => cards.get(p))); $('count').textContent = `${L.length} ${{ one: 'модель', few: 'модели' }[count.select(L.length)] ?? 'моделей'}`;
  };
  $('ask').onsubmit = e => e.preventDefault(); $('ask').onchange = () => { fit(); if (document.startViewTransition && !reduced) { const t = document.startViewTransition(show); for (const q of [t.ready, t.finished]) q.catch(() => {}); } else show(); };
  show(); fit(); document.fonts?.ready.then(fit); addEventListener('resize', fit);

  // корзина хранится только в этом браузере
  let bag = []; try { bag = JSON.parse(localStorage.getItem('verglas-bag') || '[]').filter(b => DIALS[b.dial] && CASES[b.case] && b.n > 0); } catch { bag = []; }
  function add(p) { const b = bag.find(b => b.dial === p.dial && b.case === p.case); b ? b.n++ : bag.push({ dial: p.dial, case: p.case, n: 1 }); draw(); $('bag').open || $('bag').showModal(); }
  function draw() {
    try { localStorage.setItem('verglas-bag', JSON.stringify(bag)); } catch { /* приватный режим */ }
    $('bagCount').textContent = bag.reduce((s, b) => s + b.n, 0); $('bagTotal').textContent = money(bag.reduce((s, b) => s + b.n * price(b), 0)); $('toOrder').disabled = !bag.length;
    $('bagList').replaceChildren(...(bag.length ? bag.map((b, k) => { const step = (d, sign, say) => { const q = el('button', { type: 'button', textContent: sign, onclick: () => { b.n += d; if (b.n < 1) bag.splice(k, 1); draw(); $('bagList').children[k]?.querySelectorAll('.qty button')[d > 0 ? 1 : 0]?.focus(); } }); q.setAttribute('aria-label', say); q.disabled = b.n + d > 9; return q; }; return el('li', {}, el('img', { className: 'th', src: `img/cat/${pieceOf(b).id}-s.webp`, alt: '' }), el('div', {}, el('b', { textContent: nameOf(b) }), el('span', { className: 'small', textContent: cap(what(b)) }), el('span', { textContent: money(b.n * price(b)) })), el('div', { className: 'qty' }, step(-1, '−', b.n > 1 ? `${nameOf(b)}: на одни меньше` : `${nameOf(b)}: убрать из корзины`), el('output', { textContent: b.n }), step(1, '+', `${nameOf(b)}: ещё одни`))); }) : [el('li', { className: 'empty', textContent: 'В корзине пока пусто. Выберите часы в каталоге, и они появятся здесь.' })]));
  }
  draw(); $('bagOpen').onclick = () => $('bag').showModal(); $('bagClose').onclick = () => $('bag').close(); $('bag').onclick = e => { if (e.target === $('bag')) $('bag').close(); };
  const checkout = order({ items: () => bag, clear() { bag = []; draw(); } }); $('toOrder').onclick = () => { $('bag').close(); checkout.open(); };
  return { add };
}
