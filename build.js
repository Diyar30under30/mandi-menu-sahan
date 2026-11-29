// Сборка меню «Сахан»: node build.js
// Читает data/menu.json, src/styles.css, src/app.js и пишет готовый index.html.
// Вся разметка меню (с data-key у каждой позиции и варианта) создаётся здесь,
// клиентский скрипт только оживляет её: выбор порции, «Ваш стол», поиск.
'use strict';
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const data = JSON.parse(fs.readFileSync(path.join(DIR, 'data/menu.json'), 'utf8'));
const css = fs.readFileSync(path.join(DIR, 'src/styles.css'), 'utf8');
const js = fs.readFileSync(path.join(DIR, 'src/app.js'), 'utf8');
const meta = data.meta;

const NB = ' ';
const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, NB) + NB + '₸';
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, one, few, many) => {
  const a = n % 10, b = n % 100;
  if (a === 1 && b !== 11) return one;
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return few;
  return many;
};
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// Фото, где поднос снят с запасом по краям: кадрируем круг точно по подносу.
const CROP = {
  'images/item-0-0-0.jpg': 'crop-t0', // поднос со столом и соусами вокруг
  'images/item-0-6-0.jpg': 'crop-b1', // чёрные поля сверху и снизу
  'images/item-0-5-2.jpg': 'crop-b2',
};
const cls = (src) => CROP[src] || '';

const usedImages = new Set();
const img = (src) => { if (src) usedImages.add(src); return esc(src); };

// ── Справочник позиций для клиента ──
const ITEMS = {};
const SEARCH = [];
const recommended = new Set(data.recommendedCards || []);
const cardById = {};
const optByKey = {};
for (const sec of data.sections) for (const cat of sec.categories) for (const card of cat.cards) {
  cardById[card.id] = { card, cat, sec };
  for (const o of card.options) {
    optByKey[o.key] = { o, card, cat, sec };
    ITEMS[o.key] = {
      n: card.title,
      l: o.label || '',
      p: o.price,
      o: o.outOfStock ? 1 : 0,
      ph: o.photo || card.photo || '',
      a: 'd-' + card.id,
    };
    if (cls(ITEMS[o.key].ph)) ITEMS[o.key].cl = cls(ITEMS[o.key].ph);
    if (o.cookingOptions) ITEMS[o.key].m = o.cookingOptions;
    if (o.photo) usedImages.add(o.photo);
  }
  if (card.photo) usedImages.add(card.photo);
  const prices = card.options.filter((o) => o.price != null).map((o) => o.price);
  SEARCH.push({
    a: 'd-' + card.id,
    t: card.title,
    d: card.desc || '',
    c: cat.label,
    s: sec.label,
    x: card.options.map((o) => o.label).join(' '),
    pr: prices.length ? (prices.length > 1 ? 'от ' + fmt(Math.min(...prices)) : fmt(prices[0])) : 'нет в наличии',
    ph: card.photo || '',
    cl: cls(card.photo || ''),
  });
}

// ── Иконки ──
const I = {
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>',
  menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h10"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3.5h3l1.5 4.2-2 1.3a11 11 0 0 0 5.9 5.9l1.3-2 4.2 1.5v3a2 2 0 0 1-2.1 2A16.5 16.5 0 0 1 4.6 5.6a2 2 0 0 1 2-2.1z"/></svg>',
  chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 19.5l1.2-3.6A8 8 0 1 1 8.6 19z"/></svg>',
  camera: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6"/></svg>',
  pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
};

// ── Общие части карточек ──
function addBtn(key, title, price, extra = '') {
  return `<button type="button" class="add" data-add data-key="${key}" aria-label="На стол: ${esc(title)}, ${esc(fmt(price))}"${extra}>${I.plus}</button>`;
}
function plate(src, alt, size = '') {
  return `<div class="plate${size}"><img src="${img(src)}" alt="${esc(alt)}" loading="lazy" decoding="async" width="140" height="140" data-ph data-def="${esc(src)}" data-defcls="${cls(src)}" class="${cls(src)}"></div>`;
}
// Переключатель объёма/размера (напитки и любые позиции с несколькими вариантами)
function vols(card) {
  return `<div class="vols" role="group" aria-label="Объём или размер">` + card.options.map((o) => {
    const dis = o.outOfStock || o.price == null;
    return `<button type="button" class="opt vol" aria-pressed="false" data-key="${o.key}" data-price="${o.price == null ? '' : o.price}" data-photo="${esc(o.photo || '')}" data-cls="${cls(o.photo || '')}"${dis ? ' disabled' : ''}>` +
      `<span class="vol__l">${esc(o.label || 'порция')}</span><span class="vol__p">${dis ? 'нет' : fmt(o.price)}</span></button>`;
  }).join('') + `</div>`;
}
// Блок «цена + кнопка» для обычных позиций
function buy(card) {
  const ops = card.options;
  if (ops.length === 1) {
    const o = ops[0];
    if (o.outOfStock || o.price == null) {
      return `<div class="buy"><span class="price price--off">нет в наличии</span><span class="act" data-act="round"><button type="button" class="add" data-key="${o.key}" disabled aria-disabled="true" aria-label="${esc(card.title)} — нет в наличии">${I.plus}</button></span></div>`;
    }
    return `<div class="buy"><span class="price" data-price-out>${fmt(o.price)}</span><span class="act" data-act="round">${addBtn(o.key, card.title + (o.label ? ', ' + o.label : ''), o.price)}</span></div>`;
  }
  return `<div class="buy"><span class="price price--hint" data-price-out>выберите объём</span><span class="act" data-act="round"><button type="button" class="add" disabled aria-label="Сначала выберите объём: ${esc(card.title)}">${I.plus}</button></span></div>`;
}
function single(card) { return card.options.length === 1 ? ` data-single="${card.options[0].key}"` : ''; }
function volNote(card) {
  if (card.options.length !== 1) return '';
  const l = card.options[0].label;
  return l ? `<p class="vol-note">${esc(l)}</p>` : '';
}
function badge(card) {
  return recommended.has(card.id) || card.badge ? `<p class="badge">${esc(card.badge || 'Рекомендуем')}</p>` : '';
}

// ── Манди ──
function seats() { return [0, 1, 2, 3, 4].map((i) => `<span class="seat s${i}"></span>`).join(''); }
function mandiName(t) {
  return t.startsWith('Манди') ? `<em>Манди</em>${esc(t.slice(5))}` : esc(t);
}
const HERO_SRC = 'images/item-0-0-0.jpg';
function mandiCard(card) {
  const slots = [1, 2, 5];
  // Первая карточка не повторяет большое фото героя: до выбора порции показываем поднос из той же серии, что у остальных
  const def = card.photo === HERO_SRC ? ((card.options.find((o) => o.photo && o.photo !== HERO_SRC) || {}).photo || card.photo) : card.photo;
  const optFor = (n) => card.options.find((o) => (o.persons || parseInt(o.label, 10)) === n);
  const avail = card.options.map((o) => o.persons || parseInt(o.label, 10) || 1);
  const min = Math.min(...avail);
  const portions = slots.map((n) => {
    const o = optFor(n);
    if (!o) {
      const why = n < min ? 'только от ' + min : 'нет на ' + n;
      return `<button type="button" class="opt por" disabled aria-disabled="true"><span class="por__n">${n}</span><span class="por__w">${n === 1 ? 'персона' : 'персон'}</span><span class="por__na">${why}</span></button>`;
    }
    const m = /^(\d+)\s+(.+)$/.exec(o.label) || [null, String(n), o.label];
    const pct = o.perPersonVs && o.perPersonVs.pct >= 5 ? o.perPersonVs.pct : 0;
    const pp = o.perPerson && (o.persons || 0) >= 2 ? `<span class="por__pp">по ${fmt(o.perPerson)}</span>` : '';
    const save = pct ? `<span class="save" aria-label="за персону дешевле на ${pct} %, чем ${esc(o.perPersonVs.baseLabel === '1 персона' ? 'на одного' : 'порция «' + o.perPersonVs.baseLabel + '»')}">−${pct}${NB}%</span>` : '';
    return `<button type="button" class="opt por" aria-pressed="false" data-key="${o.key}" data-price="${o.price}" data-seats="${n}" data-photo="${esc(o.photo || '')}" data-cls="${cls(o.photo || '')}" data-pp="${o.perPerson && (o.persons || 0) >= 2 ? esc(fmt(o.perPerson)) : ''}">` +
      `<span class="por__n">${esc(m[1])}</span><span class="por__w">${esc(m[2])}</span><span class="por__p">${fmt(o.price)}</span>${pp}${save}</button>`;
  }).join('');
  const meths = card.options[0].cookingOptions;
  const methHtml = meths ? `<p class="ask ask--sm">Как приготовить судака?</p><div class="meths" role="group" aria-label="Способ приготовления">` +
    meths.map((m) => `<button type="button" class="opt meth" aria-pressed="false" data-meth="${esc(m)}">${esc(cap(m))}</button>`).join('') + `</div>` : '';
  const ups = (card.upsellKeys || []).map((k) => {
    const r = optByKey[k]; if (!r) return '';
    return `<button type="button" class="upb" data-ups data-add data-key="${k}" aria-label="К манди: ${esc(r.card.title)}, ${esc(fmt(r.o.price))}"><span>${esc(r.card.title)}</span><b>${fmt(r.o.price)}</b><i>${I.plus}</i></button>`;
  }).join('');
  return `
<article class="mandi" id="d-${card.id}" data-card data-kind="mandi"${meths ? ' data-need="meth"' : ''}>
  <div class="table" data-seats="0">
    <span class="table__orbit"></span>
    ${seats()}
    <div class="tray"><img src="${img(def)}" alt="${esc(card.title)} — вид сверху" loading="lazy" decoding="async" width="140" height="140" data-ph data-def="${esc(def)}" data-defcls="${cls(def)}" class="${cls(def)}"></div>
  </div>
  <div class="mandi__body">
    ${badge(card)}
    <h4 class="mandi__name">${mandiName(card.title)}</h4>
    <p class="desc">${esc(card.desc)}</p>
    <p class="ask ask--sm">Сколько вас за столом?</p>
    <div class="portions" role="group" aria-label="Порция">${portions}</div>
    ${methHtml}
    <div class="act act--wide" data-act="wide"><button type="button" class="btn-add" disabled>Выберите, сколько вас</button></div>
    ${ups ? `<div class="ups"><p class="ups__h">К этому манди</p><div class="ups__row">${ups}</div></div>` : ''}
  </div>
</article>`;
}

function pairing(cat) {
  const p = cat.pairing; if (!p) return '';
  const rows = p.keys.map((k) => optByKey[k]).filter(Boolean);
  const withPh = rows.filter((r) => r.o.photo || r.card.photo);
  const noPh = rows.filter((r) => !(r.o.photo || r.card.photo));
  const tiles = withPh.map((r) => {
    const src = r.o.photo || r.card.photo;
    return `<div class="pair" data-card data-single="${r.o.key}">
      ${plate(src, r.card.title, ' plate--pair')}
      <p class="pair__name">${esc(r.card.title)}</p>
      <p class="pair__l">${esc(r.o.label)}</p>
      <div class="buy"><span class="price">${fmt(r.o.price)}</span><span class="act" data-act="round">${addBtn(r.o.key, r.card.title + (r.o.label ? ', ' + r.o.label : ''), r.o.price)}</span></div>
    </div>`;
  }).join('');
  const lines = noPh.map((r) => `<li class="trow" data-card data-single="${r.o.key}"><div class="trow__main"><p class="trow__name">${esc(r.card.title)}</p>${r.o.label ? `<p class="trow__desc">${esc(r.o.label)}</p>` : ''}</div><div class="buy"><span class="price">${fmt(r.o.price)}</span><span class="act" data-act="round">${addBtn(r.o.key, r.card.title, r.o.price)}</span></div></li>`).join('');
  return `
<aside class="pairing" aria-labelledby="h-pairing">
  <p class="over over--pist">К подносу</p>
  <h4 class="pairing__title" id="h-pairing">${esc(p.title)}</h4>
  <p class="pairing__sub">${esc(p.subtitle || '')}</p>
  <div class="pairs">${tiles}</div>
  ${lines ? `<ul class="tlist tlist--pair">${lines}</ul>` : ''}
</aside>`;
}

// ── Обычные блюда (строки с круглым фото, зигзаг) ──
function dishRow(card) {
  const multi = card.options.length > 1;
  return `
<article class="dish" id="d-${card.id}" data-card${single(card)}>
  ${plate(card.photo, card.title)}
  <div class="dish__body">
    ${badge(card)}
    <h4 class="dish__name">${esc(card.title)}</h4>
    ${card.desc ? `<p class="dish__desc">${esc(card.desc)}</p>` : ''}
    ${volNote(card)}
    ${multi ? vols(card) : ''}
    ${buy(card)}
  </div>
</article>`;
}

// ── Напитки (сетка 2 колонки) ──
function drinkTile(card, feature) {
  const multi = card.options.length > 1;
  return `
<article class="drink${feature ? ' drink--feature' : ''}" id="d-${card.id}" data-card${single(card)}>
  ${plate(card.photo, card.title, feature ? ' plate--xl' : ' plate--drink')}
  ${badge(card)}
  <h4 class="drink__name">${esc(card.title)}</h4>
  ${volNote(card)}
  ${card.desc ? `<p class="drink__desc">${esc(card.desc)}</p>` : ''}
  ${multi ? vols(card) : ''}
  ${buy(card)}
</article>`;
}

// ── Текстовые строки («Ещё на столе» и списки без фото) ──
function textRow(card) {
  const multi = card.options.length > 1;
  const oos = card.options.length === 1 && card.options[0].outOfStock;
  return `<li class="trow${oos ? ' trow--oos' : ''}${multi ? ' trow--multi' : ''}" id="d-${card.id}" data-card${single(card)}>
    <div class="trow__main">
      <h4 class="trow__name">${esc(card.title)}</h4>
      ${card.desc ? `<p class="trow__desc">${esc(card.desc)}</p>` : ''}
      ${!multi && card.options[0].label ? `<p class="trow__desc">${esc(card.options[0].label)}</p>` : ''}
    </div>
    ${multi ? vols(card) : ''}
    ${buy(card)}
  </li>`;
}
function napkin(cards, heading) {
  if (!cards.length) return '';
  return `<div class="napkin">
    <div class="selvedge" aria-hidden="true"></div>
    ${heading ? `<p class="napkin__h">${esc(heading)}</p>` : ''}
    <ul class="tlist">${cards.map(textRow).join('')}</ul>
  </div>`;
}

function catHead(cat, n) {
  return `<header class="cat-head">
    <p class="cat-count">${n} ${plural(n, 'позиция', 'позиции', 'позиций')}</p>
    <h3 class="cat-title" id="h-${cat.id}">${esc(cat.label)}</h3>
    ${cat.lead ? `<p class="cat-lead">${esc(cat.lead)}</p>` : ''}
  </header>`;
}

function category(sec, cat) {
  const open = `<section class="cat" id="c-${cat.id}" data-sec="${sec.id}" aria-labelledby="h-${cat.id}">`;
  if (cat.layout === 'feature') return mandiSection(sec, cat);
  if (cat.layout === 'list') return `${open}${catHead(cat, cat.cards.length)}${napkin(cat.cards, '')}</section>`;
  const withPh = cat.cards.filter((c) => c.photo);
  const noPh = cat.cards.filter((c) => !c.photo);
  const cover = cat.cover ? `<figure class="cover"><img src="${img(cat.cover)}" alt="${esc(cat.label)}" loading="lazy" decoding="async"></figure>` : '';
  let body;
  if (sec.id === 'drinks') {
    body = `<div class="tiles">${withPh.map((c, i) => drinkTile(c, i === 0 && recommended.has(c.id))).join('')}</div>`;
  } else {
    body = `<div class="rows">${withPh.map(dishRow).join('')}</div>`;
  }
  return `${open}${catHead(cat, cat.cards.length)}${cover}${body}${napkin(noPh, withPh.length ? 'Ещё на столе' : '')}</section>`;
}

function mandiSection(sec, cat) {
  const cards = cat.cards.map(mandiCard);
  cards.splice(2, 0, pairing(cat)); // «С манди берут» — после второй карточки
  const heroSrc = HERO_SRC;
  return `<section class="cat cat--mandi" id="c-${cat.id}" data-sec="${sec.id}" aria-labelledby="h-${cat.id}">
  <div class="hero">
    <div class="hero__lamp" aria-hidden="true"></div>
    <div class="hero__text">
      <p class="over"><span class="status" id="open-state">${esc(meta.hours.replace(", ", " "))}</span><span class="over__sep" aria-hidden="true">·</span>${esc(meta.halalNote)}</p>
      <h3 class="display" id="h-${cat.id}">${esc(cat.label)}</h3>
      <p class="lead">${esc(cat.lead)}</p>
    </div>
    <div class="hero__table">
      <div class="table table--hero" id="hero-table" data-seats="0" aria-hidden="true">
        <span class="table__orbit"></span>
        ${seats()}
        <div class="tray"><img src="${img(heroSrc)}" alt="" width="820" height="820" fetchpriority="high" decoding="async" class="${cls(heroSrc)}"></div>
      </div>
      <div class="party-wrap">
        <p class="ask">Сколько вас за столом?</p>
        <div class="party" role="group" aria-label="Сколько вас за столом">
          <button type="button" aria-pressed="false" data-party="1"><b>1</b><span>персона</span></button>
          <button type="button" aria-pressed="false" data-party="2"><b>2</b><span>персоны</span></button>
          <button type="button" aria-pressed="false" data-party="5"><b>5</b><span>персон</span></button>
        </div>
        <p class="party-note" id="party-note" aria-live="polite">${esc(cat.subtitle ? 'Подносы манди — ' + cat.subtitle : '')}. Выберите — и ниже подсветим порцию у каждого манди.</p>
      </div>
    </div>
    <details class="what">
      <summary>Что такое манди?</summary>
      <p>${esc(cat.descriptionFull)}</p>
    </details>
  </div>
  <div class="mandi-list" id="mandi-list">${cards.join('')}</div>
</section>`;
}

// ── Страница ──
const sections = data.sections.map((sec, si) => {
  const head = si === 0
    ? `<h2 class="sr-only">${esc(sec.label)}</h2>`
    : `<header class="sec-head"><div class="selvedge selvedge--wide" aria-hidden="true"></div><p class="over">${sec.id === 'drinks' ? 'Карак, чай, кофе и лимонады' : 'К караку и чаю'}</p><h2 class="sec-title">${esc(sec.label)}</h2></header>`;
  return `<section class="sec" id="s-${sec.id}" data-sec="${sec.id}">${head}${sec.categories.map((c) => category(sec, c)).join('')}</section>`;
}).join('\n');

const tabs = data.sections.map((s, i) => `<a class="tab${i === 0 ? ' on' : ''}" href="#s-${s.id}" data-sec="${s.id}"${i === 0 ? ' aria-current="true"' : ''}>${esc(s.label)}</a>`).join('');
const chips = data.sections.map((s, si) => s.categories.map((c, ci) =>
  `<a class="chip${si === 0 && ci === 0 ? ' on' : ''}${si === 0 ? '' : ' off'}" href="#c-${c.id}" data-sec="${s.id}">${esc(c.chip || c.label)}</a>`).join('')).join('');
const navList = data.sections.map((s) => `<li><p class="nav__sec">${esc(s.label)}</p><ul>` + s.categories.map((c) =>
  `<li><a href="#c-${c.id}" data-goto="c-${c.id}"><span>${esc(c.label)}</span><small>${c.cards.length}</small></a></li>`).join('') + `</ul></li>`).join('') +
  `<li><p class="nav__sec">Mandi Center</p><ul><li><a href="#about" data-goto="about"><span>О ресторане</span><small>${I.arrow}</small></a></li></ul></li>`;

const L = meta.links;
const about = `
<section class="about" id="about" aria-labelledby="h-about">
  <div class="selvedge selvedge--wide" aria-hidden="true"></div>
  <div class="about__grid">
    <div class="about__photo"><img src="${img('images/hero.jpg')}" alt="Зал ресторана Mandi Center" loading="lazy" decoding="async" width="960" height="1280"></div>
    <div class="about__text">
      <p class="over">О ресторане</p>
      <h2 class="sec-title sec-title--sm" id="h-about">${esc(meta.brand)}</h2>
      <p class="about__tag">${esc(meta.tagline)}</p>
      <dl class="facts">
        <div><dt>Кухня</dt><dd>${esc(meta.cuisine)}<br>${esc(meta.halalNote)}</dd></div>
        <div><dt>Адрес</dt><dd>${esc(meta.address)}</dd></div>
        <div><dt>Часы</dt><dd>${esc(meta.hours)}</dd></div>
      </dl>
      <div class="links">
        <a class="link" href="tel:${esc(L.phone)}">${I.phone}<span>Позвонить</span></a>
        <a class="link" href="${esc(L.whatsapp)}" target="_blank" rel="noopener">${I.chat}<span>WhatsApp</span></a>
        <a class="link" href="${esc(L.instagram)}" target="_blank" rel="noopener">${I.camera}<span>Instagram</span></a>
        <a class="link" href="${esc(L.twogis)}" target="_blank" rel="noopener">${I.pin}<span>2ГИС</span></a>
      </div>
      <p class="allergy">О составе блюд и аллергенах спросите официанта.</p>
    </div>
  </div>
  <p class="foot">Цены в тенге. «Ваш стол» — это список на вашем телефоне: он никуда не отправляется, заказ принимает официант.</p>
</section>`;

const clientData = JSON.stringify({ items: ITEMS, search: SEARCH }).replace(/</g, '\\u003c');

const favicon = "data:image/svg+xml," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#10142B"/><circle cx="32" cy="32" r="17" fill="none" stroke="#F2F1EC" stroke-width="3"/><circle cx="32" cy="32" r="9" fill="#B9E07A"/><circle cx="32" cy="57" r="3" fill="#B9E07A"/><circle cx="32" cy="7" r="3" fill="#B9E07A"/></svg>');

const html = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Mandi Center — меню · Астана</title>
<meta name="description" content="Меню Mandi Center: манди на 1, 2 и 5 персон, карак, лимонады и десерты. ${esc(meta.cuisine)}, ${esc(meta.halalNote.toLowerCase())}. ${esc(meta.address)}, ${esc(meta.hours.toLowerCase())}.">
<meta name="theme-color" content="#10142B">
<meta property="og:title" content="Mandi Center — меню">
<meta property="og:description" content="Манди на 1, 2 и 5 персон, карак, лимонады и десерты. ${esc(meta.address)}.">
<meta property="og:image" content="images/item-0-0-0.jpg">
<link rel="icon" href="${favicon}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+Display:ital,wght@0,400;0,500;0,600;1,400;1,500&family=Onest:wght@400;500;600;700&display=swap">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=El+Messiri:wght@500&text=%D9%85%D9%86%D8%AF%D9%8A&display=swap">
<link rel="preload" as="image" href="images/item-0-0-0.jpg">
<style>
${css}
</style>
</head>
<body>
<a class="skip" href="#s-kitchen">К меню</a>
<header class="top">
  <a class="brand" href="#top" aria-label="Mandi Center — наверх">
    <span class="brand__name">Mandi <em>Center</em></span>
    <span class="brand__ar" lang="ar" dir="rtl">مندي</span>
  </a>
  <button type="button" class="icon-btn" id="open-search" aria-label="Поиск по меню" aria-haspopup="dialog">${I.search}</button>
</header>
<nav class="stick" id="stick" aria-label="Разделы меню">
  <div class="tabs">${tabs}</div>
  <div class="chips" id="chips">${chips}</div>
</nav>
<main class="wrap" id="top">
${sections}
${about}
</main>

<div class="dock" id="dock">
  <div class="dock__in">
    <button type="button" class="dock__nav" id="open-nav" aria-haspopup="dialog" aria-label="Разделы меню">${I.menu}<span>Разделы</span></button>
    <button type="button" class="dock__tray" id="open-cart" aria-haspopup="dialog">
      <span class="fan" id="fan" aria-hidden="true"></span>
      <span class="dock__txt"><span class="dock__t">Ваш стол</span><span class="dock__s" id="dock-s">пока пусто</span></span>
      <span class="dock__sum" id="dock-sum"></span>
    </button>
  </div>
</div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>

<dialog class="sheet" id="cart" aria-labelledby="cart-h">
  <div class="sheet__in">
    <div class="sheet__grip" aria-hidden="true"></div>
    <header class="sheet__head"><h2 id="cart-h">Ваш стол</h2><button type="button" class="icon-btn" data-close aria-label="Закрыть">${I.close}</button></header>
    <div class="bigtray" id="bigtray" aria-hidden="true"></div>
    <ul class="lines" id="lines"></ul>
    <div class="sheet__total"><span>Итого</span><b id="cart-total">0${NB}₸</b></div>
    <p class="note">Это список для официанта. Он хранится только на этом телефоне и никуда не отправляется — чтобы заказать, покажите его официанту.</p>
    <div class="sheet__actions">
      <button type="button" class="btn btn--primary" id="show-waiter">Показать официанту</button>
      <button type="button" class="btn btn--ghost" id="clear">Очистить</button>
    </div>
  </div>
</dialog>

<dialog class="waiter" id="waiter" aria-labelledby="w-h">
  <div class="waiter__in">
    <p class="waiter__over">Mandi Center · заказ гостя</p>
    <h2 id="w-h">Для официанта</h2>
    <p class="waiter__time" id="w-time"></p>
    <ol class="wl" id="w-lines"></ol>
    <div class="wtotal"><span>Итого</span><b id="w-total"></b></div>
    <p class="waiter__note">Список собран гостем в онлайн-меню и никуда не отправлялся.</p>
    <button type="button" class="btn btn--dark" id="w-back">Вернуться к меню</button>
  </div>
</dialog>

<dialog class="sheet sheet--nav" id="nav" aria-labelledby="nav-h">
  <div class="sheet__in">
    <div class="sheet__grip" aria-hidden="true"></div>
    <header class="sheet__head"><h2 id="nav-h">Разделы</h2><button type="button" class="icon-btn" data-close aria-label="Закрыть">${I.close}</button></header>
    <ul class="nav">${navList}</ul>
  </div>
</dialog>

<dialog class="search" id="search" aria-label="Поиск по меню">
  <div class="search__in">
    <div class="search__bar">
      ${I.search}
      <input id="q" type="search" placeholder="Манди, карак, лимонад…" autocomplete="off" enterkeyhint="search" aria-label="Что найти">
      <button type="button" class="search__close" data-close>Закрыть</button>
    </div>
    <div class="search__hint" id="s-hint"><p>Например:</p><div class="search__sugg">${['манди', 'судак', 'карак', 'лимонад', 'кофе', 'чай', 'салат', 'десерт'].map((w) => `<button type="button" data-q="${w}">${w}</button>`).join('')}</div></div>
    <ul class="results" id="results"></ul>
    <p class="search__none" id="s-none" hidden>Ничего не нашлось. Попробуйте другое слово — или спросите официанта.</p>
  </div>
</dialog>

<script type="application/json" id="menu-data">${clientData}</script>
<script>
${js}
</script>
</body>
</html>
`;

fs.writeFileSync(path.join(DIR, 'index.html'), html);

// Фото: копируем недостающие из общей папки проекта (если она рядом) и проверяем, что все на месте.
const shared = path.join(DIR, '..', '..', 'images');
const missing = [];
for (const src of usedImages) {
  const dst = path.join(DIR, src);
  if (!fs.existsSync(dst)) {
    const from = path.join(shared, path.basename(src));
    if (fs.existsSync(from)) { fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(from, dst); }
    else missing.push(src);
  }
}
const keys = (html.match(/data-key="\d+-\d+-\d+"/g) || []).length;
console.log(`index.html: ${(html.length / 1024).toFixed(1)} КБ, фото: ${usedImages.size}, атрибутов data-key: ${keys}`);
if (missing.length) { console.error('Нет фото: ' + missing.join(', ')); process.exit(1); }
