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
let map = false;
let near = false;
let mapScale = 1;
let contacts = { name: 'Демо', tel: '+7 000 000-00-00', email: 'guest@example.test' };
let checks = [false, false, false];
let timer;
const money = n => new Intl.NumberFormat('ru-RU').format(n) + ' ₽';
const clock = h => String(h).padStart(2,'0') + ':00';
const save = () => { try { sessionStorage.setItem(key, JSON.stringify(state)); } catch { /* In-memory demo */ } };
const action = (name, label, value = '', extra = '') =>
  `<button type="button" data-action="${name}" data-value="${value}" ${extra}>${label}</button>`;
const note = value => value ? `<p class="note" role="status">${value}</p>` : '';
const screen = () => location.hash.slice(1) || (new URLSearchParams(location.search).has('station') ? 'booking' : 'home');
const go = page => { save(); if (screen() === page && location.hash) render(); else location.hash = page; };
function selectStation(station) {
  // Keep the current payment tied to its original order until its outcome is known.
  if (state.status === 'pending') return false;
  if (state.status === 'paid' && state.order) state.paidOrders.unshift(state.order);
  if (state.status || state.station !== station) {
    clearTimeout(timer);
    const paidOrders = state.paidOrders;
    const date = [state.date, localToday(stations[station]?.timeZone)].sort().at(-1);
    state = { ...initial(), station, date, paidOrders };
    checks = [false, false, false];
  }
  return true;
}
const qr = new URLSearchParams(location.search).get('station');
const qrPromo = new URLSearchParams(location.search).get('promo') === 'DEMO10';
if (qr && !location.hash && !(state.station === qr && state.order)) {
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
function summary(order) {
  const { station, start, hours, date, counts, cost } = order;
  return `<h2>Детали бронирования</h2>
    <p><strong>${stations[station].name}</strong> · ${stations[station].address}<br>
    ${date.split('-').reverse().join('.')} · ${clock(start)}–${clock(start + hours)} по местному времени</p>
    <ul>${types.map(([name], i) => counts[i] ? `<li>${name} × ${counts[i]}</li>` : '').join('')}</ul>
    <div class="amount"><span>Аренда</span><strong>${money(cost.rental)}</strong></div>
    <div class="amount"><span>Залог</span><strong>${money(cost.deposit)}</strong></div>
    ${cost.discount ? `<div class="amount"><span>Скидка</span><strong>−${money(cost.discount)}</strong></div>` : ''}
    <div class="amount"><strong>К оплате</strong><strong>${money(cost.total)}</strong></div>`;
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
  const clusters = areas.flatMap(([id, label]) => {
    const matches = entries.filter(([, s]) => s.area === id);
    if (!matches.length) return [];
    if (matches.length === 1) return [action('station', matches[0][1].name, matches[0][0])];
    return [action('area', label + ' · ' + matches.length, id)];
  });
  return `<section class="panel station-finder" aria-label="Выбор точки проката">
    <div class="finder-controls">
      <label class="field">Город или адрес<input id="search" type="search" placeholder="Например, Токсово"></label>
      ${action('near','Рядом со мной')}
    </div>
    <div class="finder-options">
    <label>Город или область<select id="area"><option value="">Все города и области</option>
    ${areas.filter(([id])=>!near || shortlist.includes(id)).map(([id,label]) =>
      `<option value="${id}" ${id === selectedArea ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
    <div class="row">${action('list','Список','',`aria-pressed="${!map}"`)}
    ${action('map','Карта','',`aria-pressed="${map}"`)}</div></div>
    ${near ? '<p>Демонстрация поиска рядом с Санкт-Петербургом</p>' + action('all','Сбросить поиск рядом') : ''}
    ${map && scenario.value !== 'map' ? `<div class="map" style="background-size:${42 * mapScale}px ${42 * mapScale}px" aria-label="Схема карты">
    <div class="row">${action('zoom','Уменьшить масштаб',-1)}${action('zoom','Увеличить масштаб',1)}</div>
    <small>Масштаб ${mapScale}×</small>${selectedArea ? entries.map(([id,s]) => action('station',s.name,id)).join('') : clusters.join('')}</div>` : ''}
    ${map && scenario.value === 'map' ? note('Карта недоступна. Выберите точку в списке ниже.') : ''}
    <div id="stations" class="station-list">${visible.map(([id,s]) => `<article class="station-card">
      <div><h3>${s.name}</h3><p>${s.address}</p><p>${s.open ? `От ${money(types[0][1])} за 2 часа` : 'Станция закрыта'}</p></div>
      ${action('station',s.open ? 'Выбрать время' : 'Посмотреть варианты',id,
        `class="primary" aria-label="${s.open ? 'Выбрать время' : 'Посмотреть варианты'}: ${s.name}"`)}</article>`).join('') || '<p role="status">Точки не найдены. Проверьте название или выберите другой город.</p>'}</div>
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
function home() {
  return `<h1 class="home-title">Прокат каяков</h1>
    <p class="home-lead">Выберите станцию и время. Каяк заберёте сами по коду.</p>
    ${lookup(true)}
    <section class="panel"><h2>Как работает прокат</h2>
      <div class="steps-grid">
        <article><h3>Забронируйте</h3><p>Выберите станцию, каяк и время. Оплатите заказ онлайн.</p></article>
        <article><h3>Получите каяк</h3><p>Откройте ячейку кодом из заказа. Заберите каяк, весло и спасжилет.</p></article>
        <article><h3>Верните снаряжение</h3><p>До конца аренды верните чистое снаряжение в ту же ячейку и закройте замок.</p></article>
      </div>
      <div class="grid home-media">
        <figure class="wire-media"><figcaption>Фото станции проката</figcaption></figure>
        <figure class="wire-media"><figcaption>Видео о прокате</figcaption></figure>
      </div><a href="#help">Инструкция по бронированию</a>
    </section>
    <section class="panel"><h2>Что входит в аренду</h2>
      <p>Каяк, весло и спасжилет. Можно взять несколько каяков на одну прогулку. Минимум — 2 часа.</p>
      <p>Стоимость аренды и залог будут указаны в заказе до оплаты.</p>
      <a href="#tariffs">Посмотреть тарифы</a>
    </section>
    ${safetyCard()}
    <section class="panel"><h2>Техподдержка</h2>
      <p>Позвоните, если код не подошёл, в ячейке нет каяка или вы опаздываете с возвратом. Назовите номер заказа.</p>
      <p><a href="tel:88005006984">8 800 500 69 84</a> · 08:00–22:00<br><a href="mailto:vopros@vozmikayak.ru">vopros@vozmikayak.ru</a></p>
    </section>
    <section class="panel newsletter-inner"><div><h2>Новости проката</h2>
    <p>Сообщим о новых станциях, маршрутах и предложениях.</p></div>
    <form id="newsletter"><label class="field">Имя<input name="name" autocomplete="off"></label>
    <label class="field">Email<input type="email" name="email" required placeholder="guest@example.test"></label>
    <button class="primary">Подписаться</button><p id="newsletter-result" role="status"></p></form></section>
    <section class="panel"><h2>Партнёрам</h2><div class="row"><a href="#franchise">Запустить станцию</a>
    <a href="#land">Сдать площадку</a></div></section>`;
}
function partner(kind) {
  const title = kind === 'land' ? 'Сдать площадку' : 'Запустить станцию';
  return `<h1>${title}</h1><section class="panel"><h2>Связаться с нами</h2>
    <p>Есть предложение о сотрудничестве? Оставьте свои контакты и кратко расскажите о нём. Мы обязательно свяжемся с вами.</p>
    <form id="partner-form"><label class="field">Сайт<input name="website" type="url"></label>
    <label class="field">Имя *<input name="name" required></label>
    <label class="field">Телефон *<input type="tel" name="tel" required></label>
    <label class="field">Email *<input type="email" name="email" required></label>
    <label class="field">Комментарий *<textarea name="comment" required></textarea></label>
    <button class="primary">Отправить</button><p id="partner-result" role="status"></p></form></section>`;
}
function booking() {
  if (['ready','pending','failed','paid'].includes(state.status)) return orderView();
  const station = stations[state.station];
  if (!station) return `<h1>Где хотите покататься?</h1>${lookup()}`;
  if (!station.open) return `<h1>${station.name}</h1><p>${station.address}</p>${note('Станция закрыта. Выберите другую точку.')}
    ${action('change','Выбрать другую точку')}`;
  const available = scenario.value !== 'empty' && state.counts.some(Boolean);
  const slots = [10,12,14,16,18,19].filter(h => h + state.hours <= 21 && h !== state.excluded);
  return `<h1>${station.name}</h1><p>${station.address} · Каяк, весло и спасжилет</p>
    ${action('change','Сменить точку')}
    <details class="panel"><summary>Фото станции</summary>
      <figure class="wire-media wire-image"><figcaption>Станция проката · ${station.name}</figcaption></figure>
    </details>
    <section class="panel"><h2>Снаряжение</h2>
    <div class="grid">${types.map(([name, base, next, max],i) => `<label class="field">${name}
       <span class="wire-media wire-image" aria-hidden="true"><span>${name}</span></span>
       <small>${money(base)} за 2 часа, далее ${money(next)} в час</small>
       <select data-field="count" data-index="${i}">${Array.from({length:max+1},(_, n) =>
         `<option ${n === state.counts[i] ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`).join('')}</div></section>
    <section class="panel"><h2>Дата и время</h2><div class="grid">
    <label class="field">Дата<input type="date" data-field="date" min="${localToday(station.timeZone)}" value="${state.date}" required></label>
    <label class="field">Длительность<select data-field="hours">${[2,3,4,5].map(n =>
      `<option value="${n}" ${n === state.hours ? 'selected' : ''}>${n} ч</option>`).join('')}</select></label></div>
    <p>Местное время станции. Минимум 2 часа.</p>
    ${available && slots.length ? `<div class="row">${slots.map(h => action('slot',`${clock(h)}–${clock(h+state.hours)}`,h,
    `aria-pressed="${h === state.start}"`)).join('')}</div>`
     : note(state.counts.some(Boolean) ? 'На эту дату нет свободных интервалов. Попробуйте другую дату или станцию.' : 'Добавьте хотя бы один каяк.')}
    </section>
    ${state.start !== null ? `<section class="panel">${summary({...state,cost:quote()})}
    ${action('review','Перейти к бронированию','','class="primary"')}</section>` : ''}`;
}
function review() {
  if (['ready','pending','failed','paid'].includes(state.status)) return orderView();
  if (state.start === null || !stations[state.station]?.open) return booking();
  return `<h1>Проверьте заказ</h1><a href="#booking">Изменить бронь</a><div class="grid">
    <section class="panel">${summary({...state,cost:quote()})}
    <form id="promo"><label class="field">Промокод <input name="code" placeholder="DEMO10"></label><button>Применить</button></form>
    </section><form class="panel" id="contacts"><h2>Контакты</h2>
    <p><small>Используйте демонстрационные данные.</small></p>
    ${[['name','Имя','text'],['tel','Телефон','tel'],['email','Email','email']].map(([name,label,type]) =>
      `<label class="field">${label}<input name="${name}" type="${type}" required></label>`).join('')}
    ${['Мне есть 18 лет','Я умею плавать и ознакомился с правилами','Я ознакомился с договором аренды'].map((label,i) =>
      `<label class="check"><input type="checkbox" name="check${i}" required ${checks[i] ? 'checked' : ''}>${label}</label>`).join('')}
    <p class="row"><a href="#prepare">Правила</a><a href="#agreement">Договор</a><a href="#privacy">Политика</a></p>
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
  if (!order) return '<h1>Мой заказ</h1><p>В этой сессии пока нет заказа.</p><a href="#home">Выбрать точку</a>';
  const labels = { sms:'Подтвердите телефон', ready:'Ожидается оплата', pending:'Проверяем оплату', failed:'Оплата отклонена', paid:'Оплачено' };
  const controls = {
    sms: '<a href="#sms">Ввести код</a>', ready: '<a href="#pay">Перейти к оплате</a>',
    pending: '<p>Проверяем исходный заказ. Это может занять немного времени.</p>' + action('status','Проверить статус'),
    failed: '<p>Проверьте доступность заказа перед повторной попыткой.</p>' + action('retry','Проверить и повторить'),
    paid: (scenario.value === 'delivery' ? note('Код пока недоступен. Обратитесь в поддержку и назовите номер заказа.')
      : '<p>Код отправлен на email.</p><div class="row">' + ['MAX','Telegram','СМС'].map(n=>action('send','Отправить в '+n,n)).join('') + '</div>') +
      '<p><a href="#prepare">Открыть инструктаж и правила возврата</a></p><a href="tel:88005006984">Поддержка · 8 800 500 69 84</a>',
  };
  return `<h1>${labels[status]}</h1><p>Демо-заказ № ${order.id}</p>
    <section class="panel">${summary(order)}</section><section class="panel">${controls[status]}</section>
    <p><a href="#locations">Забронировать ещё</a></p>
    ${history.length ? `<section class="panel"><h2>Прошлые заказы</h2>
      ${history.map(item => `<details><summary>Оплачено · ${stations[item.station].name} · № ${item.id}</summary>${summary(item)}</details>`).join('')}</section>` : ''}`;
}
let infoReturn = '';
const infoPages = new Set(['help','prepare','tariffs','privacy','agreement','safety']);
function info(page) {
  return `${infoReturn ? `<p><a href="#${infoReturn}">Вернуться к бронированию</a></p>` : ''}
    ${page === 'safety' ? safetyCard(true) : `<div class="site-content ${['privacy','agreement'].includes(page) ? 'legal' : ''}">${siteContent[page]}</div>`}
    <p><a href="#locations">Выбрать точку проката</a></p>`;
}
function render() {
  const page = screen();
  const views = {
    home, booking, review, sms, pay, order:orderView,
    locations: () => `<h1>Точки проката</h1>${lookup()}`,
    franchise: () => partner('franchise'), land: () => partner('land'),
  };
  const view = infoPages.has(page) ? () => info(page) : Object.hasOwn(views,page) ? views[page] : home;
  root.innerHTML = note(message) + view();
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
root.addEventListener('click', e => {
  const b = e.target.closest('[data-action]');
  if (!b) return;
  const {action: type, value} = b.dataset;
  message = '';
  switch (type) {
    case 'station': case 'change':
      if (selectStation(type === 'station' ? value : '')) go('booking');
      else {
        message = 'Сначала проверьте статус текущей оплаты.';
        go('order');
      }
      break;
    case 'map': case 'list': map = type === 'map'; render(); break;
    case 'area': selectedArea = value; filter = ''; render(); root.querySelector('#area').focus(); break;
    case 'all': near = false; selectedArea = ''; filter = ''; render(); root.querySelector('#search').focus(); break;
    case 'near':
      near = scenario.value !== 'gps';
      if (near) { filter = ''; selectedArea = ''; mapScale = 2; }
      else message = 'Геолокация недоступна. Найдите точку по названию или адресу.';
      render(); break;
    case 'zoom': mapScale = Math.min(3,Math.max(1,mapScale + Number(value))); render(); break;
    case 'slot': state.start = Number(value); save(); render(); break;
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
    selectedArea = t.value; filter = ''; render(); root.querySelector('#area').focus(); return;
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
  filter=''; selectedArea=''; map=false; near=false; mapScale=1; message='';
  history.replaceState(null,'',location.pathname + '#home'); save(); render();
});
window.addEventListener('hashchange', event => {
  const from = new URL(event.oldURL).hash.slice(1);
  if (infoPages.has(screen()) && ['review','booking','order','sms'].includes(from)) infoReturn = from;
  if (!infoPages.has(screen())) infoReturn = '';
  for (const menu of document.querySelectorAll('.nav-group[open]')) menu.open = false;
  render(); window.scrollTo(0,0);
  const heading = root.querySelector('h1');
  if (heading) { heading.tabIndex = -1; heading.focus({preventScroll:true}); }
});
render();
