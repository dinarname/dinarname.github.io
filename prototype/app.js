const root = document.querySelector('#app');
const scenario = document.querySelector('#scenario');
const areas = [
  ['spb', 'Санкт-Петербург', 3, 'СПб Петербург Питер'],
  ['priozersk', 'Приозерск', 1],
  ['toksovo', 'Токсово', 1],
  ['sortavala', 'Сортавала', 2],
  ['vyborg', 'Выборг', 3],
  ['moscow-oblast', 'Московская область', 5, 'Подмосковье МО'],
  ['petrozavodsk', 'Петрозаводск', 2],
  ['losevo', 'Лосево', 2],
  ['lahdenpohja', 'Лахденпохья', 1],
  ['kazan', 'Казань', 1],
  ['samara', 'Самара', 1],
  ['nizhny-novgorod', 'Нижний Новгород', 1],
  ['ufa', 'Уфа', 1],
  ['ekaterinburg', 'Екатеринбург', 1, 'Екб'],
  ['krasnodar', 'Краснодар', 1],
];
const stations = Object.fromEntries(areas.flatMap(([area, city, count, aliases = '']) =>
  Array.from({ length: count }, (_, i) => {
    const id = count === 1 ? area : area + '-' + (i + 1);
    return [id, {
      area, aliases, open: true,
      timeZone: { samara:'Europe/Samara', ufa:'Asia/Yekaterinburg', ekaterinburg:'Asia/Yekaterinburg' }[area] || 'Europe/Moscow',
      name: count === 1 ? city : city + ' · Точка ' + (i + 1),
      description: id === 'toksovo' ? 'Ближайшая к городу точка проката ВОЗЬМИКАЯК в Токсово.' : '',
      address: id === 'toksovo' ? 'ул. Офицерская, 2Д' : 'Демонстрационная точка',
    }];
  }),
));
stations.demo = { name: 'Озёрная · демоточка', address: 'Учебная локация', open: false };
const types = [['Одноместный каяк', 2500, 1000, 4], ['Двухместный каяк', 3000, 1300, 2]];
const localToday = (timeZone = 'Europe/Moscow') =>
  new Intl.DateTimeFormat('sv-SE', { timeZone }).format(new Date());
const today = localToday();
const initial = () => ({
  station: '', date: today, counts: [1, 0], hours: 2, start: null,
  promo: false, adjusted: false, status: '', order: null, excluded: null, paidOrders: [],
});
const key = 'vozmikayak-demo-v1';
let state = initial();
try { state = { ...state, ...JSON.parse(sessionStorage.getItem(key)) }; } catch { /* New session */ }
let message = '';
let filter = '';
let selectedArea = '';
let map = window.matchMedia('(min-width: 769px)').matches;
let near = false;

let contacts = { name: 'Демо', tel: '+7 000 000-00-00', email: 'guest@example.test' };
let checks = [false, false, false];
let timer;
const money = n => new Intl.NumberFormat('ru-RU').format(n) + ' ₽';
const clock = h => String(h).padStart(2,'0') + ':00';
const save = () => { try { sessionStorage.setItem(key, JSON.stringify(state)); } catch { /* In-memory demo */ } };
const action = (name, label, value = '', extra = '') =>
  `<button type="button" data-action="${name}" data-value="${value}" ${extra}>${label}</button>`;
const note = value => value ? `<p class="note" role="status">${value}</p>` : '';
const screen = () => location.hash.slice(1) || (qr ? 'booking' : 'home');
const go = page => { save(); if (screen() === page && location.hash) render(); else location.hash = page; };
function selectStation(station) {
  // Keep the current payment tied to its original order until its outcome is known.
  if (state.status === 'pending') return false;
  if (state.status === 'paid' && state.order) state.paidOrders.unshift(state.order);
  if (state.status || state.station !== station) {
    clearTimeout(timer);
    const paidOrders = state.paidOrders;
    const date = state.status ? localToday(stations[station]?.timeZone) : [state.date, localToday(stations[station]?.timeZone)].sort().at(-1);
    state = { ...initial(), station, date, paidOrders };
    checks = [false, false, false];
  }
  return true;
}
const shortPath = location.protocol !== 'file:' && location.pathname.match(/^\/([a-z0-9-]+)\/?$/)?.[1];
const qr = new URLSearchParams(location.search).get('station') || shortPath;
const qrPromo = new URLSearchParams(location.search).get('promo') === 'DEMO10';
if (qr && !location.hash && !(state.station === qr && state.status === 'pending')) {
  if (selectStation(Object.hasOwn(stations, qr) ? qr : '')) {
    if (!state.station) message = 'Точка по ссылке не найдена. Выберите станцию из списка.';
    if (qrPromo) state.promo = true;
    save();
  }
}
if (qrPromo && !state.order && !location.hash) state.promo = true;
function quote() {
  const rental = types.reduce((sum, [, base, next], i) =>
    sum + state.counts[i] * (base + next * (state.hours - 2)), state.adjusted ? 300 : 0);
  const deposit = state.counts.reduce((sum, count) => sum + count, 0) * 1000;
  const discount = state.promo ? Math.round(rental * .1) : 0;
  return { rental, deposit, discount, total: rental + deposit - discount };
}
function summary(order, paid = false) {
  const { station, start, hours, date, counts, cost } = order;
  return `<h2>Детали бронирования</h2>
    <p><strong>${stations[station].name}</strong> · ${stations[station].address}<br>
    ${date.split('-').reverse().join('.')} · ${clock(start)}–${clock(start + hours)} по местному времени</p>
    <ul>${types.map(([name], i) => counts[i] ? `<li>${name} × ${counts[i]}</li>` : '').join('')}</ul>
    <div class="amount"><span>Аренда</span><strong>${money(cost.rental)}</strong></div>
    <div class="amount"><span>Залог</span><strong>${money(cost.deposit)}</strong></div>
    ${cost.discount ? `<div class="amount"><span>Скидка</span><strong>−${money(cost.discount)}</strong></div>` : ''}
    <div class="amount"><strong>${paid ? 'Оплачено' : 'К оплате'}</strong><strong>${money(cost.total)}</strong></div>`;
}
function lookup(compact = false) {
  const query = filter.trim().toLowerCase();
  const shortlist = ['spb','toksovo','losevo','priozersk','vyborg'];
  const entries = Object.entries(stations).filter(([, s]) => s.area &&
    (!near || shortlist.includes(s.area)) && (!selectedArea || selectedArea === s.area) &&
    (s.name + ' ' + s.address + ' ' + s.aliases).toLowerCase().includes(query));
  const visible = compact
    ? (query || selectedArea || near ? entries : [...entries].sort(([a],[b]) => Number(b === 'toksovo') - Number(a === 'toksovo'))).slice(0,3)
    : entries;
  return `<section class="panel station-finder" aria-label="Выбор точки проката">
    <div class="finder-controls">
      <label class="field">Город или адрес<input id="search" type="search" placeholder="Например, Токсово"></label>
      ${action('near','Рядом со мной')}
    </div>
    <div class="finder-options">
    <label ${compact && !map?'hidden':''}>Город или область<select id="area"><option value="">Все города и области</option>
    ${areas.filter(([id])=>!near || shortlist.includes(id)).map(([id,label]) =>
      `<option value="${id}" ${id === selectedArea ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
    <div class="row">${action('list','Список','',`aria-pressed="${!map}"`)}
    ${action('map','Карта','',`aria-pressed="${map}"`)}</div></div>
    ${compact && !map && selectedArea ? action('all','Все города ×') : ''}
    ${near ? '<p>Демонстрация поиска рядом с Санкт-Петербургом</p>' + action('all','Сбросить поиск рядом') : ''}
    ${map && entries.length && scenario.value !== 'map' ? `<div class="geo-wrap">
    <div class="row between"><small>● Токсово · ○ Демо · Число на метке — количество станций</small>
    <button type="button" class="link" data-fit>Показать все (${entries.length})</button></div>
    <div id="geo-map" data-ids="${entries.map(([id])=>id).join(',')}" aria-label="Станции проката на карте"></div><small role="status"></small></div>` : ''}
    ${map && scenario.value === 'map' ? note('Карта недоступна. Выберите точку в списке ниже.') : ''}
    <div id="stations" class="station-list">${visible.map(([id,s]) => `<article class="station-card">
      <div><h3>${s.name}</h3><p>${s.address}</p><p>${s.open ? `От ${money(types[0][1])} за 2 часа` : 'Станция закрыта'}</p></div>
      ${action('station',s.open ? 'Выбрать каяк' : 'Посмотреть варианты',id,
        `class="primary" aria-label="${s.open ? 'Выбрать каяк' : 'Посмотреть варианты'}: ${s.name}"`)}</article>`).join('') || '<p role="status">Точки не найдены. Проверьте название или выберите другой город.</p>'}</div>
    ${visible.length < entries.length ? `<p class="finder-more"><a href="#locations">Показать все точки (${entries.length})</a></p>` : ''}</section>`;
}
let safetyIndex = 0;
const safetyThemes = ['Держитесь у берега','Наденьте спасжилет','Оцените свои навыки',
  'Проверьте погоду','Гуляйте засветло','Будьте готовы к падению'];
function safetyCard(asPage = false) {
  const intro = asPage ? siteContent.safetyIntro.replace('<h2 id="safety-title">','<h1 id="safety-title">').replace('</h2>','</h1>') : siteContent.safetyIntro;
  return `<section class="panel safety-section" aria-labelledby="safety-title">${intro}
    <div id="safety-slide" class="safety-slide" aria-live="polite">
      ${safetySlide()}
    </div>
    <div class="row safety-controls">
      ${action('safety-prev','Предыдущий совет','',safetyIndex === 0 ? 'disabled' : '')}
      <span id="safety-count">${safetyIndex + 1} / ${siteContent.tips.length}</span>
      ${action('safety-next','Следующий совет','',safetyIndex === siteContent.tips.length - 1 ? 'disabled' : '')}
    </div>
    ${asPage ? '' : '<p><a href="#prepare">Читать инструкцию по прокату</a></p>'}
  </section>`;
}
function safetySlide() {
  return `<figure class="wire-media wire-safety safety-enter"><figcaption>${safetyThemes[safetyIndex]}</figcaption></figure>
    <p class="safety-enter">${siteContent.tips[safetyIndex]}</p>`;
}
function changeSafety(step) {
  safetyIndex = Math.min(siteContent.tips.length - 1, Math.max(0, safetyIndex + step));
  root.querySelector('#safety-slide').innerHTML = safetySlide();
  root.querySelector('#safety-count').textContent = `${safetyIndex + 1} / ${siteContent.tips.length}`;
  const previous = root.querySelector('[data-action="safety-prev"]');
  const next = root.querySelector('[data-action="safety-next"]');
  previous.disabled = safetyIndex === 0;
  next.disabled = safetyIndex === siteContent.tips.length - 1;
  if (step < 0 && previous.disabled) next.focus();
  if (step > 0 && next.disabled) previous.focus();
}
const spontaneous = new URLSearchParams(location.search).get('v') === '2';
const cta = (href, label) => `<a class="primary cta" href="#${href}">${label} <span>→</span></a>`;
const steps = items => `<div class="steps-grid">${items.map(([h,p],i)=>`<article><span class="kicker">0${i+1}</span><h3>${h}</h3><p>${p}</p></article>`).join('')}</div>`;
const support = `<p>Если замок не открывается или в ячейке нет снаряжения, позвоните в поддержку. Назовите номер заказа и станцию.</p><div class="row"><a href="tel:88005006984"><strong>8 800 500 69 84</strong></a>08:00–22:00</div><a href="mailto:vopros@vozmikayak.ru">vopros@vozmikayak.ru</a>`;
const mediaHome = new URLSearchParams(location.search).get('v') === '3';
function home() {
  const [title,lead,story,body,end] = spontaneous ? [
    'Без повода и планов','Есть пара свободных часов? Выберите станцию, оплатите аренду онлайн и заберите каяк по коду.',
    'А если сегодня — на воду?', 'Вместо привычной прогулки по набережной посмотрите на неё с воды. Позовите друга или возьмите одноместный каяк. Весло и спасжилет уже на станции.', 'Есть пара часов на прогулку?'
  ] : [
    'Сам себе навигатор','Выберите станцию и время, оплатите аренду онлайн и откройте ячейку по коду. Каяк, весло и спасжилет ждут на берегу.',
    'Откройте знакомый берег с воды', 'Пройдите вдоль берега до тихой бухты или устройте прогулку вдвоём. Вы сами выбираете темп и место для остановки. К концу аренды вернитесь на ту же станцию.', 'Куда отправимся?'
  ];
  return (mediaHome ? storyHero() : `<section class="hero"><div><b class="kicker">Автономная аренда каяков</b>
    <h1>${title}</h1><p class="lead">${lead}</p>
    <p>От 2 500 ₽ за 2 часа · залог 1 000 ₽ за каяк</p>
    ${action('find','Выбрать станцию ↓','','class="primary cta"')}</div>
    <img src="lake.svg" alt="Эскиз кадра для главной страницы. Каяк на озере у лесистого берега"></section>`) + `
    <section class="band" id="finder"><div class="row between"><h2>Где хотите покататься?</h2><a href="#tariffs">Все тарифы</a></div>
    <p>Выберите станцию, чтобы посмотреть свободное время.</p>${lookup(true)}</section>
    <section class="band feature"><figure class="wire-media"><figcaption>Фото · два каяка у лесистого берега</figcaption></figure>
    <div><b class="kicker">Прогулка на каяке</b><h2>${story}</h2><p class="lead">${body}</p><a href="#prepare">Что взять с собой</a></div></section>
    <section class="band"><h2>Как работает прокат без сотрудников</h2>${steps([
    ['Забронируйте онлайн','Выберите каяк и время, подтвердите телефон и оплатите заказ. Код от ячейки придёт на почту.'],
    ['Заберите комплект','Откройте ячейку по коду. Возьмите каяк, весло и спасжилет. Закройте замок.'],
    ['Верните на станцию','Очистите снаряжение, положите его в ту же ячейку и закройте замок. Сделайте фото для завершения аренды.']])}
    <a href="#help">Подробнее о бронировании</a></section>
    <div class="band">${safetyCard()}</div>
    <section class="band feature"><div><h2>${end}</h2>${action('find','Выбрать станцию ↑','','class="primary cta"')}</div>
    <div><h3>Помощь на станции</h3>${support}<p><a href="#support">Частые вопросы</a></p></div></section>
    <details class="band"><summary>Узнавать о новых станциях и предложениях</summary>
    <form id="newsletter"><label class="field">Email<input type="email" name="email" required placeholder="guest@example.test"></label>
    <button>Подписаться</button><p id="newsletter-result" role="status"></p></form></details>`;
}
function partner(kind) {
  const land = kind === 'land';
  return `<b class="kicker">Партнёрам</b><h1>${land ? 'Предложить площадку' : 'Открыть прокат по франшизе'}</h1>
    <section class="feature"><div><p class="lead">${land ? 'Есть участок у воды? Расскажите, где он находится и как с него выйти к берегу.' : 'На автоматизированной станции гости бронируют каяк, оплачивают прокат и открывают ячейку без участия сотрудника.'}</p>
    <figure class="wire-media"><figcaption>${land?'Площадка у воды':'Станция с ячейками для каяков'}</figcaption></figure>
    <p><a href="#${land?'franchise':'land'}">${land?'Хочу сам открыть прокат':'У меня есть площадка'}</a></p></div>
    <form class="panel" id="partner-form"><h2>${land?'Где находится участок?':'Обсудить запуск'}</h2>
    <label class="field">${land?'Адрес или координаты':'Город'} *<input name="place" required></label>
    <label class="field">Имя *<input name="name" required></label>
    <label class="field">Телефон *<input type="tel" name="tel" required></label>
    <label class="field">Email<input type="email" name="email"></label>
    <label class="field">Комментарий<textarea name="comment"></textarea></label>
    <button class="primary">${land?'Предложить площадку':'Обсудить франшизу'}</button><p id="partner-result" role="status"></p></form></section>`;
}
function booking() {
  if (['ready','pending','failed','paid'].includes(state.status)) return orderView();
  const station = stations[state.station];
  if (!station) return `<h1>Где хотите покататься?</h1>${lookup()}`;
  if (!station.open) return `<h1>${station.name}</h1><p>${station.address}</p>${note('Станция закрыта. Выберите другую точку.')}
    ${action('change','Выбрать другую точку')}`;
  const available = scenario.value !== 'empty' && state.counts.some(Boolean);
  const now = new Intl.DateTimeFormat('en-GB',{timeZone:station.timeZone,hour:'2-digit',hourCycle:'h23'}).format(new Date());
  const slots = [10,12,14,16,18,19].filter(h => h + state.hours <= 21 && h !== state.excluded &&
    (state.date > localToday(station.timeZone) || h > Number(now)));
  if (!slots.includes(state.start)) state.start = null;
  const seats = state.counts[0]+2*state.counts[1];
  return `<div class="row between"><b class="kicker">Станция проката</b>${action('change','Сменить станцию','','class="link"')}</div>
    <h1>${station.name}</h1><details><summary>${station.address} · Фото станции</summary><figure class="wire-media"><figcaption>Станция · ${station.name}</figcaption></figure></details>
    <p>18+ · Нужно уметь плавать · <a href="#safety">Правила безопасности</a></p>
    <div class="bookgrid"><section><h2>1. Каяки и длительность</h2>
    <p>Весло и спасжилет входят в аренду.</p>
    ${types.map(([name, base, next, max],i) => `<label class="boat"><span><strong>${name}</strong><small>${money(base)} за 2 ч · далее ${money(next)}/ч</small></span>
       <select data-field="count" data-index="${i}" aria-label="${name}, количество">${Array.from({length:max+1},(_, n) =>
         `<option value="${n}" ${n === state.counts[i] ? 'selected' : ''}>${n} шт.</option>`).join('')}</select></label>`).join('')}
    <div class="row between"><strong>Всего мест — ${seats}</strong><label>На сколько <select data-field="hours">${[2,3,4,5].map(n =>
      `<option value="${n}" ${n === state.hours ? 'selected' : ''}>${n} ч</option>`).join('')}</select></label></div>
    </section><section><h2>2. Дата и время</h2>
    <div class="row dates">${['Сегодня','Завтра'].map((l,i)=>action('day',l,i,`aria-pressed="${state.date===dayAt(i)}"`)).join('')}
    <input aria-label="Дата" type="date" data-field="date" min="${localToday(station.timeZone)}" value="${state.date}" required></div>
    <p>Время местное · ${state.hours} ч</p>
    ${available && slots.length ? `<div class="slots">${slots.map(h => action('slot',`${clock(h)}–${clock(h+state.hours)}`,h,
    `aria-pressed="${h === state.start}"`)).join('')}</div>`
     : note(seats ? 'Свободного времени нет. Выберите другую дату или станцию.' : 'Добавьте хотя бы один каяк.')}
    </section></div>
    ${seats ? `<section class="total row between"><div>Аренда ${money(quote().rental)} · залог ${money(quote().deposit)}${quote().discount?' · скидка '+money(quote().discount):''}
    <h3>Итого ${money(quote().total)}</h3></div>
    ${state.start !== null ? action('review','Проверить заказ →','','class="primary cta"') : 'Выберите время начала'}</section>` : ''}`;
}
function dayAt(offset) {
  const date = new Date(localToday(stations[state.station].timeZone)+'T00:00:00Z');
  date.setUTCDate(date.getUTCDate()+offset);
  return date.toISOString().slice(0,10);
}
function review() {
  if (['ready','pending','failed','paid'].includes(state.status)) return orderView();
  if (state.start === null || !stations[state.station]?.open) return booking();
  return `<h1>Проверьте заказ</h1><a href="#booking">Изменить бронь</a><div class="grid">
    <section class="panel">${summary({...state,cost:quote()})}
    <details><summary>Есть промокод?</summary><form id="promo"><label class="field">Промокод <input name="code" placeholder="DEMO10"></label><button>Применить</button></form></details>
    </section><form class="panel" id="contacts"><h2>Контакты</h2>
    <p><small>Используйте демонстрационные данные.</small></p>
    ${[['name','Имя','text'],['tel','Телефон','tel'],['email','Email','email']].map(([name,label,type]) =>
      `<label class="field">${label}<input name="${name}" type="${type}" required></label>`).join('')}
    ${['Мне есть 18 лет','Я умею плавать, ознакомился с правилами и отвечаю за выбор маршрута','Я ознакомился с договором аренды'].map((label,i) =>
      `<label class="check"><input type="checkbox" name="check${i}" required ${checks[i] ? 'checked' : ''}>${label}</label>`).join('')}
    <p class="row"><a href="#safety">Безопасность</a><a href="#prepare">Правила</a><a href="#agreement">Договор</a><a href="#privacy">Политика</a></p>
    <button class="primary">Подтвердить телефон</button></form></div>`;
}
function sms() {
  if (!state.order || state.status !== 'sms') return orderView();
  return `<h1>Подтвердите телефон</h1><section class="panel">
    <p>В демо используйте код <strong>1234</strong>.</p>
    <form id="sms"><label class="field">Код из СМС<input name="code" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" required></label>
    <button class="primary">Подтвердить</button></form><p><a href="#review">Изменить телефон</a></p></section>`;
}
function pay() {
  if (state.status !== 'ready') return orderView();
  return `<div class="acq-shell"><section class="acq"><p><small>ДЕМОНСТРАЦИЯ</small></p>
    <h1>Тестовая оплата</h1><strong>${money(state.order.cost.total)}</strong>
    <div class="card-fields"><input aria-label="Номер карты" placeholder="Номер карты" disabled>
    <input aria-label="Месяц и год" placeholder="ММ / ГГ" disabled><input aria-label="CVV" placeholder="CVV" disabled></div>
    <p><small>Выберите способ. Реквизиты для демооплаты не нужны.</small></p>
    ${['Картой','T‑Pay','Яндекс Пэй','СБП','Долями'].map(n => action('pay', n==='Картой' ? 'Оплатить картой' : n,'','class="primary"')).join('')}
    <p><a href="#order">Вернуться к заказу</a></p></section></div>`;
}
function orderView() {
  const [lastPaid, ...earlierPaid] = state.paidOrders;
  const order = state.order || lastPaid;
  const status = state.order ? state.status : 'paid';
  const history = state.order ? state.paidOrders : earlierPaid;
  if (!order) return '<h1>Мой заказ</h1><p>В этой сессии пока нет заказа.</p><a href="#locations">Выбрать точку</a>';
  const labels = { sms:'Подтвердите телефон', ready:'Ожидается оплата', pending:'Проверяем оплату', failed:'Оплата отклонена', paid:'Оплачено' };
  const controls = {
    sms: '<a href="#sms">Ввести код</a>', ready: '<a href="#pay">Перейти к оплате</a>',
    pending: '<p>Проверяем исходный заказ. Это может занять немного времени.</p>' + action('status','Проверить статус'),
    failed: '<p>Проверьте доступность заказа перед повторной попыткой.</p>' + action('retry','Проверить и повторить'),
    paid: (scenario.value === 'delivery' ? note('Код пока недоступен. Обратитесь в поддержку и назовите номер заказа.')
      : '<p>Код отправлен на email.</p><div class="row">' + ['MAX','Telegram','СМС'].map(n=>action('send','Отправить в '+n,n)).join('') + '</div>') +
      '<p><a href="#prepare">Как получить и вернуть каяк</a> · <a href="#safety">Безопасность на воде</a></p><a href="tel:88005006984">Поддержка · 8 800 500 69 84</a>',
  };
  return `<h1>${labels[status]}</h1><p>Демо-заказ № ${order.id}</p>
    <section class="panel">${summary(order,status === 'paid')}</section><section class="panel">${controls[status]}</section>
    <p><a href="#locations">Забронировать ещё</a></p>
    ${history.length ? `<section class="panel"><h2>Прошлые заказы</h2>
      ${history.map(item => `<details><summary>Оплачено · ${stations[item.station].name} · № ${item.id}</summary>${summary(item,true)}</details>`).join('')}</section>` : ''}`;
}
let infoReturn = '';
const infoPages = new Set(['support','help','prepare','tariffs','privacy','agreement','safety']);
function info(page) {
  const back = infoReturn ? `<a class="back" href="#${infoReturn}">← Вернуться к ${infoReturn==='order'?'заказу':'бронированию'}</a>` : '';
  const next = back || cta('locations','Выбрать станцию');
  const source = document.createElement('div');
  source.innerHTML = siteContent.prepare;
  const faq = source.querySelector('.get-ready-faq');
  faq.querySelector('.get-ready-actions')?.remove();
  let content;
  if (page === 'help') content = `<h1>Как арендовать каяк</h1><p class="lead">Если вы у стойки, отсканируйте QR-код. Станция уже будет выбрана.</p>
    ${steps([['Выберите прогулку','Укажите станцию, количество каяков и длительность. Выберите дату и свободный интервал.'],['Проверьте сумму','Проверьте стоимость аренды и залог. Укажите контакты и подтвердите телефон кодом из СМС.'],['Оплатите онлайн','После оплаты проверьте почту. На неё придёт код от ячейки.']])}
    <div class="row"><a href="#tariffs">Сравнить тарифы</a><a href="#prepare">Как забрать и вернуть каяк</a><a href="#support">Нужна помощь</a></div>`;
  else if (page === 'support') content = `<h1>Помощь на станции</h1>${support}<p><a href="#order">Найти номер заказа</a></p>${faq.outerHTML}`;
  else if (page === 'prepare') content = `<h1>Получение и возврат</h1><p class="lead">Выберите этап прогулки, чтобы открыть нужную инструкцию.</p>
    ${[...source.querySelectorAll('.get-ready-band')].map((el,i)=>`<details class="guide" ${i===0?'open':''}><summary>0${i+1}　${el.querySelector('h2').textContent}</summary>${el.querySelector('.get-ready-copy').innerHTML.replace(/<h2>.*?<\/h2>/,'')}${el.querySelector('.get-ready-photo').innerHTML}</details>`).join('')}
    <p class="row"><a href="#safety">Безопасность на воде</a><a href="#support">Проблема на станции</a></p>`;
  else if (page === 'safety') content = safetyCard(true) + '<p><a href="#prepare">Получение и возврат</a></p>';
  else if (page === 'tariffs') content = `<h1>Сколько стоит прогулка</h1><p>За один каяк. Весло и спасжилет включены.</p>
    <div class="grid">${types.map(([name,base,hour],i)=>`<article class="panel"><b class="kicker">${name}</b><h2>${money(base)} за 2 часа</h2><p>Следующий час — ${money(hour)}<br>Весь день — ${money(i?7000:6000)}</p><strong>С залогом за 2 часа — ${money(base+1000)}</strong></article>`).join('')}</div>
    <p>Залог — 1 000 ₽ за каждый каяк. В прототипе можно выбрать от 2 до 5 часов.</p>`;
  else content = `<div class="site-content legal">${siteContent[page]}</div>`;
  return back + content + '<div class="band">'+next+'</div>';
}
function render() {
  stopStories();
  if (stationMap) { stationMap.remove(); stationMap=null; }
  const page = screen();
  const views = {
    home, booking, review, sms, pay, order:orderView,
    locations: () => `<h1>Точки проката</h1>${lookup()}`,
    franchise: () => partner('franchise'), land: () => partner('land'),
  };
  const view = infoPages.has(page) ? () => info(page) : Object.hasOwn(views,page) ? views[page] : home;
  root.dataset.page=page;
  root.innerHTML = (page==='home' ? '' : note(message)) + view();
  if(page==='home' && message) root.querySelector('.station-finder').insertAdjacentHTML('afterbegin',note(message));
  const viewer=root.querySelector('.viewer');
  if(viewer)initStories(viewer);
  const geo = root.querySelector('#geo-map');
  if (geo) mountMap(geo);
  const search = root.querySelector('#search');
  if (search) search.value = filter;
  const form = root.querySelector('#contacts');
  if (form) for (const [name,value] of Object.entries(contacts)) form.elements.namedItem(name).value = value;

}
function scheduleReturn() {
  clearTimeout(timer);
  timer = setTimeout(() => { if (screen() === 'pay') go('order'); }, 1100);
}
function settle(status) {
  state.status = status;
  save();
  if (status === 'paid') {
    root.innerHTML = '<div class="acq-shell"><section class="acq"><h1 role="status">Оплачено</h1><p>Возвращаем к заказу.</p><a href="#order">Открыть заказ</a></section></div>';
    scheduleReturn();
  } else go('order');
}
function recheck() {
  if (scenario.value === 'empty' || scenario.value === 'conflict' && state.excluded === null) {
    state.excluded = state.start;
    state.start = null;
    state.order = null;
    state.status = '';
    message = 'Выбранное время стало недоступно. Выберите соседний интервал.';
    go('booking');
    return false;
  }
  if (scenario.value === 'price' && !state.adjusted) {
    const old = quote().total;
    state.adjusted = true;
    state.order = null;
    state.status = '';
    message = `Сумма изменилась с ${money(old)} до ${money(quote().total)}. Проверьте новый итог.`;
    go('review');
    return false;
  }
  return true;
}
function openStation(value){
  message='';
  if(selectStation(value)){ go(value?'booking':'locations'); window.scrollTo(0,0); }
  else { message='Сначала проверьте статус текущей оплаты.'; go('order'); }
}
root.addEventListener('click', e => {
  const b = e.target.closest('[data-action]');
  if (!b) return;
  const {action: type, value} = b.dataset;
  message = '';
  switch (type) {
    case 'station': case 'change':
      openStation(type==='station'?value:'');
      break;
    case 'map': case 'list': map = type === 'map'; render(); break;
    case 'all': near = false; selectedArea = ''; filter = ''; render(); root.querySelector('#search').focus(); break;
    case 'near':
      near = scenario.value !== 'gps';
      if (near) { filter = ''; selectedArea = ''; map = true; }
      else message = 'Геолокация недоступна. Найдите точку по названию или адресу.';
      render(); break;
    case 'find': root.querySelector('#finder').scrollIntoView(); break;
    case 'day': state.date=dayAt(Number(value)); state.start=null; state.excluded=null; save();render();break;
    case 'slot': state.start = Number(value); save(); render(); root.querySelector('.total').scrollIntoView({block:'nearest'}); break;
    case 'review': go('review'); break;
    case 'safety-prev': changeSafety(-1); break;
    case 'safety-next': changeSafety(1); break;
    case 'pay':
      if (state.status === 'ready' && recheck()) settle(['pending','failed'].includes(scenario.value) ? scenario.value : 'paid');
      break;
    case 'status':
      if (scenario.value === 'failed') { state.status = 'failed'; save(); }
      else if (scenario.value !== 'pending') { state.status = 'paid'; save(); }
      else message = 'Ответ ещё не получен. Статус заказа проверяется.';
      render(); break;
    case 'retry': if (recheck()) { state.status = 'ready'; go('pay'); } break;
    case 'send': message = `Демо: код отправлен через ${value}.`; render(); break;
  }
});
root.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'search') {
    filter = t.value;
    if (filter.trim()) { selectedArea = ''; near = false; }
    const range = [t.selectionStart,t.selectionEnd];
    render();
    const input = root.querySelector('#search');
    input.focus();
    input.setSelectionRange(...range);
  }
  if (t.form?.id === 'contacts') {
    if (t.name.startsWith('check')) checks[Number(t.name.at(-1))] = t.checked;
    else contacts[t.name] = t.value;
  }
});
root.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'area') {
    selectedArea = t.value; filter = ''; render(); root.querySelector('#area:not([hidden] *)')?.focus(); return;
  }
  const field = t.dataset.field;
  if (!field) return;
  if (field === 'date' && (!t.value || !t.validity.valid)) { render(); return; }
  if (field === 'count') state.counts[Number(t.dataset.index)] = Number(t.value);
  else state[field] = field === 'hours' ? Number(t.value) : t.value;
  state.start = null; state.excluded = null;
  save(); render();
});
root.addEventListener('submit', e => {
  if (['newsletter','partner-form'].includes(e.target.id)) {
    e.preventDefault();
    const id = e.target.id === 'newsletter' ? 'newsletter-result' : 'partner-result';
    root.querySelector('#' + id).textContent = e.target.id === 'newsletter'
      ? 'Подписка оформлена в прототипе.' : 'Заявка принята в прототипе.';
    e.target.reset();
    return;
  }
  if (e.target.id === '') return;
  e.preventDefault();
  const data = new FormData(e.target);
  message = '';
  if (e.target.id === 'promo') {
    state.promo = data.get('code').trim().toUpperCase() === 'DEMO10';
    message = state.promo ? 'Демоскидка 10% применена к аренде.' : 'Промокод не найден. Для теста используйте DEMO10.';
    save(); render();
  }
  if (e.target.id === 'contacts' && ['', 'sms'].includes(state.status) && recheck()) {
    const { station, date, hours, start, counts } = state;
    state.order = { station, date, hours, start, counts: [...counts], cost:quote(),
      id:state.order?.id || Date.now().toString() };
    state.status = 'sms'; go('sms');
  }
  if (e.target.id === 'sms') {
    if (data.get('code') === '1234') { state.status = 'ready'; go('pay'); }
    else { message = 'Код не подошёл. Для демо используйте 1234.'; render(); }
  }
});
scenario.addEventListener('change', () => {
  if (scenario.value === 'empty' && screen() === 'booking') state.start = null;
  save(); render();
});
document.querySelector('#reset').addEventListener('click', () => {
  clearTimeout(timer); state = initial(); checks = [false,false,false]; scenario.value = 'normal';
  contacts = {name:'Демо',tel:'+7 000 000-00-00',email:'guest@example.test'};
  filter=''; selectedArea=''; map=false; near=false;  message='';
  history.replaceState(null,'',location.pathname + '#home'); save(); render();
});
window.addEventListener('hashchange', event => {
  const from = new URL(event.oldURL).hash.slice(1) || (qr ? 'booking' : 'home');
  if (infoPages.has(screen()) && ['review','booking','order','sms'].includes(from)) infoReturn = from;
  if (!infoPages.has(screen())) infoReturn = '';
  for (const menu of document.querySelectorAll('.nav-group[open]')) menu.open = false;
  render(); window.scrollTo(0,0);
  const heading = root.querySelector('h1');
  if (heading) { heading.tabIndex = -1; heading.focus({preventScroll:true}); }
});
render();
