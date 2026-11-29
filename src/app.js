/* Mandi Center · «Сахан» — клиентская часть.
   Разметка меню уже в HTML (собирает build.js). Здесь: выбор порции и объёма,
   «Ваш стол» (только localStorage, никуда не отправляется), экран для официанта,
   липкая навигация, поиск. */
(function () {
  'use strict';

  var D = JSON.parse(document.getElementById('menu-data').textContent);
  var ITEMS = D.items; // key -> {n: название, l: порция/объём, p: цена, o: нет в наличии, ph: фото, a: якорь, m: способы}
  var STORE = 'mandi-sahan-cart';
  var NB = ' ';
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function still() { return !!(mq && mq.matches); }

  var ICON_PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  var ICON_MINUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>';

  function fmt(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, NB) + NB + '₸'; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function plural(n, one, few, many) {
    var a = n % 10, b = n % 100;
    if (a === 1 && b !== 11) return one;
    if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return few;
    return many;
  }
  function $(id) { return document.getElementById(id); }
  function all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  // Строка «Вашего стола»: "ключ" или "ключ|способ" (судак барбекю/фрай — пометка, не новая позиция)
  function base(id) { return String(id).split('|')[0]; }
  function meth(id) { return String(id).split('|')[1] || ''; }
  function note(id) { var it = ITEMS[base(id)]; return [it.l, meth(id)].filter(Boolean).join(' · '); }
  function full(id) { var n = note(id); return ITEMS[base(id)].n + (n ? ', ' + n.replace(' · ', ', ') : ''); }
  function valid(id) {
    var it = ITEMS[base(id)];
    if (!it || it.o || it.p == null) return false;
    var m = meth(id);
    if (m && (!it.m || it.m.indexOf(m) < 0)) return false;
    if (!m && it.m) return false;
    return true;
  }

  // ── Ваш стол: хранится только в этом браузере ──
  var cart = { lines: [], recent: [] };
  (function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (raw && Array.isArray(raw.lines)) raw.lines.forEach(function (l) {
        if (!Array.isArray(l) || !valid(l[0])) return;
        var q = Math.min(99, Math.floor(+l[1]));
        if (q > 0 && !line(String(l[0]))) cart.lines.push([String(l[0]), q]);
      });
      if (raw && Array.isArray(raw.recent)) cart.recent = raw.recent.filter(function (id) { return !!line(id); }).slice(-8);
    } catch (e) { cart = { lines: [], recent: [] }; }
  })();
  function line(id) { for (var i = 0; i < cart.lines.length; i++) if (cart.lines[i][0] === id) return cart.lines[i]; return null; }
  function qty(id) { var l = line(id); return l ? l[1] : 0; }
  function save() { try { localStorage.setItem(STORE, JSON.stringify(cart)); } catch (e) { /* приватный режим — живём без сохранения */ } }
  function count() { return cart.lines.reduce(function (s, l) { return s + l[1]; }, 0); }
  function total() { return cart.lines.reduce(function (s, l) { return s + l[1] * ITEMS[base(l[0])].p; }, 0); }
  function touch(id) { cart.recent = cart.recent.filter(function (x) { return x !== id; }); cart.recent.push(id); cart.recent = cart.recent.slice(-8); }
  function add(id, from) {
    if (!valid(id)) return;
    var l = line(id);
    if (l) l[1] = Math.min(99, l[1] + 1); else cart.lines.push([id, 1]);
    touch(id); save(); renderAll();
    toast('На столе: ' + full(id));
    fly(from, id);
    bump();
  }
  function dec(id) {
    var l = line(id); if (!l) return;
    l[1] -= 1;
    if (l[1] <= 0) {
      cart.lines = cart.lines.filter(function (x) { return x !== l; });
      cart.recent = cart.recent.filter(function (x) { return x !== id; });
    }
    save(); renderAll();
  }
  function clearCart() { cart = { lines: [], recent: [] }; save(); renderAll(); }

  // ── Карточки ──
  function state(card) {
    var key = card.getAttribute('data-single');
    if (card.querySelector('.opt[data-key]')) {
      var s = card.querySelector('.opt[data-key][aria-pressed="true"]');
      key = s ? s.getAttribute('data-key') : null;
    }
    if (!key) return { need: 'opt' };
    if (card.querySelector('.opt[data-meth]')) {
      var m = card.querySelector('.opt[data-meth][aria-pressed="true"]');
      if (!m) return { key: key, need: 'meth' };
      return { key: key, id: key + '|' + m.getAttribute('data-meth') };
    }
    return { key: key, id: key };
  }
  function stepper(id, wide) {
    var name = esc(full(id));
    var mid = wide
      ? '<span class="q">На столе: <b>' + qty(id) + '</b></span>'
      : '<span class="q">' + qty(id) + '</span>';
    return '<div class="step' + (wide ? ' step--wide' : '') + '" role="group" aria-label="Количество: ' + name + '">' +
      '<button type="button" data-dec="' + esc(id) + '" aria-label="Убрать одну: ' + name + '">' + ICON_MINUS + '</button>' + mid +
      '<button type="button" data-inc="' + esc(id) + '" aria-label="Добавить ещё: ' + name + '">' + ICON_PLUS + '</button></div>';
  }
  function renderCard(card) {
    var act = card.querySelector('[data-act]'); if (!act) return;
    var wide = act.getAttribute('data-act') === 'wide';
    var st = state(card);
    if (st.key && ITEMS[st.key] && ITEMS[st.key].o) return; // «нет в наличии» — кнопка остаётся неактивной
    var out = card.querySelector('[data-price-out]');
    if (out) {
      if (st.key) { out.textContent = fmt(ITEMS[st.key].p); out.className = 'price'; }
      else { out.textContent = 'выберите объём'; out.className = 'price price--hint'; }
    }
    var html;
    if (!st.key || st.need) {
      var why = st.need === 'meth' ? 'Выберите: барбекю или фрай' : 'Выберите, сколько вас';
      html = wide
        ? '<button type="button" class="btn-add" disabled>' + why + '</button>'
        : '<button type="button" class="add" disabled aria-label="Сначала выберите объём">' + ICON_PLUS + '</button>';
    } else if (qty(st.id)) {
      html = stepper(st.id, wide);
    } else {
      var it = ITEMS[st.key];
      var label = 'На стол: ' + esc(full(st.id)) + ', ' + fmt(it.p);
      html = wide
        ? '<button type="button" class="btn-add" data-add="' + esc(st.id) + '" data-key="' + st.key + '" aria-label="' + label + '">' + ICON_PLUS + 'На стол · <b>' + fmt(it.p) + '</b></button>'
        : '<button type="button" class="add" data-add="' + esc(st.id) + '" data-key="' + st.key + '" aria-label="' + label + '">' + ICON_PLUS + '</button>';
    }
    // Не перерисовываем без нужды, чтобы не терять фокус
    if (act.getAttribute('data-sig') !== html) {
      var hadFocus = act.contains(document.activeElement);
      act.innerHTML = html; act.setAttribute('data-sig', html);
      if (hadFocus) { var f = act.querySelector('button:not(:disabled)'); if (f) f.focus({ preventScroll: true }); }
    }
  }
  function renderUps() {
    all('[data-ups]').forEach(function (b) {
      var k = b.getAttribute('data-key'), q = qty(k), badge = b.querySelector('.inq');
      b.classList.toggle('in', q > 0);
      if (q) { if (!badge) { badge = document.createElement('span'); badge.className = 'inq'; b.appendChild(badge); } badge.textContent = '×' + q; }
      else if (badge) badge.remove();
    });
  }
  function swapImg(img, src, cls) {
    if (!img || !src) return;
    if (img.getAttribute('src') === src) { img.className = cls || ''; return; }
    if (still()) { img.src = src; img.className = cls || ''; return; }
    img.classList.add('swap');
    setTimeout(function () {
      var done = function () { img.className = cls || ''; };
      img.onload = done; img.onerror = done;
      img.src = src;
      if (img.complete) done();
    }, 160);
  }
  function setTable(card, n) {
    var t = card.querySelector('.table'); if (t) t.setAttribute('data-seats', String(n || 0));
  }
  function selectOpt(btn) {
    var card = btn.closest('[data-card]'); if (!card || btn.disabled) return;
    all('.opt', btn.parentElement).forEach(function (o) { o.setAttribute('aria-pressed', o === btn ? 'true' : 'false'); });
    if (btn.hasAttribute('data-key')) {
      var img = card.querySelector('img[data-ph]');
      var src = btn.getAttribute('data-photo');
      if (src) swapImg(img, src, btn.getAttribute('data-cls'));
      else if (img && card.getAttribute('data-kind') !== 'mandi') swapImg(img, img.getAttribute('data-def'), img.getAttribute('data-defcls') || '');
      if (btn.hasAttribute('data-seats')) setTable(card, btn.getAttribute('data-seats'));
    }
    renderCard(card);
  }
  function unselect(card) {
    all('.opt[data-key]', card).forEach(function (o) { o.setAttribute('aria-pressed', 'false'); });
    var img = card.querySelector('img[data-ph]');
    if (img) swapImg(img, img.getAttribute('data-def'), img.getAttribute('data-defcls') || '');
    setTable(card, 0);
    renderCard(card);
  }

  // «Сколько вас за столом?» — размер стола для всех манди сразу (ничего не добавляет)
  var heroTable = $('hero-table');
  var partyNote = $('party-note');
  function setParty(n) {
    all('[data-party]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-party') === String(n))); });
    if (heroTable) heroTable.setAttribute('data-seats', String(n));
    var missing = [];
    all('[data-kind="mandi"]').forEach(function (card) {
      var btn = card.querySelector('.opt[data-seats="' + n + '"]:not(:disabled)');
      if (btn) selectOpt(btn);
      else { unselect(card); missing.push(card.querySelector('.mandi__name').textContent.trim()); }
    });
    var word = n === 1 ? 'одного' : 'на ' + n + ' ' + plural(n, 'персону', 'персоны', 'персон');
    var txt = n === 1 ? 'Ниже — порции на одного.' : 'Ниже — подносы ' + word + ', с ценой за каждого.';
    if (missing.length) txt += ' ' + missing.join(' и ') + (missing.length > 1 ? ' — в других размерах.' : ' — в другом размере.');
    if (partyNote) partyNote.textContent = txt + ' Добавьте нужный на стол.';
  }

  // ── Нижняя панель, тост, полёт тарелки ──
  var dock = $('dock'), fan = $('fan');
  function mini(id) {
    var it = ITEMS[base(id)];
    if (it.ph) {
      var cls = it.cl ? ' class="' + it.cl + '"' : '';
      return '<span class="mini"><img src="' + esc(it.ph) + '" alt=""' + cls + ' loading="lazy"></span>';
    }
    return '<span class="mini">' + esc(it.n.charAt(0)) + '</span>';
  }
  function renderDock() {
    var c = count();
    dock.classList.toggle('has', c > 0);
    fan.innerHTML = cart.recent.slice(-3).reverse().map(mini).join('');
    $('dock-s').textContent = c ? c + ' ' + plural(c, 'позиция', 'позиции', 'позиций') : 'пока пусто';
    $('dock-sum').textContent = c ? fmt(total()) : '';
    $('open-cart').setAttribute('aria-label', c ? 'Ваш стол: ' + c + ' ' + plural(c, 'позиция', 'позиции', 'позиций') + ', ' + fmt(total()) : 'Ваш стол пока пуст');
  }
  var toastT;
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(function () { t.classList.remove('show'); }, 1800);
  }
  function bump() {
    if (still()) return;
    dock.classList.remove('bump'); void dock.offsetWidth; dock.classList.add('bump');
  }
  function fly(from, id) {
    if (still() || !from || !document.body.animate) return;
    var card = from.closest('[data-card]');
    var src = card && card.querySelector('img[data-ph]');
    var a = (src || from).getBoundingClientRect();
    var b = $('fan').getBoundingClientRect();
    if (!a.width || !b.width) return;
    var el = document.createElement('div'); el.className = 'fly';
    var ph = ITEMS[base(id)].ph;
    if (ph) el.innerHTML = '<img src="' + esc(ph) + '" alt=""' + (ITEMS[base(id)].cl ? ' class="' + ITEMS[base(id)].cl + '"' : '') + '>';
    var x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + 21, y1 = b.top + b.height / 2;
    el.style.left = x0 + 'px'; el.style.top = y0 + 'px';
    document.body.appendChild(el);
    var dx = x1 - x0, dy = y1 - y0;
    el.animate([
      { transform: 'translate(0,0) scale(1.1)', opacity: 1 },
      { transform: 'translate(' + dx * 0.45 + 'px,' + (dy * 0.45 - 70) + 'px) scale(.95)', opacity: 1, offset: 0.5 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.7)', opacity: 0.4 }
    ], { duration: 620, easing: 'cubic-bezier(.45,0,.2,1)' }).onfinish = function () { el.remove(); };
  }

  // ── Шторка «Ваш стол» ──
  var cartDlg = $('cart'), waiterDlg = $('waiter'), navDlg = $('nav'), searchDlg = $('search');
  function renderTray() {
    var box = $('bigtray');
    var ids = cart.lines.map(function (l) { return l[0]; });
    var shown = ids.slice(0, ids.length > 8 ? 7 : 8);
    var rest = ids.length - shown.length;
    var n = shown.length + (rest ? 1 : 0);
    var html = '';
    var k = 0;
    function pos(i) {
      if (n === 1) return 'transform:translate(0,0)';
      var ring = n <= 6 ? n : n - 1; // при 7+ одна тарелка в центре
      if (n > 6 && i === 0) return 'transform:translate(0,0)';
      var j = n > 6 ? i - 1 : i;
      var start = ring === 2 ? 180 : -90; // две тарелки — рядом, слева и справа
      var r = ring === 2 ? 44 : ring <= 4 ? 58 : 72;
      var ang = (start + j * 360 / ring) * Math.PI / 180;
      return 'transform:translate(' + (Math.cos(ang) * r).toFixed(1) + 'px,' + (Math.sin(ang) * r).toFixed(1) + 'px)';
    }
    shown.forEach(function (id) {
      var q = qty(id);
      html += mini(id).replace('<span class="mini">', '<span class="mini" style="' + pos(k) + ';animation-delay:' + (k * 40) + 'ms">').replace(/<\/span>$/, (q > 1 ? '<b>×' + q + '</b>' : '') + '</span>');
      k++;
    });
    if (rest) html += '<span class="mini more" style="' + pos(k) + '">+' + rest + '</span>';
    box.innerHTML = html;
  }
  function renderSheet() {
    var L = $('lines');
    if (!cart.lines.length) {
      L.innerHTML = '<li class="line line--empty">На столе пока ничего нет. Нажмите «+» у блюда — оно появится здесь.</li>';
    } else {
      L.innerHTML = cart.lines.map(function (l) {
        var id = l[0], it = ITEMS[base(id)], n = note(id);
        return '<li class="line">' + mini(id) +
          '<div><p class="line__n">' + esc(it.n) + '</p><p class="line__s">' + (n ? esc(n) + ' · ' : '') + fmt(it.p) + '</p></div>' +
          '<span class="line__sum">' + fmt(it.p * l[1]) + '</span>' + stepper(id, false) + '</li>';
      }).join('');
    }
    renderTray();
    $('cart-total').textContent = fmt(total());
    $('show-waiter').disabled = !cart.lines.length;
    $('clear').hidden = !cart.lines.length;
  }
  var lastFocus = null;
  function openDlg(d) {
    if (!d || d.open) return;
    if (!document.querySelector('dialog[open]')) lastFocus = document.activeElement;
    if (d.showModal) d.showModal(); else d.setAttribute('open', '');
    document.body.classList.add('lock');
  }
  function closeDlg(d) {
    if (!d || !d.open) return;
    if (d.close) d.close(); else d.removeAttribute('open');
    afterClose(); // сразу снимаем блокировку прокрутки — до перехода к разделу
  }
  function afterClose() {
    if (!document.querySelector('dialog[open]')) {
      document.body.classList.remove('lock');
      setTheme('#10142B');
      if (lastFocus && lastFocus.focus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
    }
  }
  [cartDlg, waiterDlg, navDlg, searchDlg].forEach(function (d) {
    d.addEventListener('close', function () { if (d === cartDlg) resetClear(); if (d === waiterDlg) setTheme('#10142B'); afterClose(); });
    d.addEventListener('click', function (e) { if (e.target === d && (d === cartDlg || d === navDlg)) closeDlg(d); }); // тап по фону
  });
  function setTheme(c) { var m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute('content', c); }
  function openWaiter() {
    if (!cart.lines.length) return;
    $('w-lines').innerHTML = cart.lines.map(function (l) {
      var id = l[0], it = ITEMS[base(id)], n = note(id);
      return '<li><span class="wq">' + l[1] + '×</span><span class="wn">' + esc(it.n) + (n ? '<small>' + esc(n) + '</small>' : '') + '</span><span class="wp">' + fmt(it.p * l[1]) + '</span></li>';
    }).join('');
    $('w-total').textContent = fmt(total());
    var d = new Date();
    $('w-time').textContent = count() + ' ' + plural(count(), 'позиция', 'позиции', 'позиций') + ' · ' +
      String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    openDlg(waiterDlg); setTheme('#F2F1EC');
    waiterDlg.scrollTop = 0;
    $('w-back').focus({ preventScroll: true });
  }
  var clearT;
  function resetClear() { var b = $('clear'); clearTimeout(clearT); b.classList.remove('confirm'); b.textContent = 'Очистить'; }

  function renderAll() {
    all('[data-card]').forEach(renderCard);
    renderUps(); renderDock();
    if (cartDlg.open) renderSheet();
  }

  // ── Клики ──
  document.addEventListener('click', function (e) {
    var t = e.target.closest('button, a[data-goto]'); if (!t) return;
    if (t.classList.contains('opt')) { selectOpt(t); return; }
    if (t.hasAttribute('data-party')) { setParty(+t.getAttribute('data-party')); return; }
    if (t.hasAttribute('data-dec')) { dec(t.getAttribute('data-dec')); return; }
    if (t.hasAttribute('data-inc')) { add(t.getAttribute('data-inc'), null); return; }
    if (t.hasAttribute('data-add')) { if (!t.disabled) add(t.getAttribute('data-add') || t.getAttribute('data-key'), t); return; }
    if (t.hasAttribute('data-close')) { closeDlg(t.closest('dialog')); return; }
    if (t.hasAttribute('data-goto')) { e.preventDefault(); var d = t.closest('dialog'); closeDlg(d); goTo(t.getAttribute('data-goto')); return; }
    if (t.hasAttribute('data-q')) { $('q').value = t.getAttribute('data-q'); runSearch(); $('q').focus(); return; }
    switch (t.id) {
      case 'open-cart': renderSheet(); openDlg(cartDlg); return;
      case 'open-nav': openDlg(navDlg); return;
      case 'open-search': openDlg(searchDlg); runSearch(); setTimeout(function () { $('q').focus(); }, 30); return;
      case 'show-waiter': openWaiter(); return;
      case 'w-back': closeDlg(waiterDlg); return;
      case 'clear':
        if (t.classList.contains('confirm')) { resetClear(); clearCart(); }
        else { t.classList.add('confirm'); t.textContent = 'Нажмите ещё раз, чтобы очистить'; clearTimeout(clearT); clearT = setTimeout(resetClear, 3500); }
        return;
    }
  });

  function goTo(id) {
    var el = $(id); if (!el) return;
    el.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' });
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    setTimeout(function () { el.classList.remove('flash'); }, 2000);
  }

  // ── Липкая навигация и подсветка текущего раздела ──
  var nav = $('stick'), chipsBox = $('chips');
  var cats = all('section.cat');
  var current = '';
  function setStickH() { document.documentElement.style.setProperty('--stick-h', nav.offsetHeight + 'px'); }
  function setActive(cat) {
    if (!cat || cat.id === current) return;
    current = cat.id;
    var sec = cat.getAttribute('data-sec'), on = null;
    all('.tab').forEach(function (a) {
      var yes = a.getAttribute('data-sec') === sec;
      a.classList.toggle('on', yes);
      if (yes) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    });
    all('.chip').forEach(function (c) {
      c.classList.toggle('off', c.getAttribute('data-sec') !== sec);
      var yes = c.getAttribute('href') === '#' + cat.id;
      c.classList.toggle('on', yes);
      if (yes) { on = c; c.setAttribute('aria-current', 'true'); } else c.removeAttribute('aria-current');
    });
    if (on) chipsBox.scrollTo({ left: Math.max(0, on.offsetLeft - 20), behavior: still() ? 'auto' : 'smooth' });
  }
  var ticking = false;
  function spy() {
    ticking = false;
    var off = nav.offsetHeight + 40, cur = cats[0];
    for (var i = 0; i < cats.length; i++) {
      if (cats[i].getBoundingClientRect().top - off <= 0) cur = cats[i]; else break;
    }
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = cats[cats.length - 1];
    setActive(cur);
    nav.classList.toggle('is-stuck', nav.getBoundingClientRect().top <= 0 && window.scrollY > 40);
  }
  window.addEventListener('scroll', function () { if (!ticking) { ticking = true; requestAnimationFrame(spy); } }, { passive: true });
  window.addEventListener('resize', function () { setStickH(); spy(); });
  all('.tab').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var sec = $(a.getAttribute('href').slice(1)); if (!sec) return;
      e.preventDefault();
      sec.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' });
      var first = sec.querySelector('section.cat'); if (first) setActive(first);
    });
  });
  all('.chip').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var el = $(a.getAttribute('href').slice(1)); if (!el) return;
      e.preventDefault();
      el.scrollIntoView({ behavior: still() ? 'auto' : 'smooth', block: 'start' });
      setActive(el);
    });
  });

  // ── Поиск ──
  function norm(s) { return String(s).toLowerCase().replace(/ё/g, 'е'); }
  D.search.forEach(function (e) { e.k = norm([e.t, e.d, e.c, e.s, e.x].join(' ')); e.tn = norm(e.t); });
  function runSearch() {
    var q = norm($('q').value.trim());
    var res = $('results'), none = $('s-none'), hint = $('s-hint');
    hint.hidden = !!q;
    if (!q) { res.innerHTML = ''; none.hidden = true; return; }
    var words = q.split(/\s+/);
    var hits = D.search.filter(function (e) { return words.every(function (w) { return e.k.indexOf(w) !== -1; }); });
    hits.sort(function (a, b) {
      var sa = a.tn.indexOf(words[0]) === 0 ? 0 : a.tn.indexOf(words[0]) > 0 ? 1 : 2;
      var sb = b.tn.indexOf(words[0]) === 0 ? 0 : b.tn.indexOf(words[0]) > 0 ? 1 : 2;
      return sa - sb;
    });
    none.hidden = hits.length > 0;
    res.innerHTML = hits.slice(0, 40).map(function (e) {
      var ph = e.ph ? '<span class="mini"><img src="' + esc(e.ph) + '" alt=""' + (e.cl ? ' class="' + e.cl + '"' : '') + ' loading="lazy"></span>' : '<span class="mini">' + esc(e.t.charAt(0)) + '</span>';
      return '<li><button type="button" data-goto="' + esc(e.a) + '">' + ph +
        '<span><span class="r__t">' + esc(e.t) + '</span><span class="r__c">' + esc(e.s) + ' · ' + esc(e.c) + '</span></span>' +
        '<span class="r__p">' + esc(e.pr) + '</span></button></li>';
    }).join('');
  }
  $('q').addEventListener('input', runSearch);
  $('q').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { var f = $('results').querySelector('button'); if (f) f.click(); }
  });

  // ── Открыто ли сейчас (Астана, UTC+5) ──
  (function () {
    var el = $('open-state'); if (!el) return;
    var d = new Date(), h = (d.getUTCHours() + 5) % 24;
    var open = h >= 10; // 10:00–24:00
    el.textContent = open ? 'Открыто до 24:00' : 'Закрыто · откроемся в 10:00';
    el.classList.toggle('closed', !open);
  })();

  setStickH(); renderAll(); spy();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(setStickH);
})();
