// =============================================================
// SEMSA — Mockup JavaScript · Elevación premium
// Reveals on-scroll (IntersectionObserver) · hover magnético
// nav island · menú móvil morph · respeta prefers-reduced-motion
// =============================================================

'use strict';

const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)');
const FINE_POINTER = window.matchMedia('(hover: hover) and (pointer: fine)');

// ── POPULARIDAD: eventos anónimos y agrupados ─────────────────
// El CMS recibe solo slugs y contadores; nunca se envía el texto de búsqueda,
// IP, cookie ni identificador de sesión. En una instalación separada se puede
// definir window.__SEMSA_POPULARITY_ENDPOINT con la URL del CMS.
let pendingCatalogEvents = [];
let catalogEventsTimer = null;

function flushCatalogEvents() {
  if (catalogEventsTimer) { clearTimeout(catalogEventsTimer); catalogEventsTimer = null; }
  if (!pendingCatalogEvents.length) return;
  const events = pendingCatalogEvents.splice(0, 50);
  const endpoint = typeof window.__SEMSA_POPULARITY_ENDPOINT === 'string' && window.__SEMSA_POPULARITY_ENDPOINT.trim()
    ? window.__SEMSA_POPULARITY_ENDPOINT.trim()
    : '/api/public/catalog-events';
  const body = JSON.stringify({ events: events });
  try {
    const blob = new Blob([body], { type: 'application/json' });
    if (navigator.sendBeacon && navigator.sendBeacon(endpoint, blob)) return;
  } catch (e) { /* fallback below */ }
  try {
    fetch(endpoint, {
      method: 'POST', credentials: 'omit', keepalive: true,
      headers: { 'Content-Type': 'application/json' }, body: body,
    }).catch(function () {});
  } catch (e) { /* El catálogo estático sigue funcionando sin el endpoint. */ }
}

function recordCatalogEvents(events) {
  if (!Array.isArray(events) || !events.length) return;
  pendingCatalogEvents = pendingCatalogEvents.concat(events).slice(-50);
  if (!catalogEventsTimer) catalogEventsTimer = window.setTimeout(flushCatalogEvents, 250);
}

document.addEventListener('visibilitychange', function () { if (document.hidden) flushCatalogEvents(); });
window.addEventListener('pagehide', flushCatalogEvents);

function trackProductView() {
  const match = window.location.pathname.match(/\/producto\/([a-z0-9-]+)(?:\.html)?\/?$/i);
  if (!match) return;
  const slug = match[1].toLowerCase();
  const key = 'semsa_product_view_' + slug;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch (e) { /* sin storage, se registra una vez por carga */ }
  recordCatalogEvents([{ kind: 'view', productSlugs: [slug] }]);
}

trackProductView();

// ── NAV ISLAND: estado al hacer scroll ────────────────────────
(function initNavScroll() {
  const nav = document.querySelector('[data-nav]');
  if (!nav) return;
  let ticking = false;
  function update() {
    nav.classList.toggle('is-scrolled', window.scrollY > 24);
    ticking = false;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { window.requestAnimationFrame(update); ticking = true; }
  }, { passive: true });
  update();
})();

// ── MENÚ MÓVIL: morph hamburguesa→X + reveal escalonado ───────
(function initMobileMenu() {
  const burger = document.querySelector('[data-burger]');
  const menu   = document.querySelector('[data-mobile-menu]');
  if (!burger || !menu) return;

  const links = menu.querySelectorAll('.mobile-menu__link');
  links.forEach(function (link, i) { link.style.setProperty('--i', i); });
  let returnFocus = null;

  function setOpen(open) {
    burger.classList.toggle('is-open', open);
    menu.classList.toggle('is-open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
    menu.setAttribute('aria-hidden', String(!open));
    document.body.style.overflow = open ? 'hidden' : '';
    if (open) {
      returnFocus = document.activeElement;
      window.setTimeout(function () { if (links[0]) links[0].focus(); }, 0);
    } else if (returnFocus && typeof returnFocus.focus === 'function') {
      returnFocus.focus();
      returnFocus = null;
    }
  }

  burger.addEventListener('click', function () {
    setOpen(!menu.classList.contains('is-open'));
  });

  // Cerrar al navegar
  menu.querySelectorAll('a[href]').forEach(function (a) {
    a.addEventListener('click', function () { setOpen(false); });
  });

  // Cerrar con Escape
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && menu.classList.contains('is-open')) setOpen(false);
  });

  // Si el teléfono rota a escritorio, libera el scroll y cierra el overlay.
  window.addEventListener('resize', function () {
    if (window.innerWidth > 920 && menu.classList.contains('is-open')) setOpen(false);
  }, { passive: true });
})();

// ── SCROLL SUAVE con offset de la isla flotante ───────────────
(function initSmoothScroll() {
  const OFFSET = 80;
  document.querySelectorAll('a[href^="#"]').forEach(function (link) {
    const href = link.getAttribute('href');
    if (href === '#' || href.length < 2) return;
    link.addEventListener('click', function (e) {
      const target = document.getElementById(href.slice(1));
      if (!target) return;
      e.preventDefault();
      const y = target.getBoundingClientRect().top + window.scrollY - OFFSET;
      window.scrollTo({ top: y, behavior: REDUCED.matches ? 'auto' : 'smooth' });
    });
  });
})();

// ── REVEALS ON-SCROLL: fade-up + blur→0, staggered ────────────
(function initReveals() {
  const targets = document.querySelectorAll('[data-reveal]');
  if (!targets.length) return;

  // Asignar delay escalonado declarado en data-reveal-delay
  targets.forEach(function (el) {
    const d = el.getAttribute('data-reveal-delay');
    if (d) el.style.setProperty('--reveal-delay', d);
  });

  if (REDUCED.matches || !('IntersectionObserver' in window)) {
    targets.forEach(function (el) { el.classList.add('is-visible'); });
    return;
  }

  function show(el) { el.classList.add('is-visible'); }

  const observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        show(entry.target);
        observer.unobserve(entry.target);
      }
    });
  }, { rootMargin: '0px 0px -10% 0px', threshold: 0.12 });

  targets.forEach(function (el) { observer.observe(el); });

  // Red de seguridad: revela de inmediato lo que ya está en/sobre el viewport
  // (cubre above-the-fold y entornos donde el observer no dispara).
  function revealInView() {
    const vh = window.innerHeight || document.documentElement.clientHeight || 0;
    targets.forEach(function (el) {
      if (el.classList.contains('is-visible')) return;
      const top = el.getBoundingClientRect().top;
      if (!vh || top < vh * 0.92) { show(el); observer.unobserve(el); }
    });
  }
  requestAnimationFrame(revealInView);
  // Failsafe final: nada puede quedar permanentemente oculto.
  window.addEventListener('load', function () {
    setTimeout(function () {
      targets.forEach(function (el) {
        if (!el.classList.contains('is-visible')) { show(el); observer.unobserve(el); }
      });
    }, 1400);
  });
})();

// ── HOVER MAGNÉTICO (transform-only, solo puntero fino) ───────
(function initMagnetic() {
  if (REDUCED.matches || !FINE_POINTER.matches) return;
  const els = document.querySelectorAll('[data-magnetic]');
  const STRENGTH = 14;   // px máximos de desplazamiento

  els.forEach(function (el) {
    let raf = null;
    let tx = 0, ty = 0;

    function onMove(e) {
      const r = el.getBoundingClientRect();
      const mx = e.clientX - (r.left + r.width / 2);
      const my = e.clientY - (r.top + r.height / 2);
      tx = (mx / (r.width / 2)) * STRENGTH;
      ty = (my / (r.height / 2)) * STRENGTH;
      if (!raf) raf = requestAnimationFrame(apply);
    }
    function apply() {
      el.style.transform = 'translate(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px)';
      raf = null;
    }
    function reset() {
      if (raf) { cancelAnimationFrame(raf); raf = null; }
      el.style.transform = '';
    }

    el.addEventListener('mousemove', onMove);
    el.addEventListener('mouseleave', reset);
  });
})();

// ── FORMULARIO: feedback visual (solo mockup) ─────────────────
// Envía TODOS los forms de contacto/cotización del sitio a POST /api/public/quote (real,
// persistido en la BD, visible en admin → Clientes). Incluye los productos de la lista de
// cotización (localStorage, compartida con initCatalog/initProductQuote). Fail-visible: si el
// backend no responde (ej. sitio estático sin servidor), muestra error y no borra el form.
(function initForms() {
  var QUOTE_KEY = 'semsa_quote_items';
  function getQuoteItems() {
    try { return JSON.parse(localStorage.getItem(QUOTE_KEY) || '[]'); } catch (e) { return []; }
  }

  document.querySelectorAll('form.form').forEach(function (form) {
    var origen = form.classList.contains('urg__form') ? 'urgencia'
      : (document.querySelector('[data-catalog]') || document.querySelector('.prod')) ? 'ficha-producto'
      : 'web-cotizar';

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = form.querySelector('[type="submit"]');
      var label = btn ? btn.querySelector('span:first-child') : null;
      var original = label ? label.textContent : (btn ? btn.textContent : '');
      // Cada campo del formulario llega al CMS; de las listas se envía el
      // texto visible ("Riesgo de paro de línea"), no el valor interno.
      var field = function (name) {
        var el = form.elements.namedItem(name);
        if (!el) return '';
        if (el.tagName === 'SELECT') return el.value && el.selectedIndex >= 0 ? el.options[el.selectedIndex].text.trim() : '';
        if (el.type === 'checkbox') return el.checked ? 'si' : '';
        return String(el.value || '').trim();
      };
      var payload = {
        nombre: field('nombre'),
        empresa: field('empresa'),
        telefono: field('telefono'),
        email: field('email'),
        ciudad: field('ciudad'),
        tipo: field('tipo'),
        industria: field('industria'),
        urgencia: field('urgencia'),
        equipoExistente: field('equipo_existente'),
        marca: field('marca'),
        modelo: field('modelo'),
        zonaClasificada: field('atex'),
        linea: field('linea'),
        mensaje: field('mensaje'),
        detalle: field('detalle'),
        origen: origen,
        items: getQuoteItems(),
      };

      if (btn) { btn.disabled = true; btn.style.opacity = '.7'; }
      if (label) label.textContent = 'Enviando...';

      fetch('/api/public/quote', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
        .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then(function () {
          if (label) label.textContent = 'Solicitud enviada — le contactaremos en breve';
          if (btn) { btn.style.background = '#4CA000'; btn.style.opacity = '1'; }
          try { localStorage.removeItem(QUOTE_KEY); } catch (e) {}
          var bar = document.querySelector('[data-quote-bar]');
          if (bar) bar.hidden = true;
          setTimeout(function () {
            if (label) label.textContent = original;
            if (btn) { btn.style.background = ''; btn.disabled = false; }
            form.reset();
          }, 4000);
        })
        .catch(function () {
          if (label) label.textContent = 'No se pudo enviar — intente de nuevo o use WhatsApp';
          if (btn) { btn.style.background = '#C0392B'; btn.style.opacity = '1'; }
          setTimeout(function () {
            if (label) label.textContent = original;
            if (btn) { btn.style.background = ''; btn.disabled = false; }
          }, 3500);
        });
    });
  });
})();

// ── TITULARES: reveal palabra por palabra (hero + page-hero) ──
(function initHeadlineReveal() {
  if (REDUCED.matches) return;
  const headings = document.querySelectorAll('.hero__heading, .page-hero__title');
  headings.forEach(function (h) {
    if (h.classList.contains('headline-split')) return;

    // Divide en "unidades": palabras de nodos de texto; los elementos
    // (p.ej. el acento "Ingersoll Rand") se conservan como una unidad.
    const units = [];
    Array.prototype.slice.call(h.childNodes).forEach(function (node) {
      if (node.nodeType === 3) {
        node.textContent.split(/(\s+)/).forEach(function (part) {
          if (!part) return;
          if (/^\s+$/.test(part)) units.push(document.createTextNode(' '));
          else units.push(part);
        });
      } else {
        units.push(node);
      }
    });

    h.textContent = '';
    let i = 0;
    units.forEach(function (u) {
      if (typeof u !== 'string' && u.nodeType === 3) { h.appendChild(u); return; }
      const w = document.createElement('span');
      w.className = 'w';
      const inner = document.createElement('span');
      inner.className = 'w__inner';
      inner.style.setProperty('--wi', i++);
      if (typeof u === 'string') inner.textContent = u;
      else inner.appendChild(u);
      w.appendChild(inner);
      h.appendChild(w);
    });

    h.classList.add('headline-split');
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { h.classList.add('is-played'); });
    });
  });
})();

// ── TRUST BAND: contadores al entrar en viewport ──────────────
(function initCounters() {
  const nums = document.querySelectorAll('.trust__num');
  if (!nums.length || REDUCED.matches || !('IntersectionObserver' in window)) return;

  function animate(el) {
    const raw = el.textContent.trim();
    const plus = raw.charAt(0) === '+';
    const target = parseInt(raw.replace(/[^0-9]/g, ''), 10);
    if (isNaN(target)) return;
    // Años ruedan desde cerca (target-24); conteos "+N" desde 0.
    const from = plus ? 0 : Math.max(0, target - 24);
    const dur = plus ? 900 : 800;
    const t0 = performance.now();
    function frame(now) {
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 3); // easeOutCubic
      const val = Math.round(from + (target - from) * eased);
      el.textContent = (plus ? '+' : '') + val;
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  const io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        animate(entry.target);
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.6 });

  nums.forEach(function (el) { io.observe(el); });
})();

// ── BARRA DE PROGRESO DE SCROLL ───────────────────────────────
(function initScrollProgress() {
  const bar = document.createElement('div');
  bar.className = 'scroll-progress';
  bar.setAttribute('aria-hidden', 'true');
  document.body.appendChild(bar);

  let ticking = false;
  function update() {
    const doc = document.documentElement;
    const max = doc.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(1, window.scrollY / max) : 0;
    bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    ticking = false;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { window.requestAnimationFrame(update); ticking = true; }
  }, { passive: true });
  window.addEventListener('resize', function () {
    if (!ticking) { window.requestAnimationFrame(update); ticking = true; }
  }, { passive: true });
  update();
})();

// ── HERO VIDEO: reproduce con gates + pausa fuera de viewport ──
(function initHeroVideo() {
  const video = document.querySelector('[data-hero-video]');
  if (!video) return;
  const hero = video.closest('.hero');
  const conn = navigator.connection || navigator.webkitConnection || navigator.mozConnection;
  const saveData = !!(conn && (conn.saveData || /(^|[^a-z])2g$/.test(conn.effectiveType || '')));
  const mobile = window.matchMedia('(max-width: 767px)').matches;

  // Gates: reduced-motion o ahorro de datos → no se reproduce; queda el póster.
  if (REDUCED.matches || saveData || mobile) {
    if (hero) hero.classList.add('hero--static');
    return;
  }

  function tryPlay() {
    const p = video.play();
    if (p && typeof p.catch === 'function') {
      p.catch(function () { if (hero) hero.classList.add('hero--static'); });
    }
  }
  function pause() { try { video.pause(); } catch (e) {} }

  // Reproduce sólo cuando el hero está a la vista (ahorra CPU/batería).
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) tryPlay(); else pause();
      });
    }, { threshold: 0.2 });
    io.observe(video);
  } else {
    tryPlay();
  }

  // Pausa al ocultar la pestaña; reanuda si el hero sigue a la vista.
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { pause(); return; }
    const r = video.getBoundingClientRect();
    if (r.bottom > 0 && r.top < (window.innerHeight || 0)) tryPlay();
  });
})();

// ── CATÁLOGO DINÁMICO: productos desde data/catalogo.json (catalogo.html) ──
(function initCatalog() {
  const root = document.querySelector('[data-catalog]');
  if (!root) return;
  const grid = root.querySelector('[data-cat-grid]');
  const brandsBox = root.querySelector('[data-cat-brands]');
  const catSelect = root.querySelector('[data-cat-category]');
  const divisionSelect = root.querySelector('[data-cat-division]');
  const searchInput = root.querySelector('[data-cat-search]');
  const countEl = root.querySelector('[data-cat-count]');
  const emptyEl = root.querySelector('[data-cat-empty]');
  const moreBtn = root.querySelector('[data-cat-more]');
  const resetBtn = root.querySelector('[data-cat-reset]');
  const PER = 60;

  let all = [], filtered = [], shown = 0;
  let fMarca = '', fCat = '', fApp = '', fDiv = '', fQuery = '';
  const APP_INDUSTRIES = { automotriz: 'automotriz-y-autopartes', quimica: 'quimica-y-petroquimica', manufactura: 'manufactura-general' };
  const sentSearches = Object.create(null);
  const added = new Set();   // lista de cotización (persiste entre re-renders)

  const norm = function (s) {
    return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  };
  const jslug = function (s) {
    return norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  };
  const esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  // Fallback visual para productos que todavía no tienen fotografía propia.
  // El CMS normalmente ya entrega esta ruta; el mapa también protege el
  // preview estático si se crea un producto nuevo sin imagen.
  const BRAND_LOGOS = {
    'ingersoll-rand': 'assets/img/brands/ingersoll-rand.svg', desoutter: 'assets/img/brands/ingersoll-rand.svg',
    aro: 'assets/img/brands/aro.svg', cleco: 'assets/img/brands/cleco.svg', graco: 'assets/img/brands/graco.svg',
    carlisle: 'assets/img/brands/binks.svg', sames: 'assets/img/brands/sames.svg', rivit: 'assets/img/brands/rivit.svg',
    apex: 'assets/img/brands/apex.svg', kolver: 'assets/img/brands/kolver.svg', gearwrench: 'assets/img/brands/gearwrench.svg',
    weller: 'assets/img/brands/weller.svg', crane: 'assets/img/brands/crane.svg', makita: 'assets/img/brands/makita.svg',
    durofix: 'assets/img/brands/durofix.svg', estic: 'assets/img/brands/estic.svg', lubbering: 'assets/img/brands/lubbering.svg',
    hitachi: 'assets/img/brands/hitachi.svg', endo: 'assets/img/brands/endo.png',
    cm: 'assets/img/brands/cm.svg', yale: 'assets/img/brands/yale.svg', 'mp-pumps': 'assets/img/brands/mp-pumps.png',
  };
  function brandLogoFor(p) {
    const slug = norm(p.marca_slug || p.brand || '').replace(/\s+/g, '-');
    return BRAND_LOGOS[slug] || '';
  }
  function imageUrl(src) {
    return src.charAt(0) === '/' || src.indexOf('assets/') === 0 ? src : 'assets/img/catalogo/' + src;
  }
  function brandFallback(p) {
    return '<span class="product-card__brand-fallback" role="img" aria-label="Marca ' + esc(p.brand || 'SEMSA') + '">' + esc(p.brand || 'SEMSA') + '</span>';
  }
  function productImageMarkup(p) {
    const fallback = brandLogoFor(p);
    const hasPlaceholder = /(?:^|\/)ph-[^/]+$/i.test(p.img || '');
    const source = hasPlaceholder ? fallback : (p.img || fallback);
    if (!source) return brandFallback(p);
    const isLogo = Boolean(p.imageIsBrandLogo || !p.img || hasPlaceholder);
    return '<img class="product-card__img' + (isLogo ? ' product-card__img--brand' : '') + '" src="' + esc(imageUrl(source)) + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async" width="300" height="300" data-brand-fallback="' + esc(fallback) + '" data-brand-name="' + esc(p.brand || 'SEMSA') + '" data-brand-logo="' + (isLogo ? 'true' : 'false') + '">';
  }
  grid.addEventListener('error', function (event) {
    const image = event.target;
    if (!image || image.tagName !== 'IMG' || !image.classList.contains('product-card__img')) return;
    const fallback = image.getAttribute('data-brand-fallback') || '';
    if (fallback && image.getAttribute('data-fallback-used') !== 'true') {
      image.setAttribute('data-fallback-used', 'true');
      image.setAttribute('data-brand-logo', 'true');
      image.src = fallback;
      const note = image.closest('.product-card__media')?.querySelector('[data-product-image-note]');
      if (note) note.textContent = 'Logotipo de marca.';
      return;
    }
    const fallbackText = document.createElement('span');
    fallbackText.className = 'product-card__brand-fallback';
    fallbackText.setAttribute('role', 'img');
    fallbackText.setAttribute('aria-label', 'Marca ' + (image.getAttribute('data-brand-name') || 'SEMSA'));
    fallbackText.textContent = image.getAttribute('data-brand-name') || 'SEMSA';
    image.replaceWith(fallbackText);
    const note = fallbackText.closest('.product-card__media')?.querySelector('[data-product-image-note]');
    if (note) note.textContent = 'Marca de referencia.';
  }, true);

  function cardHTML(p) {
    const isAdded = added.has(p.name);
    const href = 'producto/' + esc(p.slug) + '.html';
    const sku = p.sku ? '<p class="pcard__sku">SKU: ' + esc(p.sku) + '</p>' : '';
    const desc = p.desc ? '<p class="product-card__spec">' + esc(p.desc) + '</p>' : '';
    const badgeLabel = p.featured ? (p.featuredLabel || 'Producto destacado') : '';
    const badge = badgeLabel
      ? '<span class="pcard__badge">' + esc(badgeLabel) + '</span>'
      : '';
    const source = /(?:^|\/)ph-[^/]+$/i.test(p.img || '') ? brandLogoFor(p) : (p.img || brandLogoFor(p));
    const img = productImageMarkup(p);
    return '<article class="product-card">' +
      '<a class="product-card__media" href="' + href + '" aria-label="Ver ' + esc(p.name) + '">' + img +
        '<span class="product-card__cat">' + esc(p.cat) + '</span>' + badge +
        (source ? '<small class="product-image-note product-image-note--overlay" data-product-image-note>' + (p.imageIsBrandLogo || !p.img || /(?:^|\/)ph-[^/]+$/i.test(p.img || '') ? 'Logotipo de marca.' : 'Imagen de referencia.') + '</small>' : '') +
      '</a>' +
      '<div class="product-card__body">' +
        '<span class="pcard__brand">' + esc(p.brand) + '</span>' +
        '<h2 class="product-card__title"><a href="' + href + '">' + esc(p.name) + '</a></h2>' +
        sku + desc +
        '<div class="product-card__actions">' +
          '<button type="button" class="product-card__add' + (isAdded ? ' is-added' : '') +
            '" data-add-quote data-product="' + esc(p.name) + '">' +
            (isAdded ? '✓ Agregado' : '+ Agregar a cotización') + '</button>' +
          '<a class="product-card__quote" href="' + href + '">Ver ficha</a>' +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function matches(p) {
    if (fMarca && p.marca_slug !== fMarca) return false;
    if (fCat && p.cat_slug !== fCat) return false;
    if (fApp && !(p.aplicaciones || []).some(function (a) { return jslug(a) === fApp; }) && !(p.industrias || []).some(function (slug) { return slug === fApp || slug === APP_INDUSTRIES[fApp]; })) return false;
    if (fDiv && (p.division_slug || jslug(p.division)) !== fDiv) return false;
    if (fQuery) {
      const hay = norm(p.name) + ' ' + norm(p.sku) + ' ' + norm(p.brand);
      if (hay.indexOf(fQuery) === -1) return false;
    }
    return true;
  }

  function syncURL() {
    const q = [];
    if (fMarca) q.push('marca=' + fMarca);
    if (fCat) q.push('categoria=' + fCat);
    if (fApp) q.push('aplicacion=' + fApp);
    if (fDiv) q.push('division=' + fDiv);
    if (fQuery) q.push('q=' + encodeURIComponent(searchInput.value.trim()));
    try { history.replaceState(null, '', location.pathname + (q.length ? '?' + q.join('&') : '')); } catch (e) {}
  }

  function applyFilters() {
    buildBrands();
    buildCats();
    filtered = all.filter(matches);
    shown = 0;
    grid.innerHTML = '';
    render();
    syncURL();
    // Registra la intención de búsqueda con los cinco primeros resultados,
    // nunca el texto de la consulta. El dedupe por página evita inflar las
    // métricas mientras el usuario escribe o cambia entre filtros.
    if (fQuery.length >= 2) {
      const slugs = filtered.slice(0, 5).map(function (p) { return p.slug; }).filter(Boolean);
      const signature = fQuery + '|' + slugs.join(',');
      if (slugs.length && !sentSearches[signature]) {
        sentSearches[signature] = true;
        recordCatalogEvents([{ kind: 'search', productSlugs: slugs }]);
      }
    }
  }

  function render() {
    const next = filtered.slice(shown, shown + PER);
    grid.insertAdjacentHTML('beforeend', next.map(cardHTML).join(''));
    shown += next.length;
    countEl.textContent = String(filtered.length);
    if (emptyEl) emptyEl.hidden = filtered.length !== 0;
    if (moreBtn) moreBtn.hidden = shown >= filtered.length;
    grid.setAttribute('aria-busy', 'false');
  }

  function buildBrands() {
    const counts = {}, slugOf = {};
    all.filter(function (p) { return !fDiv || (p.division_slug || jslug(p.division)) === fDiv; }).forEach(function (p) { counts[p.brand] = (counts[p.brand] || 0) + 1; slugOf[p.brand] = p.marca_slug; });
    const brands = Object.keys(counts).sort(function (a, b) {
      if (a === 'Otros') return 1; if (b === 'Otros') return -1;
      return counts[b] - counts[a];
    });
    let html = '<button type="button" class="catalog__filter' + (fMarca ? '' : ' is-active') + '" data-marca="">Todas <b>' + Object.values(counts).reduce(function (total, count) { return total + count; }, 0) + '</b></button>';
    brands.forEach(function (b) {
      const s = slugOf[b] || jslug(b);
      html += '<button type="button" class="catalog__filter' + (fMarca === s ? ' is-active' : '') + '" data-marca="' + esc(s) + '">' + esc(b) + ' <b>' + counts[b] + '</b></button>';
    });
    brandsBox.innerHTML = html;
  }

  function buildCats() {
    const counts = {}, nameOf = {};
    catSelect.replaceChildren(new Option('Todas las categorías', ''));
    all.filter(function (p) { return (!fMarca || p.marca_slug === fMarca) && (!fDiv || (p.division_slug || jslug(p.division)) === fDiv); }).forEach(function (p) { counts[p.cat_slug] = (counts[p.cat_slug] || 0) + 1; nameOf[p.cat_slug] = p.cat; });
    Object.keys(counts).filter(function (s) { return s && nameOf[s]; }).sort(function (a, b) { return nameOf[a].localeCompare(nameOf[b], 'es'); })
      .forEach(function (s) {
        const o = document.createElement('option');
        o.value = s; o.textContent = nameOf[s] + ' (' + counts[s] + ')';
        if (s === fCat) o.selected = true;
        catSelect.appendChild(o);
      });
  }

  brandsBox.addEventListener('click', function (e) {
    const btn = e.target.closest('.catalog__filter');
    if (!btn) return;
    fMarca = btn.getAttribute('data-marca') || '';
    fCat = '';
    brandsBox.querySelectorAll('.catalog__filter').forEach(function (b) {
      b.classList.toggle('is-active', b === btn);
    });
    applyFilters();
  });
  catSelect.addEventListener('change', function () { fCat = catSelect.value; applyFilters(); });
  if (divisionSelect) divisionSelect.addEventListener('change', function () {
    fDiv = divisionSelect.value; fMarca = ''; fCat = ''; applyFilters();
  });
  let tDeb;
  searchInput.addEventListener('input', function () {
    clearTimeout(tDeb);
    tDeb = setTimeout(function () { fQuery = norm(searchInput.value.trim()); applyFilters(); }, 180);
  });
  if (moreBtn) moreBtn.addEventListener('click', render);
  if (resetBtn) resetBtn.addEventListener('click', function () {
    fMarca = ''; fCat = ''; fApp = ''; fDiv = ''; fQuery = '';
    searchInput.value = ''; catSelect.value = '';
    if (divisionSelect) divisionSelect.value = '';
    brandsBox.querySelectorAll('.catalog__filter').forEach(function (b, i) { b.classList.toggle('is-active', i === 0); });
    applyFilters();
  });

  // Lista de cotización (delegación, tolera cards dinámicas) — persiste en localStorage
  // para que el form de "Solicitar cotización" (initForms) la incluya al enviar.
  (function () {
    const bar = document.querySelector('[data-quote-bar]');
    if (!bar) return;
    const countQ = bar.querySelector('[data-quote-count]');
    const wordQ = bar.querySelector('[data-quote-word]');
    grid.addEventListener('click', function (e) {
      const btn = e.target.closest('[data-add-quote]');
      if (!btn) return;
      const id = btn.getAttribute('data-product') || '';
      if (added.has(id)) {
        added.delete(id); btn.classList.remove('is-added'); btn.textContent = '+ Agregar a cotización';
      } else {
        added.add(id); btn.classList.add('is-added'); btn.textContent = '✓ Agregado';
      }
      if (countQ) countQ.textContent = String(added.size);
      if (wordQ) wordQ.textContent = added.size === 1 ? 'producto' : 'productos';
      bar.hidden = added.size === 0;
      try { localStorage.setItem('semsa_quote_items', JSON.stringify(Array.from(added))); } catch (e) {}
    });
  })();

  fetch('/api/public/catalogo')
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .catch(function () { return fetch('data/catalogo.json?v=20261022143000', { cache: 'no-store' }).then(function (r) { return r.json(); }); })
    .then(function (data) {
      all = data;
      const vM = {}, vC = {}, vA = {}, vD = {};
      all.forEach(function (p) {
        vM[p.marca_slug] = 1; vC[p.cat_slug] = 1;
        (p.aplicaciones || []).forEach(function (a) { vA[jslug(a)] = 1; });
        (p.industrias || []).forEach(function (slug) { vA[slug] = 1; });
        if (p.division) vD[p.division_slug || jslug(p.division)] = p.division;
      });
      const q = new URLSearchParams(location.search);
      fMarca = q.get('marca') || '';
      if (fMarca === 'zimmerman') fMarca = 'ingersoll-rand';
      if (!vM[fMarca]) fMarca = '';
      fCat = q.get('categoria') || ''; if (!vC[fCat]) fCat = '';
      fApp = q.get('aplicacion') || ''; if (!vA[fApp] && !vA[APP_INDUSTRIES[fApp]]) fApp = '';
      fDiv = q.get('division') || ''; if (!vD[fDiv]) fDiv = '';
      searchInput.value = q.get('q') || ''; fQuery = norm(searchInput.value.trim());
      if (divisionSelect) Object.keys(vD).forEach(function (slug) {
        const option = new Option(vD[slug], slug); option.selected = slug === fDiv; divisionSelect.appendChild(option);
      });
      applyFilters();
    })
    .catch(function (err) {
      grid.setAttribute('aria-busy', 'false');
      grid.innerHTML = '<p class="catalog__disclaimer">No se pudo cargar el catálogo (' + esc(err.message) +
        '). La página debe servirse por HTTP (no funciona abriendo el archivo directo).</p>';
    });
})();

/* ─── FICHA DE PRODUCTO: lista de cotización (páginas producto/<slug>.html) ─── */
(function initProductQuote() {
  if (document.querySelector('[data-catalog]')) return;   // el catálogo ya gestiona su propia lista
  const bar = document.querySelector('[data-quote-bar]');
  if (!bar) return;
  const countQ = bar.querySelector('[data-quote-count]');
  const wordQ = bar.querySelector('[data-quote-word]');
  let added = new Set();
  try { added = new Set(JSON.parse(localStorage.getItem('semsa_quote_items') || '[]')); } catch (e) {}
  if (added.size) {
    document.querySelectorAll('[data-add-quote]').forEach(function (btn) {
      if (added.has(btn.getAttribute('data-product'))) { btn.classList.add('is-added'); btn.textContent = '✓ Agregado'; }
    });
    if (countQ) countQ.textContent = String(added.size);
    if (wordQ) wordQ.textContent = added.size === 1 ? 'producto' : 'productos';
    bar.hidden = false;
  }
  document.addEventListener('click', function (ev) {
    const btn = ev.target.closest('[data-add-quote]');
    if (!btn) return;
    const id = btn.getAttribute('data-product') || '';
    if (added.has(id)) { added.delete(id); btn.classList.remove('is-added'); btn.textContent = '+ Agregar a cotización'; }
    else { added.add(id); btn.classList.add('is-added'); btn.textContent = '✓ Agregado'; }
    if (countQ) countQ.textContent = String(added.size);
    if (wordQ) wordQ.textContent = added.size === 1 ? 'producto' : 'productos';
    bar.hidden = added.size === 0;
    try { localStorage.setItem('semsa_quote_items', JSON.stringify(Array.from(added))); } catch (e) {}
  });
})();

/* ─── HOME: "Lo más solicitado" — datos editoriales del CMS ─── */
(function initFeaturedStrip() {
  const strip = document.querySelector('[data-featured-strip]');
  if (!strip) return;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var FALLBACK = [{"s":"polipasto-electrico-de-cadena-de-1-t-elk50-2nd100","n":"Polipasto Electrico de Cadena de 1 t. ELK50-2ND100 Ingersoll Rand","b":"Ingersoll Rand","d":"Manejo de Material","ds":"manejo-de-material","i":"polipasto-electrico-de-cadena-de-1-t-elk50-2nd100.webp","r":1},{"s":"bomba-de-diafragma-9","n":"Bomba neumática Aro 666100-322-C","b":"Aro","d":"Equipo de Bombeo","ds":"equipo-de-bombeo","i":"bomba-de-diafragma-9.webp"},{"s":"bomba-endura-flo","n":"Bomba Endura-Flo","b":"Graco","d":"Manejo de Fluidos","ds":"manejo-de-fluidos","i":"bomba-endura-flo.webp","r":1},{"s":"riv710-herramienta-a-bateria-para-remaches","n":"RIV710 Remachadora de Batería Rivit","b":"Rivit","d":"Ensamble","ds":"ensamble","i":"riv710-herramienta-a-bateria-para-remaches.webp"},{"s":"polipasto-neumatico-7776e-2c10-c6s","n":"Polipasto neumatico 7776E-2C10-C6S","b":"Aro","d":"Manejo de Material","ds":"manejo-de-material","i":"polipasto-neumatico-7776e-2c10-c6s.webp"},{"s":"pistola-de-impacto","n":"Pistola de impacto 2190Ti","b":"Ingersoll Rand","d":"Ensamble","ds":"ensamble","i":"pistola-de-impacto.webp","r":1},{"s":"dosificador","n":"Dosificador PR70","b":"Graco","d":"Manejo de Fluidos","ds":"manejo-de-fluidos","i":"dosificador.webp"},{"s":"bomba-de-grasa","n":"Bomba de grasa Aro LP2002-W","b":"Aro","d":"Equipo de Bombeo","ds":"equipo-de-bombeo","i":"bomba-de-grasa.webp"},{"s":"llave-de-impacto-inalambrico","n":"Llave de impacto inalambrico WT01","b":"Makita","d":"Ensamble","ds":"ensamble","i":"llave-de-impacto-inalambrico.webp"},{"s":"polipasto-electricos-de-cadena-2","n":"Polipasto eléctrico de Cadena 1-5 T. Serie S Hitachi","b":"Hitachi","d":"Manejo de Material","ds":"manejo-de-material","i":"polipasto-electricos-de-cadena-2.webp"},{"s":"binks-bombas-de-serie-maple-2","n":"Binks Bombas de Serie Maple 15/25","b":"Carlisle","d":"Manejo de Fluidos","ds":"manejo-de-fluidos","i":"binks-bombas-de-serie-maple-2.webp"},{"s":"aprietatuercas-angular","n":"Aprietatuercas angular 19RAA04AM2 Cleco","b":"Cleco","d":"Ensamble","ds":"ensamble","i":"aprietatuercas-angular.webp"},{"s":"bomba-de-aceite-af0409a13pfl1","n":"Bomba de aceite Aro AF0409A13PFL1","b":"Aro","d":"Equipo de Bombeo","ds":"equipo-de-bombeo","i":"bomba-de-aceite-af0409a13pfl1.webp"},{"s":"polipasto-electrico-de-cadena-de-2-t-elk100-2nd200","n":"Polipasto Electrico de Cadena de 2 t. ELK100-2ND200 Ingersoll Rand","b":"Ingersoll Rand","d":"Manejo de Material","ds":"manejo-de-material","i":"polipasto-electrico-de-cadena-de-2-t-elk100-2nd200.webp"},{"s":"sanispray-hp-65","n":"SaniSpray HP 65 25R792","b":"Graco","d":"Manejo de Fluidos","ds":"manejo-de-fluidos","i":"sanispray-hp-65.webp"},{"s":"cizalla-neumatica","n":"Cizalla neumatica 7802SA","b":"Ingersoll Rand","d":"Ensamble","ds":"ensamble","i":"cizalla-neumatica.webp"},{"s":"bomba-de-diafragma-27","n":"Bomba de diafragma Aro 66605J-3EB","b":"Aro","d":"Equipo de Bombeo","ds":"equipo-de-bombeo","i":"bomba-de-diafragma-27.webp"},{"s":"atornillador-de-impacto-inalambrico","n":"Atornillador de impacto inalambrico DTD154RFE","b":"Makita","d":"Ensamble","ds":"ensamble","i":"atornillador-de-impacto-inalambrico.webp"},{"s":"paquetes-de-bomba-triton","n":"Paquetes de bomba Triton","b":"Graco","d":"Manejo de Fluidos","ds":"manejo-de-fluidos","i":"paquetes-de-bomba-triton.webp"},{"s":"balancin-neumatico-bw035080","n":"Balancin neumatico BW035080","b":"Ingersoll Rand","d":"Manejo de Material","ds":"manejo-de-material","i":"balancin-neumatico-bw035080.webp"}];
  var wrap = strip.closest('[data-featured]');
  var prev = wrap ? wrap.querySelector('[data-fprev]') : null;
  var next = wrap ? wrap.querySelector('[data-fnext]') : null;
  var timer = null, dir = 1, moved = false;

  function isoWeek(date) {
    var d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    var day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day);
    var yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
  }
  function normalized(p) {
    return {
      s: p.slug || p.s || '', n: p.name || p.n || 'Producto SEMSA',
      b: p.brand || p.b || 'SEMSA', d: p.division || p.d || '',
      i: p.img || p.i || '', hasStaticPage: p.hasStaticPage,
      label: p.featuredLabel || (p.r ? 'Más solicitado' : (p.featured ? 'Producto destacado' : '')),
      order: Number(p.featuredOrder || p.order || 0), featured: p.featured === true
    };
  }
    function hrefFor(p) { return 'producto/' + esc(p.s) + '.html'; }
  function render(rows) {
    var source = (rows || []).filter(function (p) { return p.featured === true; }).map(normalized);
    if (!source.length) source = FALLBACK.map(normalized);
    source.sort(function (a, b) { return (a.order || 9999) - (b.order || 9999); });
    var n = Math.min(10, source.length), start = source.length ? ((isoWeek(new Date()) * 3) % source.length) : 0;
    var picked = [], i;
    for (i = 0; i < n; i++) picked.push(source[(start + i) % source.length]);
    strip.innerHTML = picked.map(function (p) {
      var rib = p.label ? '<span class="fpanel__ribbon">' + esc(p.label) + '</span>' : '';
      var image = p.i
        ? '<img src="' + (p.i.charAt(0) === '/' ? esc(p.i) : 'assets/img/catalogo/' + esc(p.i)) + '" alt="' + esc(p.n) + '" loading="lazy" decoding="async">'
        : '<span class="fpanel__placeholder" aria-hidden="true"></span>';
      var href = hrefFor(p);
      return '<article class="fpanel" role="listitem">' +
        '<a class="fpanel__link" href="' + href + '" aria-label="Ver ' + esc(p.n) + '"></a>' +
        '<span class="fpanel__media">' + image + rib +
          (p.i ? '<small class="product-image-note product-image-note--overlay" data-product-image-note>Imagen de referencia.</small>' : '') + '</span>' +
        '<span class="fpanel__content">' +
          '<span class="fpanel__brand">' + esc(p.b) + '</span>' +
          '<span class="fpanel__name">' + esc(p.n) + '</span>' +
          '<span class="fpanel__tag">' + esc(p.d) + '</span>' +
          '<span class="fpanel__cta">' +
            '<button type="button" class="fpanel__add" data-add-quote data-product="' + esc(p.n) + '">Agregar a cotización</button>' +
            '<a class="fpanel__ficha" href="' + href + '">Ver ficha →</a>' +
          '</span>' +
        '</span>' +
      '</article>';
    }).join('');
    updateArrows();
  }
  function stepW() { var c = strip.querySelector('.fpanel'); return c ? c.offsetWidth + 16 : 280; }
  function go(direction) { strip.scrollBy({ left: direction * stepW(), behavior: 'smooth' }); }
  function updateArrows() {
    var max = strip.scrollWidth - strip.clientWidth - 4;
    if (prev) prev.disabled = strip.scrollLeft <= 4;
    if (next) next.disabled = strip.scrollLeft >= max;
  }
  function tick() {
    var max = strip.scrollWidth - strip.clientWidth - 4;
    if (max <= 0) return;
    if (strip.scrollLeft >= max) dir = -1; else if (strip.scrollLeft <= 4) dir = 1;
    go(dir);
  }
  function stopAuto() { if (timer) { clearInterval(timer); timer = null; } }
  function startAuto() { if (REDUCED.matches) return; stopAuto(); timer = setInterval(tick, 3600); }
  if (prev) prev.addEventListener('click', function () { go(-1); });
  if (next) next.addEventListener('click', function () { go(1); });
  strip.addEventListener('scroll', updateArrows, { passive: true });
  strip.addEventListener('mouseenter', stopAuto);
  strip.addEventListener('mouseleave', startAuto);
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { es.forEach(function (e) { e.isIntersecting ? startAuto() : stopAuto(); }); }, { threshold: 0.15 }).observe(strip);
  else startAuto();
  var down = false, sx = 0, sl = 0;
  strip.addEventListener('pointerdown', function (e) { if (e.button !== 0) return; down = true; moved = false; sx = e.clientX; sl = strip.scrollLeft; });
  strip.addEventListener('pointermove', function (e) { if (!down) return; var dx = e.clientX - sx; if (Math.abs(dx) > 6) { moved = true; stopAuto(); } strip.scrollLeft = sl - dx; });
  function endDrag() { down = false; setTimeout(function () { moved = false; }, 0); startAuto(); }
  strip.addEventListener('pointerup', endDrag);
  strip.addEventListener('pointercancel', endDrag);
  strip.addEventListener('click', function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);
  fetch('/api/public/catalogo', { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error('catalogo ' + r.status); return r.json(); })
    .catch(function () { return fetch('data/catalogo.json?v=20261022143000', { cache: 'no-store' }).then(function (r) { return r.json(); }); })
    .then(render)
    .catch(function () { render([]); });
})();
/* ─── Accesos rápidos: preseleccionan el "tipo de necesidad" en el formulario ─── */
(function initNeedChips() {
  const sel = document.getElementById('f-tipo');
  document.querySelectorAll('[data-tipo]').forEach(function (chip) {
    chip.addEventListener('click', function () {
      if (!sel) return;
      const v = chip.getAttribute('data-tipo');
      const ok = Array.prototype.some.call(sel.options, function (o) { return o.value === v; });
      if (ok) sel.value = v;
    });
  });
})();

/* ─── Modal: urgencia en planta (foco gestionado + Esc + bloqueo de scroll) ─── */
(function initUrgencyModal() {
  const modal = document.getElementById('urg-modal');
  if (!modal) return;
  let opener = null;
  function open(trigger) {
    opener = trigger || null;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    const closeBtn = modal.querySelector('.urg__close');
    if (closeBtn) closeBtn.focus();
  }
  function close() {
    modal.hidden = true;
    document.body.style.overflow = '';
    if (opener && typeof opener.focus === 'function') opener.focus();
    opener = null;
  }
  document.querySelectorAll('[data-urgencia]').forEach(function (btn) {
    btn.addEventListener('click', function (e) { e.preventDefault(); open(btn); });
  });
  modal.querySelectorAll('[data-urg-close]').forEach(function (el) {
    el.addEventListener('click', close);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !modal.hidden) close();
  });
})();


/* ─── Menú animado: expansión hover/focus, columna 01 activa por defecto ─── */
(function initHeroSol() {
  const group = document.querySelector('[data-hero-panels]');
  if (!group) return;
  const panels = Array.prototype.slice.call(group.querySelectorAll('.hp'));
  if (!panels.length) return;
  function clearOn() { panels.forEach(function (x) { x.classList.remove('on'); }); }
  panels.forEach(function (p) {
    p.addEventListener('mouseenter', clearOn);
    p.addEventListener('focus', function () { clearOn(); p.classList.add('on'); });
  });
  group.addEventListener('mouseleave', function () { clearOn(); panels[0].classList.add('on'); });
})();

/* ─── TRAYECTORIA INTERACTIVA ─────────────────────────────────
   Mejora progresiva sobre el <ol class="timeline"> de nosotros.html: ese
   listado es la fuente de datos y también el fallback. Si no hay JS, la
   trayectoria se sigue leyendo como lista vertical, igual que antes.       */
(function initTimelineExplorer() {
  const wrap = document.querySelector('.about__timeline-wrap');
  if (!wrap) return;
  const lista = wrap.querySelector('.timeline');
  if (!lista) return;

  // El riel muestra ERAS, no hitos sueltos: con 17 puntos la sección se veía
  // cargada. Cada era abre en el <li> que lleva data-era y se queda con los que
  // vengan detrás hasta el siguiente. Los datos siguen viviendo en el HTML —que
  // es el respaldo sin JS—, así que agrupar no los duplica en ningún lado.
  const items = Array.prototype.slice.call(lista.querySelectorAll('.timeline__item'));
  // Con marcadores `data-era`, el riel agrupa; sin ellos, cada hito es su propio
  // punto. El cliente prefirió lo segundo: quiere ver sus 10 hitos en el riel,
  // no 6 eras. La agrupación se queda cableada por si vuelve a hacer falta —
  // basta con volver a poner los atributos en el HTML.
  const agrupado = items.some(function (li) { return li.hasAttribute('data-era'); });
  const eras = [];
  items.forEach(function (li) {
    const hito = {
      anio: (li.querySelector('.timeline__year') || {}).textContent || '',
      titulo: (li.querySelector('.timeline__event') || {}).textContent || '',
      nota: (li.querySelector('.timeline__note') || {}).textContent || '',
      clave: li.classList.contains('timeline__item--key')
    };
    const nombre = li.getAttribute('data-era');
    if (!agrupado || nombre || !eras.length) {
      eras.push({
        titulo: nombre || hito.titulo,
        rango: li.getAttribute('data-era-rango') || hito.anio,
        resumen: li.getAttribute('data-era-resumen') || hito.nota,
        clave: hito.clave,
        hitos: []
      });
    }
    const era = eras[eras.length - 1];
    era.hitos.push(hito);
    if (hito.clave) era.clave = true;
  });
  if (eras.length < 2) return;

  const explorador = document.createElement('div');
  explorador.className = 'tl';
  explorador.innerHTML =
    '<div class="tl__rail" role="tablist" aria-label="Años de la trayectoria de SEMSA"></div>' +
    '<div class="tl__panel">' +
      '<div class="tl__panel-inner" role="tabpanel" aria-live="polite">' +
        '<span class="tl__anio"></span>' +
        '<h3 class="tl__titulo"></h3>' +
        '<p class="tl__nota"></p>' +
        '<ol class="tl__hitos"></ol>' +
      '</div>' +
      '<div class="tl__nav">' +
        '<button type="button" class="tl__flecha" data-paso="-1" aria-label="Hito anterior">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18" aria-hidden="true"><path d="M19 12H5M11 18l-6-6 6-6"/></svg>' +
        '</button>' +
        '<span class="tl__contador" aria-hidden="true"></span>' +
        '<button type="button" class="tl__flecha" data-paso="1" aria-label="Hito siguiente">' +
          '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="18" height="18" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>' +
        '</button>' +
      '</div>' +
    '</div>';

  const riel = explorador.querySelector('.tl__rail');
  const elAnio = explorador.querySelector('.tl__anio');
  const elTitulo = explorador.querySelector('.tl__titulo');
  const elNota = explorador.querySelector('.tl__nota');
  const elHitos = explorador.querySelector('.tl__hitos');
  const elCont = explorador.querySelector('.tl__contador');
  const panel = explorador.querySelector('.tl__panel-inner');

  const botones = eras.map(function (e, i) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tl__anio-btn' + (e.clave ? ' tl__anio-btn--clave' : '');
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', 'false');
    b.tabIndex = -1;
    b.setAttribute('aria-label', e.rango + ' — ' + e.titulo +
      (e.hitos.length > 1 ? ' (' + e.hitos.length + ' hitos)' : ''));
    b.innerHTML = '<span class="tl__anio-txt">' + e.rango + '</span><span class="tl__anio-punto" aria-hidden="true"></span>';
    b.addEventListener('click', function () { mostrar(i, true); });
    // Basta con pasar el ratón: el cliente pidió no tener que hacer clic año
    // por año. El clic se conserva —en táctil no hay hover— y el teclado
    // también. El `false` de mostrar() es deliberado: al recorrer el riel con
    // el cursor NO se autocentra, o la barra se movería debajo del puntero y
    // el año que ibas a señalar se escaparía.
    b.addEventListener('mouseenter', function () { previsualizar(i); });
    riel.appendChild(b);
    return b;
  });

  // Centra el año en el riel.
  //   · scrollIntoView, no: arrastra el scroll de la página, no el del riel.
  //   · offsetLeft, no: se mide desde el ancestro posicionado y el riel no lo es.
  //   · behavior:'smooth' ni animación por rAF, no: donde no corren los frames
  //     (pestaña en segundo plano, motion reducido) el scroll se queda sin mover.
  // Se asigna scrollLeft directo —siempre acierta— y el suavizado lo pone el CSS
  // con scroll-behavior, que degrada a salto instantáneo sin romper nada.
  function centrarEnRiel(i) {
    const tope = riel.scrollWidth - riel.clientWidth;
    if (tope <= 0) return;
    const rb = botones[i].getBoundingClientRect();
    const rr = riel.getBoundingClientRect();
    const destino = riel.scrollLeft + (rb.left - rr.left) - (rr.width - rb.width) / 2;
    riel.scrollLeft = Math.max(0, Math.min(tope, destino));
  }

  let actual = -1;

  // Al cruzar el riel de lado a lado el cursor pasa por los 16 años; sin este
  // respiro el panel parpadearía 16 veces. 70 ms se sienten inmediatos y
  // filtran el barrido de paso.
  let pendiente = 0;
  function previsualizar(i) {
    if (i === actual) return;
    clearTimeout(pendiente);
    pendiente = setTimeout(function () { mostrar(i, false); }, 70);
  }
  riel.addEventListener('mouseleave', function () { clearTimeout(pendiente); });

  function mostrar(i, mover) {
    clearTimeout(pendiente);
    if (i < 0 || i >= eras.length || i === actual) return;
    actual = i;
    const e = eras[i];
    elAnio.textContent = e.rango;
    elTitulo.textContent = e.titulo;
    elNota.textContent = e.resumen;
    elCont.textContent = (i + 1) + ' / ' + eras.length;

    // La lista solo aparece cuando la era agrupa varios hitos. En las de uno
    // solo el resumen YA es su nota, y repetirla debajo sobraría.
    elHitos.textContent = '';
    if (e.hitos.length > 1) {
      e.hitos.forEach(function (h) {
        const li = document.createElement('li');
        li.className = 'tl__hito';
        li.innerHTML =
          '<span class="tl__hito-anio"></span>' +
          '<span class="tl__hito-titulo"></span>' +
          '<span class="tl__hito-nota"></span>';
        li.querySelector('.tl__hito-anio').textContent = h.anio;
        li.querySelector('.tl__hito-titulo').textContent = h.titulo;
        li.querySelector('.tl__hito-nota').textContent = h.nota;
        elHitos.appendChild(li);
      });
    }
    elHitos.hidden = e.hitos.length < 2;
    botones.forEach(function (b, j) {
      const on = j === i;
      b.classList.toggle('is-activo', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    });
    if (!REDUCED.matches) {
      panel.classList.remove('tl__panel-inner--entra');
      void panel.offsetWidth;             // reinicia la animación
      panel.classList.add('tl__panel-inner--entra');
    }
    if (mover) centrarEnRiel(i);
  }

  explorador.querySelectorAll('.tl__flecha').forEach(function (b) {
    b.addEventListener('click', function () {
      const paso = parseInt(b.dataset.paso, 10);
      mostrar(Math.min(eras.length - 1, Math.max(0, actual + paso)), true);
    });
  });

  riel.addEventListener('keydown', function (ev) {
    const salto = { ArrowLeft: -1, ArrowRight: 1, Home: -eras.length, End: eras.length }[ev.key];
    if (!salto) return;
    ev.preventDefault();
    const destino = Math.min(eras.length - 1, Math.max(0, actual + salto));
    mostrar(destino, true);
    botones[destino].focus();
  });

  lista.hidden = true;                     // el fallback ya no hace falta
  wrap.appendChild(explorador);
  mostrar(0, false);
})();

/* ─────────────────────────────────────────────────────────────
   VISOR DE IMAGEN de los casos de éxito.

   Las miniaturas recortan a 4:3 y las fotos del cliente son
   verticales (677×900, 723×900…): en la rejilla se pierde media
   foto. Al abrirlas se ven completas.

   Mejora progresiva: sin JS —o sin <dialog>— la galería se queda
   como está y no aparece ningún control que no funcione.
───────────────────────────────────────────────────────────── */
(function initCasoLightbox() {
  const figuras = Array.prototype.slice.call(document.querySelectorAll('.caso-gal__item'));
  if (!figuras.length) return;

  const dlg = document.createElement('dialog');
  if (typeof dlg.showModal !== 'function') return;   // navegador viejo: sin cambios

  const SVG_NS = 'http://www.w3.org/2000/svg';
  function icono(d, tam) {
    const s = document.createElementNS(SVG_NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('width', tam); s.setAttribute('height', tam);
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '2'); s.setAttribute('stroke-linecap', 'round');
    s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', d);
    s.appendChild(p);
    return s;
  }
  const D_LUPA   = 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7';
  const D_CERRAR = 'M18 6 6 18M6 6l12 12';
  const D_PREV   = 'm15 18-6-6 6-6';
  const D_NEXT   = 'm9 18 6-6-6-6';

  // ── Inventario: cada figura aporta imagen + pie ──────────────
  const items = [];
  figuras.forEach(function (fig) {
    const img = fig.querySelector('img');
    if (!img) return;
    const pie = fig.querySelector('.caso-gal__pie');
    const alt = img.getAttribute('alt') || '';
    items.push({
      src: img.getAttribute('src'),
      alt: alt,
      pie: pie ? pie.textContent.trim() : alt,
      fig: fig
    });
  });
  if (!items.length) return;

  // ── La miniatura se vuelve botón (el <img> se mueve dentro) ──
  items.forEach(function (it, i) {
    const img = it.fig.querySelector('img');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'caso-gal__abrir';
    btn.setAttribute('aria-label', 'Ampliar imagen' + (it.alt ? ': ' + it.alt : ''));
    it.fig.insertBefore(btn, img);
    btn.appendChild(img);

    const lupa = document.createElement('span');
    lupa.className = 'caso-gal__lupa';
    lupa.appendChild(icono(D_LUPA, 15));
    btn.appendChild(lupa);

    btn.addEventListener('click', function () { abrir(i, btn); });
    it.btn = btn;
  });

  // ── El visor ────────────────────────────────────────────────
  dlg.className = 'lbox';
  dlg.setAttribute('aria-label', 'Imagen del caso, ampliada');

  const fig = document.createElement('figure');
  fig.className = 'lbox__fig';

  const grande = document.createElement('img');
  grande.className = 'lbox__img';
  grande.setAttribute('decoding', 'async');

  const pieEl = document.createElement('figcaption');
  pieEl.className = 'lbox__pie';
  const pieTexto = document.createElement('span');
  const pieCuenta = document.createElement('span');
  pieCuenta.className = 'lbox__cuenta';
  pieEl.appendChild(pieTexto);
  pieEl.appendChild(pieCuenta);

  fig.appendChild(grande);
  fig.appendChild(pieEl);
  dlg.appendChild(fig);

  function boton(clase, etiqueta, d) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'lbox__btn ' + clase;
    b.setAttribute('aria-label', etiqueta);
    b.appendChild(icono(d, 20));
    return b;
  }
  const bCerrar = boton('lbox__cerrar', 'Cerrar', D_CERRAR);
  const bPrev   = boton('lbox__prev', 'Imagen anterior', D_PREV);
  const bNext   = boton('lbox__next', 'Imagen siguiente', D_NEXT);

  const navMovil = document.createElement('div');
  navMovil.className = 'lbox__nav-movil';
  navMovil.appendChild(bPrev);
  navMovil.appendChild(bNext);

  dlg.appendChild(bCerrar);
  dlg.appendChild(navMovil);
  document.body.appendChild(dlg);

  // Con una sola imagen las flechas sobran.
  const varias = items.length > 1;
  bPrev.hidden = !varias;
  bNext.hidden = !varias;

  let actual = 0;
  let quienAbrio = null;

  function pintar(i) {
    actual = (i + items.length) % items.length;
    const it = items[actual];
    grande.setAttribute('src', it.src);
    grande.setAttribute('alt', it.alt);
    pieTexto.textContent = it.pie;
    pieCuenta.textContent = varias ? (actual + 1) + ' / ' + items.length : '';
  }

  function abrir(i, disparador) {
    quienAbrio = disparador || null;
    pintar(i);
    dlg.showModal();
    document.body.style.overflow = 'hidden';
    bCerrar.focus();
  }

  bCerrar.addEventListener('click', function () { dlg.close(); });
  bPrev.addEventListener('click', function () { pintar(actual - 1); });
  bNext.addEventListener('click', function () { pintar(actual + 1); });

  // Clic en el fondo (fuera de la figura) cierra.
  dlg.addEventListener('click', function (e) {
    if (e.target === dlg) dlg.close();
  });

  dlg.addEventListener('keydown', function (e) {
    if (!varias) return;
    if (e.key === 'ArrowLeft')  { e.preventDefault(); pintar(actual - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); pintar(actual + 1); }
  });

  // <dialog> ya cierra con Esc por su cuenta: aquí solo se limpia.
  dlg.addEventListener('close', function () {
    document.body.style.overflow = '';
    if (quienAbrio && typeof quienAbrio.focus === 'function') quienAbrio.focus();
    quienAbrio = null;
  });
})();

(function initBrandCarousel() {
  document.querySelectorAll('[data-brand-carousel]').forEach(function (root) {
    const list = root.querySelector('[data-brand-list]');
    const pauseButton = root.querySelector('[data-brand-pause]');
    if (!list || !pauseButton) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduced = motion.matches, paused = false, hovered = false, focused = false;
    function updatePause() {
      pauseButton.disabled = reduced;
      pauseButton.setAttribute('aria-pressed', String(paused || reduced));
      pauseButton.textContent = reduced ? 'Movimiento reducido' : paused ? 'Reanudar carrusel' : 'Pausar carrusel';
      pauseButton.setAttribute('aria-label', reduced ? 'Movimiento automático desactivado por preferencia de movimiento reducido' : paused ? 'Reanudar desplazamiento automático de marcas' : 'Pausar desplazamiento automático de marcas');
    }
    function move(direction) {
      const behavior = reduced ? 'instant' : 'smooth';
      if (direction > 0 && list.scrollLeft + list.clientWidth >= list.scrollWidth - 2) list.scrollTo({ left: 0, behavior: behavior });
      else list.scrollBy({ left: direction * list.clientWidth * .8, behavior: behavior });
    }
    root.querySelectorAll('[data-brand-prev], [data-brand-next]').forEach(function (button) {
      button.addEventListener('click', function () { move(button.hasAttribute('data-brand-prev') ? -1 : 1); });
    });
    pauseButton.addEventListener('click', function () { paused = !paused; updatePause(); });
    root.addEventListener('mouseenter', function () { hovered = true; });
    root.addEventListener('mouseleave', function () { hovered = false; });
    root.addEventListener('focusin', function () { focused = true; });
    root.addEventListener('focusout', function (event) { focused = root.contains(event.relatedTarget); });
    motion.addEventListener('change', function () { reduced = motion.matches; updatePause(); });
    updatePause();
    window.setInterval(function () {
      if (paused || reduced || hovered || focused || document.hidden || list.scrollWidth <= list.clientWidth) return;
      const bounds = root.getBoundingClientRect();
      if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) return;
      move(1);
    }, 6000);
  });
})();
