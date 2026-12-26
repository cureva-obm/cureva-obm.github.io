// Оформление заказа: доставка, контакты, оплата, номер заказа, список заказов покупателя и стол владельца магазина.
// Условия доставки, способы оплаты и адреса подключений лежат в STORE (data.js).
import { CURRENCY, STORE, STATES, pieceOf, price, money, what, titleOf, cap } from './data.js';
const $ = id => document.getElementById(id), el = (t, o = {}, ...c) => { const e = Object.assign(document.createElement(t), o); e.append(...c); return e; };
const CODES = 'AD AE AF AG AI AL AM AO AR AT AU AW AZ BA BB BD BE BF BG BH BI BJ BM BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO CR CU CV CW CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GT GU GW GY HK HN HR HT HU ID IE IL IM IN IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH MK ML MM MN MO MP MQ MR MT MU MV MW MX MY MZ NA NC NE NG NI NL NO NP NR NZ OM PA PE PF PG PH PK PL PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA VC VE VG VI VN VU WS XK YE YT ZA ZM ZW'.split(' ');
const RU = { courier: 'Курьером', hand: 'Привезёт мастер', collect: 'Заберёт лично', card: 'картой', transfer: 'банковским переводом', receipt: 'при получении' };
// заказы, оформленные до перехода на рубли, валюту не хранили: они в долларах
const paid = o => money(o.total, o.currency ?? 'USD'), digits = s => s.replace(/\D/g, '');
const wait = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);

// --- Хранилище заказов: у каждого покупателя своя запись, чужие видит только владелец магазина
let base = null; const store = () => base ||= (async () => {
  if (!window.claude?.use) return null; const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]); const id = await user?.id(), owner = (await user?.isOwner()) ?? false; if (!db || !id) return null; const mine = db.doc(`orders/${id}`);
  return { owner,
    async save(o) {
      const list = { [o.no]: o }; try { await mine.update({ list }); return; } catch (e) { if (e.code !== 'invalid_argument') throw e; } // записи ещё нет или писать нельзя
      const s = await mine.get(); if (s.exists) throw new Error('refused'); await mine.set({ by: id, list });
    },
    mine: (ok, no) => mine.onSnapshot(s => ok(s.exists ? Object.values(s.data().list || {}) : [], s.metadata.fromCache), no),
    all: (ok, no) => db.collection('orders').onSnapshot(q => ok(q.docs.flatMap(d => Object.values(d.data().list || {}).map(o => ({ ...o, by: d.id }))), q.metadata.fromCache), no),
    state: (o, state) => db.doc(`orders/${o.by}`).update({ list: { [o.no]: { state } } })
  };
})().catch(() => { base = null; return null; });
async function send(o) {
  if (STORE.endpoint) { const r = await wait(fetch(STORE.endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) }), 20000); if (!r.ok) throw new Error(r.status); return; }
  const s = await wait(store(), 15000); if (!s) throw new Error('nowhere'); await wait(s.save(o), 20000);
}

export function order(bag) {                         // bag: { items(), clear(), close() }
  const D = $('order'), form = $('orderForm'), I = form.elements, steps = [...form.querySelectorAll('.st')]; let cur = 0, no = '', busy = false, stop = null;
  if (STORE.live) for (const e of document.querySelectorAll('.preview')) e.remove();
  const names = new Intl.DisplayNames(['ru'], { type: 'region' });
  I.country.append(el('option', { value: '', textContent: 'Выберите страну' }), ...CODES.map(c => [c, names.of(c)]).sort((a, b) => a[1].localeCompare(b[1], 'ru')).map(([value, textContent]) => el('option', { value, textContent })));
  I.wrist.append(el('option', { value: '', textContent: 'Не знаю, помогите измерить' }), ...Array.from({ length: 15 }, (_, k) => (14 + k * .5)).map(v => el('option', { value: v, textContent: `${String(v).replace('.', ',')} см` })));
  const picks = (box, name, map, side) => $(box).append(...Object.entries(map).map(([value, w], k) => el('label', { className: 'pick' }, el('input', { type: 'radio', name, value, checked: !k }), el('span', {}, el('b', { textContent: w.name }), el('small', { textContent: w.line })), el('i', { textContent: side(w) }))));
  picks('ways', 'way', STORE.ways, w => w.cost ? money(w.cost) : 'Бесплатно'); picks('pays', 'pay', STORE.pays, () => '');

  // черновик живёт до закрытия вкладки, чтобы случайное обновление страницы ничего не стёрло
  const KEY = 'verglas-order', keep = () => { try { sessionStorage.setItem(KEY, JSON.stringify(Object.fromEntries(new FormData(form)))); } catch { /* приватный режим */ } };
  try { for (const [k, v] of Object.entries(JSON.parse(sessionStorage.getItem(KEY) || '{}'))) if (I[k]) I[k].value = v; } catch { /* черновика нет */ }

  const way = () => STORE.ways[I.way.value], sum = () => bag.items().reduce((s, b) => s + b.n * price(b), 0) + way().cost;
  // --- проверка полей: ошибка пишется под полем, когда из него вышли
  const CHECK = {
    country: v => v ? '' : 'Выберите страну', city: v => v.trim() ? '' : 'Укажите город', street: v => v.trim() ? '' : 'Укажите улицу и дом',
    name: v => v.trim().length > 1 ? '' : 'Укажите имя получателя', phone: v => { const n = digits(v).length; return n >= 8 && n <= 15 && !/[^\d\s()+.-]/.test(v) ? '' : n ? 'Проверьте номер: нужно от 8 до 15 цифр вместе с кодом страны' : 'Укажите телефон, чтобы договориться о доставке'; },
    email: v => !v.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? '' : 'Проверьте адрес почты'
  };
  function check(k) {
    const f = I[k], msg = way().address || !f.closest('.addr') ? CHECK[k](f.value) : ''; let e = f.parentNode.querySelector('.err'); if (msg && !e) { e = el('em', { className: 'err', id: `err-${k}` }); f.after(e); } if (e) e.textContent = msg;
    if (msg) { f.setAttribute('aria-invalid', 'true'); f.setAttribute('aria-describedby', `err-${k}`); } else { f.removeAttribute('aria-invalid'); f.removeAttribute('aria-describedby'); } return !msg;
  }
  const valid = k => { const bad = Object.keys(CHECK).filter(n => steps[k].contains(I[n]) && !check(n)); if (bad[0]) I[bad[0]].focus(); return !bad.length; };
  form.addEventListener('focusout', e => { const k = e.target.name; if (CHECK[k] && (e.target.value || e.target.hasAttribute('aria-invalid'))) check(k); });
  form.addEventListener('input', e => { if (e.target.hasAttribute('aria-invalid')) check(e.target.name); keep(); }); form.addEventListener('change', () => { keep(); draw(); });

  const said = [() => way().address ? [way().name, I.street.value, I.city.value, I.country.selectedOptions[0].textContent].filter(Boolean).join(', ') : way().name, () => [I.name.value.trim(), I.phone.value.trim(), I.email.value.trim()].filter(Boolean).join(', '), () => ''];
  function draw() {
    const L = bag.items(), many = L.reduce((s, b) => s + b.n, 0), first = L[0] && pieceOf(L[0]); if (first) { $('sumPic').src = `img/cat/${first.id}.webp`; $('sumPic').srcset = `img/cat/${first.id}-s.webp 480w, img/cat/${first.id}-m.webp 960w, img/cat/${first.id}.webp 1600w`; $('sumPic').sizes = '(max-width:860px) 120px, 42vw'; }
    $('sumList').replaceChildren(...L.map(b => el('li', {}, el('b', { textContent: `${titleOf(b)}${b.n > 1 ? ` × ${b.n}` : ''}` }), el('span', { textContent: cap(what(b)) }), el('i', { textContent: money(b.n * price(b)) }))));
    $('sumWay').textContent = way().cost ? money(way().cost) : 'Бесплатно'; $('sumTotal').textContent = money(sum()); $('addr').hidden = !way().address; $('place').textContent = busy ? 'Оформляем заказ' : `Оформить заказ, ${money(sum())}`; $('place').disabled = busy;
    steps.forEach((s, k) => { s.classList.toggle('open', k === cur); s.classList.toggle('past', k < cur); s.querySelector('.in').inert = k !== cur; const b = s.querySelector('.again'); b.disabled = k >= cur; b.title = k < cur ? 'Изменить' : ''; k === cur ? s.setAttribute('aria-current', 'step') : s.removeAttribute('aria-current'); s.querySelector('.said').textContent = k < cur ? said[k]() : ''; }); return many;
  }
  function go(k, focus = true) { cur = k; draw(); if (focus) { const f = steps[k].querySelector('.in input:checked, .in input:not([type=radio]), .in select'); f?.focus({ preventScroll: true }); const r = steps[k].getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) steps[k].scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); } }
  steps.forEach((s, k) => { s.querySelector('.again').onclick = () => go(k); const n = s.querySelector('.next'); if (n) n.onclick = () => valid(k) && go(k + 1); });

  const mode = (m, title) => { D.dataset.mode = m; stop?.(); stop = null; form.hidden = m !== 'form'; $('orderDone').hidden = m !== 'done'; $('orderMine').hidden = m !== 'list'; $('orderTitle').textContent = title; if (!D.open) D.showModal(); D.querySelector('.flow').scrollTop = 0; };
  form.onsubmit = async e => {
    e.preventDefault(); if (busy) return; if (cur < 2) { valid(cur) && go(cur + 1); return; } for (const k of [0, 1]) if (!valid(k)) { go(k, false); valid(k); return; }
    const v = k => I[k].value.trim(), W = way(); no ||= `${STORE.prefix}-${Array.from(crypto.getRandomValues(new Uint8Array(6)), b => '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'[b % 32]).join('')}`;
    const o = { no, at: new Date().toISOString(), state: 'new', items: bag.items().map(b => ({ id: pieceOf(b).id, name: pieceOf(b).name, dial: b.dial, case: b.case, n: b.n, price: price(b) })), way: I.way.value, cost: W.cost, total: sum(), currency: CURRENCY, name: v('name'), phone: v('phone'), email: v('email'), wrist: I.wrist.value, address: W.address ? { country: I.country.selectedOptions[0].textContent, code: I.country.value, city: v('city'), zip: v('zip'), street: v('street'), flat: v('flat') } : null, pay: I.pay.value, note: v('note') };
    busy = true; $('orderFail').textContent = ''; draw();
    try { await send(o); } catch (err) {
      if (['nowhere', 'refused', 'invalid_argument', 'permission_denied'].includes(err.code ?? err.message) && posts(o).length) { busy = false; draw(); finish(o, posts(o)); return; } // хранилища нет или гостю нельзя писать: заказ уходит в мессенджер
      $('orderFail').textContent = err.message === 'nowhere' || err.message === 'refused' || err.code === 'invalid_argument' ? 'Эта копия магазина не принимает заказы: ничего не отправлено и деньги не списаны. Ваши данные остались в форме.' : 'Заказ не отправился, деньги не списаны. Проверьте интернет и нажмите кнопку ещё раз.'; busy = false; draw(); return;
    }
    busy = false; done(); finish(o);
  };
  const done = () => { no = ''; bag.clear(); try { sessionStorage.removeItem(KEY); } catch { /* приватный режим */ } form.reset(); cur = 0; };
  // заказ словами: для Telegram и WhatsApp, если их адреса указаны в STORE
  function posts(o) {
    const t = [`Заказ ${o.no}`, ...o.items.map(b => `${titleOf(b)}, ${what(b)}, ${b.n} шт.`), `Итого: ${paid(o)}, ${STORE.pays[o.pay].name.toLowerCase()}`, `Получатель: ${[o.name, o.phone, o.email].filter(Boolean).join(', ')}`, `${STORE.ways[o.way].name}${o.address ? `: ${place(o.address).replace(/\n/g, ', ')}` : ''}`, o.wrist && `Запястье: ${String(o.wrist).replace('.', ',')} см`, o.note && `Пожелание: ${o.note}`].filter(Boolean).join('\n'), q = encodeURIComponent(t);
    return [STORE.telegram && ['Отправить в Telegram', `https://t.me/${STORE.telegram}?text=${q}`], STORE.whatsapp && ['Отправить в WhatsApp', `https://wa.me/${STORE.whatsapp}?text=${q}`]].filter(Boolean);
  }
  function finish(o, by) {
    mode('done', by ? 'Осталось отправить заказ' : `Спасибо, ${o.name.split(/\s+/)[0]}`); $('doneSend').hidden = !by; $('doneMine').hidden = !!by; $('doneSend').replaceChildren(...(by || []).map(([textContent, href]) => el('a', { className: 'cta', target: '_blank', rel: 'noopener', textContent, href, onclick: done }))); $('doneNo').textContent = o.no; const P = STORE.pays[o.pay], card = o.pay === 'card' && STORE.cardPage.startsWith('https://');
    $('doneText').textContent = by ? 'Заказ собран, но магазин его ещё не получил. Нажмите кнопку: сообщение уже написано, останется его отправить.' : card ? P.after : !STORE.live ? 'Заказ сохранён. Это предварительная версия магазина: деньги не спишутся и часы не отправятся.' : o.pay === 'card' ? `Заказ принят. Мы позвоним по номеру ${o.phone} и договоримся об оплате картой.` : `Заказ принят. ${P.after}`;
    $('payNow').hidden = !card || !!by; if (card) { $('payNow').href = STORE.cardPage.replace('{order}', encodeURIComponent(o.no)).replace('{amount}', o.total); $('payNow').textContent = `Оплатить картой ${paid(o)}`; }
    $('doneList').replaceChildren(...[['Часы', o.items.map(b => `${titleOf(b)}, ${what(b)}${b.n > 1 ? `, ${b.n} шт.` : ''}`).join('\n')], [STORE.ways[o.way].name, o.address ? place(o.address) : 'Позвоним и договоримся о времени и месте'], ['Контакты', [o.name, o.phone, o.email].filter(Boolean).join('\n')], ['Итого', `${paid(o)}, ${P.name.toLowerCase()}`]].map(([a, b]) => el('div', {}, el('dt', { textContent: a }), el('dd', { textContent: b })))); $('orderTitle').focus();
  }
  const place = a => [[a.street, a.flat].filter(Boolean).join(', '), [a.zip, a.city].filter(Boolean).join(' '), a.country].filter(Boolean).join('\n');

  // --- списки: заказы покупателя и, для владельца, заказы всех покупателей
  const when = (o, l) => new Date(o.at).toLocaleString(l, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  async function list(desk) {
    mode('list', desk ? 'Заказы покупателей' : 'Ваши заказы'); const box = $('mineList'), say = t => box.replaceChildren(el('li', { className: 'empty', textContent: t })), T = desk ? ['Загружаю заказы', 'Заказов пока нет. Новые появятся здесь сразу после оформления.', 'Заказы не загрузились. Закройте список и откройте его снова.'] : ['Загружаем ваши заказы', 'Заказов пока нет. Когда вы оформите первый, здесь будет видно, что с ним происходит.', 'В этой копии магазина заказы посмотреть нельзя.']; say(T[0]);
    let s = null; try { s = await wait(store(), 15000); } catch { /* хранилище не ответило */ } if (D.dataset.mode !== 'list') return; if (!s) { say(T[2]); return; } const slow = setTimeout(() => say(T[2]), 12000), rows = new Map();
    stop = (desk ? s.all : s.mine)((L, cache) => {
      if (cache && !L.length) return; clearTimeout(slow); L.sort((a, b) => a.at < b.at ? 1 : -1); if (!L.length) { say(T[1]); return; }
      box.replaceChildren(...L.map(o => { const r = rows.get(o.no), k = JSON.stringify(o); if (r && r.k === k) return r.e; const e = desk ? deskRow(o, s) : mineRow(o); rows.set(o.no, { k, e }); return e; }));
    }, () => { clearTimeout(slow); say(T[2]); });
  }
  const thumb = o => el('img', { className: 'th', src: `img/cat/${pieceOf(o.items[0])?.id ?? 'polynya'}-s.webp`, alt: '' }), goods = o => o.items.map(b => `${titleOf(b)}, ${what(b)}${b.n > 1 ? ` × ${b.n}` : ''}`).join('\n');
  const mineRow = o => el('li', {}, thumb(o), el('div', {}, el('b', { textContent: o.no }), el('span', { textContent: `${when(o, 'ru-RU')}\n${goods(o)}` })), el('div', { className: 'end' }, el('b', { textContent: STATES[o.state]?.[0] ?? '' }), el('span', { textContent: paid(o) })));
  function deskRow(o, s) {
    const pick = el('select', {}, ...Object.entries(STATES).map(([value, t]) => el('option', { value, textContent: t[1], selected: value === o.state }))), err = el('span', { className: 'fail' }); pick.setAttribute('aria-label', `Состояние заказа ${o.no}`);
    pick.onchange = async () => { pick.disabled = true; err.textContent = ''; try { await s.state(o, pick.value); } catch { pick.value = o.state; err.textContent = 'Не сохранилось, попробуйте ещё раз'; } pick.disabled = false; };
    const tel = el('a', { href: `tel:${o.phone.trim().startsWith('+') ? '+' : ''}${digits(o.phone)}`, textContent: o.phone }), who = el('span', {}, `${o.name}\n`, tel, ...(o.email ? ['\n', el('a', { href: `mailto:${encodeURIComponent(o.email).replace('%40', '@')}`, textContent: o.email })] : []));
    return el('li', { className: 'desk' }, thumb(o), el('div', {}, el('b', { textContent: o.no }), el('span', { textContent: `${when(o, 'ru-RU')}\n${goods(o)}${o.wrist ? `\nЗапястье ${String(o.wrist).replace('.', ',')} см` : ''}` })), el('div', {}, who, el('span', { textContent: `${RU[o.way] ?? o.way}${o.address ? `\n${place(o.address)}` : ''}${o.note ? `\nПожелание: ${o.note}` : ''}` })), el('div', { className: 'end' }, el('b', { textContent: paid(o) }), el('span', { textContent: `Оплата ${RU[o.pay] ?? o.pay}` }), pick, err));
  }
  $('mineOpen').onclick = $('doneMine').onclick = () => list(false); $('deskOpen').onclick = () => list(true); $('orderClose').onclick = () => D.close(); D.addEventListener('close', () => { stop?.(); stop = null; });
  setTimeout(() => store().then(s => { if (s?.owner) $('deskOpen').hidden = false; }), 2500);
  return { open() { store(); mode('form', 'Оформление заказа'); go(0, false); $('orderTitle').focus(); } };
}
