// Коллекция. Названия, характеристики и цены демонстрационные: меняются здесь.
export const DIALS = {
  burgundy: { name: 'бордовый', with: 'с бордовым циферблатом', c: '#6b1022' },
  obsidian: { name: 'обсидиановый', with: 'с обсидиановым циферблатом', c: '#17171a' },
  glacier: { name: 'льдисто-голубой', with: 'с льдисто-голубым циферблатом', c: '#3d7f9c' },
  ivory: { name: 'слоновая кость', with: 'с циферблатом цвета слоновой кости', c: '#e4d9c3' }
};
export const CASES = {
  gold: { name: 'золото цвета шампань', in: 'в золоте цвета шампань', c: '#d3a878', metal: [0.86, 0.67, 0.445], accent: [0.86, 0.67, 0.445], add: 0 },
  steel: { name: 'сталь', in: 'в стали', c: '#a9adb3', metal: [0.62, 0.63, 0.65], accent: [0.72, 0.73, 0.75], add: -1700000 },
  black: { name: 'чёрная керамика', in: 'в чёрной керамике', c: '#2a2a2d', metal: [0.035, 0.035, 0.038], accent: [0.86, 0.67, 0.445], add: -1150000 }
};
export const CURRENCY = 'RUB';
export const BASE_PRICE = 6400000; // рубли; пересчитано из 78 000 $ по курсу Банка России 82,05 на 25.12.2026 и округлено
// where: в каком льду снята модель (для подписи к фотографии)
export const PIECES = [
  { id: 'polynya', name: 'Полынья', dial: 'burgundy', case: 'gold', line: 'Открытая вода, которая не замерзает среди морского льда', where: 'среди голубых кристаллов льда' },
  { id: 'rime', name: 'Изморозь', dial: 'glacier', case: 'gold', line: 'Иней, который растёт навстречу ветру', where: 'наполовину в свежем снегу' },
  { id: 'moulin', name: 'Мулен', dial: 'glacier', case: 'black', line: 'Колодец, по которому талая вода уходит в глубь ледника', where: 'вмёрзли в чёрный озёрный лёд' },
  { id: 'nunatak', name: 'Нунатак', dial: 'obsidian', case: 'steel', line: 'Вершина, оставшаяся стоять над ледяным щитом', where: 'наполовину в свежем снегу' },
  { id: 'firn', name: 'Фирн', dial: 'ivory', case: 'gold', line: 'Снег, который пережил лето', where: 'среди светлых кристаллов льда' },
  { id: 'nilas', name: 'Нилас', dial: 'burgundy', case: 'steel', line: 'Молодой морской лёд, такой тонкий, что гнётся на волне', where: 'вмёрзли в чёрный озёрный лёд' },
  { id: 'growler', name: 'Гроулер', dial: 'burgundy', case: 'black', line: 'Осколок айсберга, который слышно раньше, чем видно', where: 'наполовину в снегу, в сумерках' },
  { id: 'frazil', name: 'Шуга', dial: 'glacier', case: 'steel', line: 'Ледяные иглы, которые рождаются в бегущей воде', where: 'среди голубых кристаллов льда' },
  { id: 'serac', name: 'Серак', dial: 'obsidian', case: 'gold', line: 'Ледяная башня на краю ледника', where: 'вмёрзли в чёрный озёрный лёд' },
  { id: 'sastrugi', name: 'Заструги', dial: 'ivory', case: 'black', line: 'Гребни, которые ветер вырезает в снегу', where: 'наполовину в свежем снегу' },
  { id: 'brinicle', name: 'Сталактит', dial: 'obsidian', case: 'black', line: 'Ледяная сосулька, которая растёт под водой', where: 'среди тёмных кристаллов льда' },
  { id: 'neve', name: 'Наст', dial: 'ivory', case: 'steel', line: 'Снег, который подтаял и схватился коркой', where: 'вмёрзли в чёрный озёрный лёд' }
];
export const what = s => `${DIALS[s.dial]?.name ?? s.dial} циферблат, ${CASES[s.case]?.name ?? s.case}`.replace('слоновая кость циферблат', 'циферблат цвета слоновой кости'), titleOf = s => `Турбийон «${pieceOf(s)?.name ?? s.name}»`, cap = t => t[0].toUpperCase() + t.slice(1);
export const pieceOf = s => PIECES.find(p => p.dial === s.dial && p.case === s.case);
export const price = p => BASE_PRICE + CASES[p.case].add;
export const money = (n, currency = CURRENCY) => new Intl.NumberFormat('ru-RU', { style: 'currency', currency, currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }).format(n);

// --- Магазин: всё, что меняется при запуске
export const STORE = {
  live: false,        // true, когда магазин принимает настоящие заказы: пометки о предпросмотре исчезнут
  prefix: 'VG',       // начало номера заказа
  url: 'https://cureva-obm.github.io/verglas/', // открытый адрес сайта: на него ведёт QR-код, когда страницу смотрят внутри claude.ai
  telegram: '',       // имя в Telegram без @: сюда покупатель отправляет готовый заказ, если сайт не может сохранить его сам
  whatsapp: '',       // или номер WhatsApp с кодом страны, только цифры
  cardPage: '',       // страница оплаты банка или платёжной системы, например 'https://pay.example.com/?order={order}&amount={amount}'
  endpoint: '',       // куда отправлять заказ (POST, JSON), если сайт стоит на своём хостинге
  ways: {
    courier: { name: 'Курьером со страховкой', line: 'До двери, под подпись. От трёх до пяти дней.', cost: 0, address: true },
    hand: { name: 'Привезёт мастер', line: 'Часовщик приедет лично и подгонит браслет. От семи до десяти дней.', cost: 53000, address: true },
    collect: { name: 'Самовывоз', line: 'О времени и месте договоримся по телефону.', cost: 0, address: false }
  },
  pays: {
    card: { name: 'Картой', line: 'Вы платите на защищённой странице банка. Номер карты мы не видим.', after: 'Осталось оплатить заказ картой.' },
    transfer: { name: 'Банковским переводом', line: 'Пришлём счёт и придержим часы на пять дней.', after: 'Мы пришлём счёт и придержим часы на пять дней.' },
    receipt: { name: 'При получении', line: 'Картой, когда часы уже у вас в руках.', after: 'Вы заплатите картой, когда получите часы.' }
  }
};
export const STATES = { new: ['Принят', 'Новый'], confirmed: ['Подтверждён', 'Подтверждён'], paid: ['Оплачен', 'Оплачен'], sent: ['В пути', 'Отправлен'], delivered: ['Доставлен', 'Доставлен'], cancelled: ['Отменён', 'Отменён'] };

// запрос с повтором: в мобильной сети он может оборваться
export const grab = async (u, n = 4) => { for (let k = 1; ; k++) try { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r; } catch (e) { if (k >= n) throw e; await new Promise(z => setTimeout(z, 400 * k * k)); } };
export const touch = matchMedia('(pointer:coarse)').matches;
export const light = /[?&]light/.test(location.search) || touch && /Android|Harmony/i.test(navigator.userAgent) && !/[?&]full/.test(location.search); // Android: лёгкий фильм в движении, полный кадр при остановке
