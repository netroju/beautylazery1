(function () {
  'use strict';

  var WHATSAPP = 'https://wa.me/79151679292';
  var OPEN_MIN = 9 * 60;
  var CLOSE_MIN = 22 * 60;
  var GALLERY_STEP = 12;

  var $ = function (selector, scope) { return (scope || document).querySelector(selector); };
  var $$ = function (selector, scope) { return Array.prototype.slice.call((scope || document).querySelectorAll(selector)); };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function money(value) {
    return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '\u00a0₽';
  }

  function plural(number, one, few, many) {
    var tail = number % 100;
    if (tail >= 11 && tail <= 14) { return many; }
    tail = number % 10;
    if (tail === 1) { return one; }
    if (tail >= 2 && tail <= 4) { return few; }
    return many;
  }

  function normalize(text) {
    return text.toLowerCase().replace(/ё/g, 'е').trim();
  }

  /* ---------- Шапка и меню ---------- */
  var header = $('.hdr');
  var burger = $('.hdr__burger');
  var menu = $('#menu');

  function onScroll() {
    header.classList.toggle('is-stuck', window.scrollY > 8);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  function setMenu(open) {
    menu.hidden = !open;
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
    document.body.classList.toggle('is-locked', open);
  }
  burger.addEventListener('click', function () { setMenu(menu.hidden); });
  menu.addEventListener('click', function (event) {
    if (event.target.closest('a')) { setMenu(false); }
  });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && !menu.hidden) { setMenu(false); burger.focus(); }
  });
  window.matchMedia('(min-width: 961px)').addEventListener('change', function (event) {
    if (event.matches && !menu.hidden) { setMenu(false); }
  });

  var navLinks = $$('.hdr__nav a');
  if ('IntersectionObserver' in window) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) { return; }
        navLinks.forEach(function (link) {
          var current = link.getAttribute('href') === '#' + entry.target.id;
          link.classList.toggle('is-current', current);
          if (current) { link.setAttribute('aria-current', 'true'); } else { link.removeAttribute('aria-current'); }
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    navLinks.forEach(function (link) {
      var target = $(link.getAttribute('href'));
      if (target) { spy.observe(target); }
    });
  }

  /* ---------- Открыто / закрыто (время московское) ---------- */
  function moscowMinutes() {
    try {
      var parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Moscow', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
      }).formatToParts(new Date());
      var hours = 0;
      var minutes = 0;
      parts.forEach(function (part) {
        if (part.type === 'hour') { hours = Number(part.value) % 24; }
        if (part.type === 'minute') { minutes = Number(part.value); }
      });
      return hours * 60 + minutes;
    } catch (error) {
      return null;
    }
  }

  function updateStatus() {
    var now = moscowMinutes();
    if (now === null) { return; }
    var open = now >= OPEN_MIN && now < CLOSE_MIN;
    $$('[data-open-status]').forEach(function (node) {
      node.textContent = open ? 'Открыто до 22:00' : 'Закрыто до 9:00';
      node.classList.toggle('is-open-now', open);
    });
    $$('[data-open-long]').forEach(function (node) {
      node.textContent = (open ? 'Сейчас открыто — до 22:00.' : 'Сейчас закрыто, откроемся в 9:00.') + ' Запись предварительная.';
    });
  }
  updateStatus();
  setInterval(updateStatus, 60000);

  /* ---------- Прайс-лист: вкладки ---------- */
  var price = $('.price');
  var tabs = $$('.tab');
  var panels = $$('.panel');
  var searchInput = $('#price-search');
  var foundNote = $('#price-found');
  var emptyNote = $('#price-empty');
  var rows = $$('.row');

  function activate(groupId, moveFocus) {
    tabs.forEach(function (tab) {
      var selected = tab.dataset.group === groupId;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      if (selected) {
        if (moveFocus) { tab.focus(); }
        var strip = tab.parentElement;
        if (strip.scrollWidth > strip.clientWidth) {
          strip.scrollTo({ left: tab.offsetLeft - strip.offsetLeft - 20, behavior: reduceMotion ? 'auto' : 'smooth' });
        }
      }
    });
    panels.forEach(function (panel) {
      panel.classList.toggle('is-active', panel.dataset.group === groupId);
    });
  }

  tabs.forEach(function (tab, index) {
    tab.addEventListener('click', function () {
      if (searchInput.value) { searchInput.value = ''; runSearch(); }
      activate(tab.dataset.group, false);
    });
    tab.addEventListener('keydown', function (event) {
      var next = null;
      if (event.key === 'ArrowDown' || event.key === 'ArrowRight') { next = tabs[(index + 1) % tabs.length]; }
      if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') { next = tabs[(index - 1 + tabs.length) % tabs.length]; }
      if (event.key === 'Home') { next = tabs[0]; }
      if (event.key === 'End') { next = tabs[tabs.length - 1]; }
      if (!next) { return; }
      event.preventDefault();
      if (searchInput.value) { searchInput.value = ''; runSearch(); }
      activate(next.dataset.group, true);
    });
  });

  $$('[data-goto]').forEach(function (link) {
    link.addEventListener('click', function () {
      if (searchInput.value) { searchInput.value = ''; runSearch(); }
      activate(link.dataset.goto, false);
    });
  });

  /* ---------- Прайс-лист: поиск ---------- */
  function runSearch() {
    var query = normalize(searchInput.value);
    var words = query.split(/\s+/).filter(Boolean);
    var searching = words.length > 0;
    var found = 0;
    price.classList.toggle('is-searching', searching);
    rows.forEach(function (row) {
      var match = !searching || words.every(function (word) { return row.dataset.search.indexOf(word) !== -1; });
      row.hidden = !match;
      if (match) { found += 1; }
    });
    $$('.plist').forEach(function (list) {
      list.hidden = searching && !$('.row:not([hidden])', list);
    });
    panels.forEach(function (panel) {
      panel.hidden = searching && !$('.plist:not([hidden])', panel);
    });
    foundNote.hidden = !searching || found === 0;
    emptyNote.hidden = !searching || found > 0;
    if (searching && found > 0) {
      foundNote.textContent = plural(found, 'Найдена', 'Найдены', 'Найдено') + ' ' + found + ' ' +
        plural(found, 'услуга', 'услуги', 'услуг') + ' по запросу «' + searchInput.value.trim() + '»';
    }
  }
  searchInput.addEventListener('input', runSearch);

  /* ---------- Выбор услуг и запись ---------- */
  var cart = $('#cart');
  var cartCount = $('#cart-count');
  var cartTotal = $('#cart-total');
  var bookDialog = $('#book');
  var bookSel = $('#book-sel');
  var bookList = $('#book-list');
  var bookTotal = $('#book-total');
  var bookText = $('#book-text');
  var bookWa = $('#book-wa');
  var picked = [];

  function totalText() {
    var sum = picked.reduce(function (acc, row) { return acc + Number(row.dataset.price); }, 0);
    var approx = picked.some(function (row) { return row.dataset.approx === '1'; });
    return (approx ? 'от\u00a0' : '') + money(sum);
  }

  function renderCart() {
    var count = picked.length;
    cart.hidden = count === 0;
    document.body.classList.toggle('has-cart', count > 0);
    cartCount.textContent = count + '\u00a0' + plural(count, 'услуга', 'услуги', 'услуг');
    cartTotal.textContent = count ? '· ' + totalText() : '';
  }

  function toggleRow(row) {
    var button = $('.row__add', row);
    var index = picked.indexOf(row);
    var on = index === -1;
    if (on) { picked.push(row); } else { picked.splice(index, 1); }
    row.classList.toggle('is-picked', on);
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', (on ? 'Убрать из записи: ' : 'Добавить в запись: ') + row.dataset.full);
    renderCart();
  }

  rows.forEach(function (row) {
    $('.row__add', row).addEventListener('click', function () { toggleRow(row); });
  });

  $('#cart-clear').addEventListener('click', function () {
    picked.slice().forEach(toggleRow);
  });

  function whatsappLink() {
    var lines = ['Здравствуйте! Хочу записаться в BeautyLazery.'];
    if (picked.length) {
      lines.push('', 'Услуги:');
      picked.forEach(function (row) {
        lines.push('— ' + row.dataset.full + ' — ' + row.dataset.ptext);
      });
      lines.push('', 'Итого: ' + totalText());
    }
    lines.push('', 'Удобное время: ');
    return WHATSAPP + '?text=' + encodeURIComponent(lines.join('\n'));
  }

  function openBooking() {
    bookList.textContent = '';
    picked.forEach(function (row) {
      var item = document.createElement('li');
      var name = document.createElement('span');
      var cost = document.createElement('span');
      name.textContent = row.dataset.full;
      cost.textContent = row.dataset.ptext;
      item.appendChild(name);
      item.appendChild(cost);
      bookList.appendChild(item);
    });
    bookSel.hidden = picked.length === 0;
    if (picked.length) {
      bookTotal.textContent = '';
      var label = document.createElement('span');
      var value = document.createElement('span');
      label.textContent = 'Итого';
      value.textContent = totalText();
      bookTotal.appendChild(label);
      bookTotal.appendChild(value);
      bookText.textContent = 'Отправьте список в WhatsApp — он уже будет в сообщении. Администратор подтвердит стоимость и подберёт время.';
    } else {
      bookText.textContent = 'Напишите в мессенджер или позвоните — администратор подберёт время. Салон работает ежедневно с 9:00 до 22:00.';
    }
    bookWa.href = whatsappLink();
    if (typeof bookDialog.showModal !== 'function') {
      window.open(bookWa.href, '_blank', 'noopener');
      return;
    }
    if (!menu.hidden) { setMenu(false); }
    bookDialog.showModal();
    document.body.classList.add('is-locked');
  }

  $$('[data-book]').forEach(function (button) {
    button.addEventListener('click', openBooking);
  });

  [bookDialog, $('#lb')].forEach(function (dialog) {
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) { dialog.close(); }
    });
    dialog.addEventListener('close', function () {
      document.body.classList.remove('is-locked');
    });
  });

  /* ---------- Галерея ---------- */
  var gallery = $('#gal');
  var galleryItems = $$('.gal__item', gallery);
  var moreButton = $('#gal-more');
  var chips = $$('.chip[data-filter]');
  var galleryFilter = 'all';
  var galleryOpen = false;

  function matchedItems() {
    return galleryItems.filter(function (item) {
      return galleryFilter === 'all' || item.dataset.cat === galleryFilter;
    });
  }

  function renderGallery() {
    var matched = matchedItems();
    galleryItems.forEach(function (item) { item.hidden = true; });
    matched.forEach(function (item, index) {
      item.hidden = !galleryOpen && index >= GALLERY_STEP;
    });
    moreButton.parentElement.hidden = galleryOpen || matched.length <= GALLERY_STEP;
    moreButton.textContent = 'Показать все ' + matched.length + ' фото';
    gallery.classList.add('is-ready');
  }

  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      galleryFilter = chip.dataset.filter;
      galleryOpen = false;
      chips.forEach(function (other) {
        var on = other === chip;
        other.classList.toggle('is-on', on);
        other.setAttribute('aria-pressed', String(on));
      });
      renderGallery();
    });
  });
  moreButton.addEventListener('click', function () {
    var firstNew = matchedItems()[GALLERY_STEP];
    galleryOpen = true;
    renderGallery();
    if (firstNew) { $('a', firstNew).focus({ preventScroll: true }); }
  });
  renderGallery();

  /* ---------- Просмотр фотографий ---------- */
  var lightbox = $('#lb');
  var lightboxImage = $('#lb-img');
  var lightboxCaption = $('#lb-cap');
  var lightboxCount = $('#lb-count');
  var lightboxSet = [];
  var lightboxIndex = 0;

  function pad(number) { return number < 10 ? '0' + number : String(number); }

  function showPhoto(index) {
    lightboxIndex = (index + lightboxSet.length) % lightboxSet.length;
    var link = lightboxSet[lightboxIndex];
    lightboxImage.width = Number(link.dataset.w);
    lightboxImage.height = Number(link.dataset.h);
    lightboxImage.src = link.href;
    lightboxImage.alt = $('img', link).alt;
    lightboxCaption.textContent = link.dataset.cap;
    lightboxCount.textContent = pad(lightboxIndex + 1) + ' / ' + pad(lightboxSet.length);
    var next = lightboxSet[(lightboxIndex + 1) % lightboxSet.length];
    if (next) { new Image().src = next.href; }
  }

  gallery.addEventListener('click', function (event) {
    var link = event.target.closest('a[data-lb]');
    if (!link || typeof lightbox.showModal !== 'function') { return; }
    event.preventDefault();
    lightboxSet = matchedItems().map(function (item) { return $('a', item); });
    showPhoto(lightboxSet.indexOf(link));
    lightbox.showModal();
    document.body.classList.add('is-locked');
  });
  $('[data-lb-close]').addEventListener('click', function () { lightbox.close(); });
  $('[data-lb-prev]').addEventListener('click', function () { showPhoto(lightboxIndex - 1); });
  $('[data-lb-next]').addEventListener('click', function () { showPhoto(lightboxIndex + 1); });
  lightbox.addEventListener('keydown', function (event) {
    if (event.key === 'ArrowLeft') { showPhoto(lightboxIndex - 1); }
    if (event.key === 'ArrowRight') { showPhoto(lightboxIndex + 1); }
  });
  var touchStartX = null;
  lightbox.addEventListener('touchstart', function (event) {
    touchStartX = event.changedTouches[0].clientX;
  }, { passive: true });
  lightbox.addEventListener('touchend', function (event) {
    if (touchStartX === null) { return; }
    var shift = event.changedTouches[0].clientX - touchStartX;
    touchStartX = null;
    if (Math.abs(shift) > 48) { showPhoto(lightboxIndex + (shift < 0 ? 1 : -1)); }
  }, { passive: true });

  /* ---------- Отзывы ---------- */
  var reviewStrip = $('#revs');
  var reviewPrev = $('#rev-prev');
  var reviewNext = $('#rev-next');

  function checkReviewClamp() {
    $$('.rev').forEach(function (card) {
      var text = $('.rev__text', card);
      var button = $('.rev__more', card);
      if (text.classList.contains('is-open')) { return; }
      button.hidden = text.scrollHeight <= text.clientHeight + 2;
    });
  }
  $$('.rev__more').forEach(function (button) {
    button.addEventListener('click', function () {
      var text = document.getElementById(button.getAttribute('aria-controls'));
      var open = !text.classList.contains('is-open');
      text.classList.toggle('is-open', open);
      button.setAttribute('aria-expanded', String(open));
      button.textContent = open ? 'Свернуть' : 'Читать полностью';
    });
  });
  if (document.fonts && document.fonts.ready) { document.fonts.ready.then(checkReviewClamp); }
  window.addEventListener('load', checkReviewClamp);
  window.addEventListener('resize', checkReviewClamp);

  function reviewStep() {
    var card = $('.rev', reviewStrip);
    return card ? card.getBoundingClientRect().width + 18 : 320;
  }
  function updateReviewNav() {
    var max = reviewStrip.scrollWidth - reviewStrip.clientWidth - 4;
    reviewPrev.disabled = reviewStrip.scrollLeft <= 4;
    reviewNext.disabled = reviewStrip.scrollLeft >= max;
  }
  reviewPrev.addEventListener('click', function () {
    reviewStrip.scrollBy({ left: -reviewStep(), behavior: reduceMotion ? 'auto' : 'smooth' });
  });
  reviewNext.addEventListener('click', function () {
    reviewStrip.scrollBy({ left: reviewStep(), behavior: reduceMotion ? 'auto' : 'smooth' });
  });
  reviewStrip.addEventListener('scroll', updateReviewNav, { passive: true });
  window.addEventListener('resize', updateReviewNav);
  updateReviewNav();

  /* ---------- Карта и появление блоков ---------- */
  var map = $('#map');
  function loadMap() {
    if (!map || map.dataset.loaded) { return; }
    map.dataset.loaded = '1';
    var frame = document.createElement('iframe');
    frame.src = map.dataset.src;
    frame.title = 'BeautyLazery на Яндекс Картах';
    frame.loading = 'lazy';
    frame.allowFullscreen = true;
    map.appendChild(frame);
  }

  var revealNodes = $$('.reveal');
  if ('IntersectionObserver' in window) {
    var mapWatcher = new IntersectionObserver(function (entries) {
      if (entries.some(function (entry) { return entry.isIntersecting; })) {
        loadMap();
        mapWatcher.disconnect();
      }
    }, { rootMargin: '500px 0px' });
    if (map) { mapWatcher.observe(map); }

    var revealer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          revealer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12 });
    revealNodes.forEach(function (node) { revealer.observe(node); });
  } else {
    loadMap();
    revealNodes.forEach(function (node) { node.classList.add('is-in'); });
  }
})();
