// PEEPALGAON 1994 — showcase landing logic (classic script, no game dependency).
(function () {
  var SHOW_HASH = '#showcase';

  function isShowcase() {
    return window.location.hash === SHOW_HASH;
  }

  function syncShowcase() {
    document.documentElement.classList.toggle('showcase-mode', isShowcase());
    document.body.classList.toggle('showcase-mode', isShowcase());
    if (isShowcase()) {
      // Pause a running night behind the landing so nothing hunts while you read.
      try {
        var g = window.__game;
        if (g && g.S.started && !g.S.paused && !g.S.ended && !g.S.noteOpen && !g.S.mapOpen) {
          g.togglePause();
        }
      } catch (ignored) {}
    }
  }

  function enterGame() {
    window.location.hash = '';
    try {
      var g = window.__game;
      if (!g) return;
      if (!g.S.started) {
        var b = document.getElementById('startBtn');
        if (b) b.click();
      } else if (g.S.paused) {
        g.togglePause();
      }
    } catch (ignored) {}
  }

  var CHARS = [
    { name: 'THE HEIR', img: 'src/images/shot-title.jpg', alt: 'The heir before the mansion',
      desc: 'You are the grandson who came back to sign the deed and leave before dark. The washed-out bridge cut off the road out. Survive until 6 AM and the papers will not matter.' },
    { name: 'THE BRAHMARAKSHAS', img: 'src/images/demon-char-cutout.webp', alt: 'The Brahmarakshas in full — horns, trishul and burning janeu',
      desc: 'Your ancestor priest from the unfinished 1960 rite. It stalks the corridors, stares from doorways, and calls your name in familiar voices. After 4 AM, the Peepal door opens and it stops holding back.' },
    { name: 'THE VOICES', img: 'src/images/shot-note.jpg', alt: 'Grandfather diary page',
      desc: 'Mother. Grandfather. Your own voice. When someone calls your name from behind inside this house, Rule 1 on the wall is all that stands between you and the dark.' }
  ];

  function showChar(i) {
    var c = CHARS[((i % CHARS.length) + CHARS.length) % CHARS.length];
    var nm = document.getElementById('scCharName');
    var ds = document.getElementById('scCharDesc');
    var im = document.getElementById('scCharImg');
    var ct = document.getElementById('scCharCount');
    if (nm) nm.textContent = c.name;
    if (ds) ds.textContent = c.desc;
    if (im) { im.src = c.img; im.alt = c.alt; var isDemon = c.img.indexOf('demon-char-cutout') >= 0; im.classList.toggle('sc-fullBody', isDemon); var fig = im.closest ? im.closest('.sc-charFig') : null; if (fig) fig.classList.toggle('sc-paperFig', isDemon); }
    if (ct) ct.textContent = (CHARS.indexOf(c) + 1) + ' / ' + CHARS.length;
    var tabs = document.querySelectorAll('.sc-tab[data-char]');
    for (var t = 0; t < tabs.length; t++) {
      tabs[t].classList.toggle('on', tabs[t].getAttribute('data-char') === String(CHARS.indexOf(c)));
    }
    return CHARS.indexOf(c);
  }

  function wire() {
    // Initial load always lands on the showcase (deploy entry point).
    if (!window.location.hash) {
      try { history.replaceState(null, '', SHOW_HASH); } catch (ignored) {}
    }
    // Title-screen entry point.
    var sb = document.getElementById('showcaseBtn');
    if (sb) sb.addEventListener('click', function () { window.location.hash = SHOW_HASH; });

    // Play CTAs + back link.
    var ids = ['scPlayBtn0', 'scPlayBtn', 'scPlayBtn2', 'scPlayBtn3'];
    for (var i = 0; i < ids.length; i++) {
      var el = document.getElementById(ids[i]);
      if (el) el.addEventListener('click', enterGame);
    }
    var back = document.getElementById('scBackBtn');
    if (back) back.addEventListener('click', function () { window.location.hash = ''; });
    var gal = document.getElementById('scGalBtn');
    if (gal) gal.addEventListener('click', function () {
      var t = document.getElementById('scGallery');
      if (t) t.scrollIntoView({ behavior: 'smooth' });
    });

    // Section jumps (buttons, not hash links, so routing stays intact).
    var navBtns = document.querySelectorAll('#showcase [data-scroll]');
    for (var n = 0; n < navBtns.length; n++) {
      navBtns[n].addEventListener('click', function () {
        var t = document.getElementById(this.getAttribute('data-scroll'));
        if (t) t.scrollIntoView({ behavior: 'smooth' });
        var all = document.querySelectorAll('.sc-link');
        for (var a = 0; a < all.length; a++) all[a].classList.remove('on');
        if (this.classList.contains('sc-link')) this.classList.add('on');
      });
    }

    // Characters tabs + arrows.
    var cur = 0;
    var ctabs = document.querySelectorAll('.sc-tab[data-char]');
    for (var c = 0; c < ctabs.length; c++) {
      ctabs[c].addEventListener('click', function () {
        cur = showChar(parseInt(this.getAttribute('data-char'), 10) || 0);
      });
    }
    var prev = document.getElementById('scCharPrev');
    var next = document.getElementById('scCharNext');
    if (prev) prev.addEventListener('click', function () { cur = showChar(cur - 1); });
    if (next) next.addEventListener('click', function () { cur = showChar(cur + 1); });

    // Medias filter.
    var ftabs = document.querySelectorAll('.sc-tab[data-filter]');
    for (var f = 0; f < ftabs.length; f++) {
      ftabs[f].addEventListener('click', function () {
        var want = this.getAttribute('data-filter');
        for (var k = 0; k < ftabs.length; k++) ftabs[k].classList.toggle('on', ftabs[k] === this);
        var shots = document.querySelectorAll('#scGallery .sc-shot');
        for (var s = 0; s < shots.length; s++) {
          shots[s].classList.toggle('hide', want !== 'all' && shots[s].getAttribute('data-cat') !== want);
        }
      });
    }

    // Gallery lightbox.
    var light = document.getElementById('scLight');
    var lightImg = document.getElementById('scLightImg');
    var lightCap = document.getElementById('scLightCap');
    function closeLight() { if (light) light.classList.remove('open'); }
    var shots = document.querySelectorAll('.sc-shot');
    for (var s2 = 0; s2 < shots.length; s2++) {
      shots[s2].addEventListener('click', function () {
        var img = this.querySelector('img');
        var cap = this.querySelector('figcaption');
        if (!img || !light || !lightImg) return;
        lightImg.src = img.src;
        if (lightCap) lightCap.textContent = cap ? cap.textContent : '';
        light.classList.add('open');
      });
    }
    if (light) light.addEventListener('click', closeLight);

    // Keep game hotkeys quiet while the landing is up (capture phase runs first).
    window.addEventListener('keydown', function (e) {
      if (!isShowcase()) return;
      if (e.key === 'Escape') closeLight();
      e.stopPropagation();
    }, true);

    window.addEventListener('hashchange', syncShowcase);
    syncShowcase();

    // Scroll-reveal (content stays visible if observer is unavailable).
    var items = document.querySelectorAll('#showcase .rv');
    if (!('IntersectionObserver' in window)) {
      document.body.classList.add('no-io');
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      for (var k = 0; k < entries.length; k++) {
        if (entries[k].isIntersecting) {
          entries[k].target.classList.add('vis');
          io.unobserve(entries[k].target);
        }
      }
    }, { threshold: 0.12 });
    for (var j = 0; j < items.length; j++) io.observe(items[j]);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', wire);
  } else {
    wire();
  }
})();
