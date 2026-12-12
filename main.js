(function () {
  'use strict';

  var doc = document.documentElement;
  doc.classList.add('js');

  var reduceMq = window.matchMedia('(prefers-reduced-motion: reduce)');
  var fineMq = window.matchMedia('(pointer: fine)');
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };

  var formatter = new Intl.NumberFormat('ru-RU');
  function fmtNum(v, decimals) {
    if (decimals) return v.toFixed(decimals).replace('.', ',');
    return formatter.format(Math.round(v));
  }

  var canvas = $('#scene');
  var world = window.AbyssalWorld ? window.AbyssalWorld(canvas) : null;
  if (!world) doc.classList.add('no-scene');

  /* ---------- depth model ---------- */
  var MAX_DEPTH = 10935;
  var anchors = [{ y: 0, d: 0 }];
  var maxScroll = 1;
  var targetDepth = 0;
  var currentDepth = 0;
  var lastScrollY = 0;
  var scrollVelocity = 0;

  var zoneSections = $$('.zone[data-depth-anchor]');

  function measure() {
    maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
    anchors = [{ y: 0, d: 0 }];
    for (var i = 0; i < zoneSections.length; i++) {
      var el = zoneSections[i];
      var d = parseFloat(el.getAttribute('data-depth-anchor'));
      if (!d) continue;
      var y = clamp(el.offsetTop, 0, maxScroll);
      if (y > anchors[anchors.length - 1].y) anchors.push({ y: y, d: d });
    }
    if (anchors[anchors.length - 1].d < MAX_DEPTH) anchors.push({ y: maxScroll, d: MAX_DEPTH });
  }

  function depthAt(y) {
    if (y <= 0) return 0;
    for (var i = 1; i < anchors.length; i++) {
      if (y <= anchors[i].y) {
        var a = anchors[i - 1], b = anchors[i];
        var t = (y - a.y) / Math.max(1, b.y - a.y);
        return a.d + (b.d - a.d) * t;
      }
    }
    return MAX_DEPTH;
  }

  function zoneForDepth(d) {
    if (d < 200) return 0;
    if (d < 1000) return 1;
    if (d < 4000) return 2;
    if (d < 6000) return 3;
    return 4;
  }

  var tempPoints = [[0, 18], [200, 12], [1000, 4], [4000, 2], [6000, 1.5], [10935, 1.2]];
  function tempAt(d) {
    for (var i = 1; i < tempPoints.length; i++) {
      if (d <= tempPoints[i][0]) {
        var a = tempPoints[i - 1], b = tempPoints[i];
        var t = (d - a[0]) / (b[0] - a[0]);
        return a[1] + (b[1] - a[1]) * t;
      }
    }
    return 1.2;
  }

  var ZONES = [
    { name: 'ПОВЕРХНОСТЬ', risk: 'риск 1 / 5 · низкий' },
    { name: 'СУМЕРЕЧНАЯ', risk: 'риск 2 / 5 · умеренный' },
    { name: 'ПОЛНОЧЬ', risk: 'риск 3 / 5 · повышенный' },
    { name: 'БЕЗДНА', risk: 'риск 4 / 5 · высокий' },
    { name: 'ХАДАЛЬ', risk: 'риск 5 / 5 · предельный' }
  ];

  var railDepth = $('#rail-depth');
  var railPressure = $('#rail-pressure');
  var railTemp = $('#rail-temp');
  var railZone = $('#rail-zone');
  var railRisk = $('#rail-risk');
  var railRows = $$('[data-rail-zone]');
  var barDepth = $('#bar-depth');
  var barPressure = $('#bar-pressure');
  var barTemp = $('#bar-temp');
  var barZone = $('#bar-zone');

  var shownDepth = -1;
  var shownZone = -1;

  function updateDepthUI(d) {
    var depth = Math.round(d);
    var pressure = 1 + d / 10;
    var temp = tempAt(d);
    var z = zoneForDepth(d);

    if (depth !== shownDepth) {
      shownDepth = depth;
      if (railDepth) railDepth.textContent = fmtNum(depth);
      if (railPressure) railPressure.textContent = fmtNum(pressure);
      if (railTemp) railTemp.textContent = fmtNum(temp, 1);
      if (barDepth) barDepth.textContent = fmtNum(depth);
      if (barPressure) barPressure.textContent = fmtNum(pressure) + ' атм';
      if (barTemp) barTemp.textContent = fmtNum(temp, 1) + ' °C';
    }
    if (z !== shownZone) {
      shownZone = z;
      if (railZone) railZone.textContent = ZONES[z].name;
      if (railRisk) railRisk.textContent = ZONES[z].risk;
      if (barZone) barZone.textContent = ZONES[z].name;
      for (var i = 0; i < railRows.length; i++) {
        railRows[i].classList.toggle('is-active', Number(railRows[i].getAttribute('data-rail-zone')) === z);
      }
    }
  }

  /* ---------- scroll + header ---------- */
  var header = $('#site-header');

  function readScroll() {
    var y = window.scrollY || window.pageYOffset || 0;
    var delta = y - lastScrollY;
    if (y > 120 && delta > 3) header.classList.add('is-hidden');
    else if (y < 80 || delta < -3) header.classList.remove('is-hidden');
    header.classList.toggle('is-scrolled', y > 30);

    targetDepth = depthAt(y);
    scrollVelocity = clamp(delta / 42, -1, 1);
    if (world) world.setScrollVelocity(scrollVelocity);
    lastScrollY = y;
  }

  window.addEventListener('scroll', readScroll, { passive: true });
  header.addEventListener('focusin', function () {
    header.classList.remove('is-hidden');
  });

  var resizePending = false;
  window.addEventListener('resize', function () {
    if (resizePending) return;
    resizePending = true;
    requestAnimationFrame(function () {
      resizePending = false;
      measure();
      var y = window.scrollY || 0;
      lastScrollY = y;
      targetDepth = depthAt(y);
      readScroll();
    });
  }, { passive: true });

  /* ---------- reveal + counters ---------- */
  var revealEls = $$('.reveal');
  var counters = [];

  revealEls.forEach(function (el) {
    var parent = el.parentElement;
    if (!parent) return;
    var group = Array.prototype.filter.call(parent.children, function (c) {
      return c.classList && c.classList.contains('reveal');
    });
    var idx = group.indexOf(el);
    if (group.length > 1 && idx > 0) el.style.transitionDelay = Math.min(idx * 60, 240) + 'ms';
  });

  function startCounter(el) {
    if (el.getAttribute('data-counted')) return;
    el.setAttribute('data-counted', '1');
    var to = parseFloat(el.getAttribute('data-count'));
    var decimals = parseInt(el.getAttribute('data-decimals') || '0', 10);
    if (isNaN(to)) return;
    if (reduceMq.matches) {
      el.textContent = fmtNum(to, decimals);
      return;
    }
    counters.push({ el: el, to: to, decimals: decimals, from: 0, start: performance.now(), dur: 1200 });
  }

  function startCountersIn(root) {
    var list = root.matches && root.matches('[data-count]') ? [root] : $$('[data-count]', root);
    list.forEach(startCounter);
  }

  function updateCounters(now) {
    for (var i = counters.length - 1; i >= 0; i--) {
      var c = counters[i];
      var p = clamp((now - c.start) / c.dur, 0, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      c.el.textContent = fmtNum(c.from + (c.to - c.from) * eased, c.decimals);
      if (p >= 1) counters.splice(i, 1);
    }
  }

  function showAll() {
    revealEls.forEach(function (el) {
      el.classList.add('is-in');
      startCountersIn(el);
    });
  }

  if (reduceMq.matches || !('IntersectionObserver' in window)) {
    showAll();
  } else {
    var io = new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        var en = entries[i];
        if (!en.isIntersecting) continue;
        en.target.classList.add('is-in');
        startCountersIn(en.target);
        io.unobserve(en.target);
      }
    }, { threshold: 0.12, rootMargin: '0px 0px -5% 0px' });
    revealEls.forEach(function (el) { io.observe(el); });
  }

  /* ---------- sound ---------- */
  var audio = window.AbyssalAudio;
  var soundBtn = $('#sound-toggle');
  var soundLabel = soundBtn ? $('.sound-label', soundBtn) : null;
  var soundOn = false;

  function renderSound() {
    if (!soundBtn) return;
    soundBtn.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
    soundBtn.setAttribute('aria-label', soundOn ? 'Звук вкл. Выключить звук' : 'Звук выкл. Включить звук');
    if (soundLabel) soundLabel.textContent = soundOn ? 'Звук вкл' : 'Звук выкл';
  }

  if (audio && audio.supported) {
    soundOn = audio.readPreference();
    renderSound();
    if (soundOn) {
      var unlock = function () {
        audio.unlock();
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('keydown', unlock);
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock);
    }
    soundBtn.addEventListener('click', function () {
      soundOn = !soundOn;
      audio.setEnabled(soundOn);
      renderSound();
    });
  } else if (soundBtn) {
    soundBtn.disabled = true;
    soundBtn.setAttribute('aria-label', 'Звук недоступен в этом браузере');
    if (soundLabel) soundLabel.textContent = 'Звук н/д';
  }

  /* ---------- FAQ ---------- */
  var faqItems = $$('.faq-item');
  faqItems.forEach(function (item) {
    var btn = $('button', item);
    var panel = $('.faq-a', item);
    btn.addEventListener('click', function () {
      var willOpen = !item.classList.contains('is-open');
      faqItems.forEach(function (other) {
        if (other === item) return;
        other.classList.remove('is-open');
        $('button', other).setAttribute('aria-expanded', 'false');
        $('.faq-a', other).inert = true;
      });
      item.classList.toggle('is-open', willOpen);
      btn.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
      panel.inert = !willOpen;
    });
  });

  /* ---------- form ---------- */
  var applyForm = $('#apply-form');
  var formSuccess = $('#form-success');
  var programSelect = $('#f-program');

  function fieldWrap(input) { return input.closest('.field'); }
  function setError(input, message) {
    var wrap = fieldWrap(input);
    var err = $('.field-error', wrap);
    if (message) {
      wrap.classList.add('has-error');
      input.setAttribute('aria-invalid', 'true');
      err.textContent = message;
    } else {
      wrap.classList.remove('has-error');
      input.removeAttribute('aria-invalid');
      err.textContent = '';
    }
  }

  function validateName() {
    var input = $('#f-name');
    var v = input.value.trim();
    if (v.length < 2) {
      setError(input, 'Укажите имя — минимум две буквы.');
      return false;
    }
    setError(input, '');
    return true;
  }

  function validateEmail() {
    var input = $('#f-email');
    var v = input.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) {
      setError(input, 'Нужен корректный email, например name@example.com.');
      return false;
    }
    setError(input, '');
    return true;
  }

  function validateProgram() {
    if (!programSelect.value) {
      setError(programSelect, 'Выберите одну из трёх программ.');
      return false;
    }
    setError(programSelect, '');
    return true;
  }

  ['#f-name', '#f-email', '#f-program'].forEach(function (sel) {
    var el = $(sel);
    el.addEventListener('blur', function () {
      if (sel === '#f-name') validateName();
      else if (sel === '#f-email') validateEmail();
      else validateProgram();
    });
    el.addEventListener('input', function () { setError(el, ''); });
    el.addEventListener('change', function () { setError(el, ''); });
  });

  applyForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var ok = validateName();
    ok = validateEmail() && ok;
    ok = validateProgram() && ok;
    if (!ok) {
      var firstBad = $('.has-error input, .has-error select', applyForm);
      if (firstBad) firstBad.focus();
      return;
    }
    applyForm.hidden = true;
    formSuccess.hidden = false;
    formSuccess.focus({ preventScroll: true });
  });

  $('#form-again').addEventListener('click', function () {
    applyForm.reset();
    formSuccess.hidden = true;
    applyForm.hidden = false;
    $$('.field', applyForm).forEach(function (w) {
      w.classList.remove('has-error');
      $('.field-error', w).textContent = '';
      var input = w.querySelector('input, select');
      if (input) input.removeAttribute('aria-invalid');
    });
    $('#f-name').focus({ preventScroll: true });
  });

  $$('[data-program]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      programSelect.value = btn.getAttribute('data-program');
      setError(programSelect, '');
      var apply = $('#apply');
      apply.scrollIntoView({ behavior: reduceMq.matches ? 'auto' : 'smooth', block: 'start' });
    });
  });

  /* ---------- sonar ---------- */
  var field = $('#sonar-field');
  var blipBox = $('#sonar-blips');
  var logBox = $('#sonar-log');
  var countEl = $('#sonar-count');
  var statusEl = $('#sonar-status-text');
  var resetBtn = $('#sonar-reset');
  var SONAR_KEY = 'abyssal.sonar.found.v1';
  var found = {};
  var revealTimers = {};
  var pulseTimers = [];
  var holdTimer = 0;
  var holdX = 0, holdY = 0;

  var CREATURES = [
    { id: 'veles', name: 'Велес плавучий', depth: '90 м', x: 22, y: 31 },
    { id: 'hecate', name: 'Геката пепельная', depth: '640 м', x: 63, y: 19 },
    { id: 'orion', name: 'Орион стеклянный', depth: '880 м', x: 79, y: 47 },
    { id: 'calder', name: 'Кальдер фонарный', depth: '2 300 м', x: 38, y: 62 },
    { id: 'atlas', name: 'Атлас трубчатый', depth: '4 350 м', x: 56, y: 80 },
    { id: 'helgi', name: 'Странник Хельги', depth: '8 700 м', x: 86, y: 83 }
  ];

  try {
    var saved = JSON.parse(localStorage.getItem(SONAR_KEY) || '[]');
    if (Array.isArray(saved)) saved.forEach(function (id) { found[id] = true; });
  } catch (e) { found = {}; }

  function saveFound() {
    try {
      localStorage.setItem(SONAR_KEY, JSON.stringify(Object.keys(found)));
    } catch (e) { /* ignore */ }
  }

  function countFound() {
    var n = 0;
    for (var i = 0; i < CREATURES.length; i++) {
      if (found[CREATURES[i].id]) n++;
    }
    return n;
  }

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  CREATURES.forEach(function (c, i) {
    var b = document.createElement('div');
    b.className = 'sonar-blip' + (c.x > 62 ? ' blip--left' : '');
    b.style.left = c.x + '%';
    b.style.top = c.y + '%';
    var label = document.createElement('span');
    label.className = 'blip-label';
    label.textContent = c.name;
    var sub = document.createElement('small');
    sub.textContent = c.depth;
    label.appendChild(sub);
    b.appendChild(label);
    blipBox.appendChild(b);
    c.el = b;

    var li = document.createElement('li');
    li.innerHTML = '<span>Сигнатура ' + pad2(i + 1) + '</span><b>не опознана</b>';
    logBox.appendChild(li);
    c.log = li;
  });

  function paintFound() {
    var n = 0;
    CREATURES.forEach(function (c) {
      if (found[c.id]) {
        n++;
        c.el.classList.add('is-found');
        c.log.classList.add('is-found');
        c.log.innerHTML = '<span>' + c.name + '</span><b>' + c.depth + '</b>';
      }
    });
    countEl.textContent = n;
  }

  paintFound();
  if (countFound() === 0) statusEl.textContent = 'Журнал пуст';
  else statusEl.textContent = 'Восстановлено: ' + countFound() + ' из 6';

  function revealCreature(c) {
    c.el.classList.add('is-found', 'is-named');
    c.log.classList.add('is-found');
    c.log.innerHTML = '<span>' + c.name + '</span><b>' + c.depth + '</b>';
    var isNew = !found[c.id];
    if (isNew) {
      found[c.id] = true;
      saveFound();
      countEl.textContent = countFound();
    }
    statusEl.textContent = c.name + ' · ' + c.depth + ' · ' + countFound() + '/6';
    clearTimeout(revealTimers[c.id]);
    revealTimers[c.id] = setTimeout(function () {
      c.el.classList.remove('is-named');
    }, 3000);
  }

  function pulse(cx, cy, viaKeyboard) {
    if (!field) return;
    var rect = field.getBoundingClientRect();
    var x = viaKeyboard ? rect.width / 2 : cx;
    var y = viaKeyboard ? rect.height / 2 : cy;
    x = clamp(x, 0, rect.width);
    y = clamp(y, 0, rect.height);
    var maxR = Math.min(rect.width, rect.height) * 0.62;

    var ring = document.createElement('span');
    ring.className = 'sonar-pulse';
    ring.style.width = ring.style.height = (maxR * 2) + 'px';
    ring.style.left = (x - maxR) + 'px';
    ring.style.top = (y - maxR) + 'px';
    field.appendChild(ring);
    var removeRing = function () {
      if (ring.parentNode) ring.parentNode.removeChild(ring);
    };
    ring.addEventListener('animationend', removeRing, { once: true });
    setTimeout(removeRing, 1700);

    if (audio && audio.ping) audio.ping();

    CREATURES.forEach(function (c) {
      var px = c.x / 100 * rect.width;
      var py = c.y / 100 * rect.height;
      var dx = px - x, dy = py - y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      if (dist <= maxR) {
        var delay = 100 + (dist / maxR) * 900;
        pulseTimers.push(setTimeout(function () { revealCreature(c); }, delay));
        if (pulseTimers.length > 40) pulseTimers.shift();
      }
    });
  }

  if (field) {
    field.addEventListener('pointerdown', function (e) {
      if (e.button !== undefined && e.button !== 0) return;
      var rect = field.getBoundingClientRect();
      holdX = e.clientX - rect.left;
      holdY = e.clientY - rect.top;
      pulse(holdX, holdY, false);
      clearInterval(holdTimer);
      holdTimer = setInterval(function () {
        if (field.matches(':hover') || e.pointerType !== 'mouse') pulse(holdX, holdY, false);
      }, 900);
    });

    field.addEventListener('pointermove', function (e) {
      if (!holdTimer) return;
      var rect = field.getBoundingClientRect();
      holdX = e.clientX - rect.left;
      holdY = e.clientY - rect.top;
    });

    var endHold = function () {
      clearInterval(holdTimer);
      holdTimer = 0;
    };
    window.addEventListener('pointerup', endHold, { passive: true });
    window.addEventListener('pointercancel', endHold, { passive: true });

    field.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        pulse(0, 0, true);
      }
    });

    field.addEventListener('pointerenter', function (e) {
      if (e.pointerType === 'touch') return;
      htmlCursorSonar(true);
    });
    field.addEventListener('pointerleave', function () {
      htmlCursorSonar(false);
    });
  }

  if (resetBtn) {
    resetBtn.addEventListener('click', function () {
      found = {};
      try { localStorage.removeItem(SONAR_KEY); } catch (e) { /* ignore */ }
      pulseTimers.forEach(clearTimeout);
      pulseTimers = [];
      for (var id in revealTimers) clearTimeout(revealTimers[id]);
      revealTimers = {};
      CREATURES.forEach(function (c, i) {
        c.el.classList.remove('is-found', 'is-named');
        c.log.classList.remove('is-found');
        c.log.innerHTML = '<span>Сигнатура ' + pad2(i + 1) + '</span><b>не опознана</b>';
      });
      countEl.textContent = '0';
      statusEl.textContent = 'Журнал сброшен';
    });
  }

  /* ---------- cursor ---------- */
  var dot = $('.cursor-dot');
  var ring = $('.cursor-ring');
  var cursorReady = false;
  var mx = window.innerWidth / 2, my = window.innerHeight / 2;
  var rx = mx, ry = my;

  function htmlCursorSonar(on) {
    if (!cursorReady) return;
    ring.classList.toggle('is-sonar', on);
    doc.classList.toggle('sonar-hover', on);
  }

  if (fineMq.matches && !reduceMq.matches) {
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      mx = e.clientX;
      my = e.clientY;
      if (!cursorReady) {
        cursorReady = true;
        dot.style.opacity = '1';
        ring.style.opacity = '1';
        doc.classList.add('has-cursor');
      }
    }, { passive: true });
    document.addEventListener('mouseleave', function () {
      if (!cursorReady) return;
      dot.style.opacity = '0';
      ring.style.opacity = '0';
    });
    document.addEventListener('mouseenter', function () {
      if (!cursorReady) return;
      dot.style.opacity = '1';
      ring.style.opacity = '1';
    });
  }

  function updateCursor() {
    if (!cursorReady) return;
    dot.style.transform = 'translate3d(' + mx + 'px,' + my + 'px,0)';
    rx += (mx - rx) * 0.16;
    ry += (my - ry) * 0.16;
    ring.style.transform = 'translate3d(' + rx.toFixed(2) + 'px,' + ry.toFixed(2) + 'px,0)';
  }

  /* ---------- magnetic buttons ---------- */
  if (fineMq.matches && !reduceMq.matches) {
    $$('.magnetic').forEach(function (btn) {
      btn.addEventListener('pointermove', function (e) {
        var r = btn.getBoundingClientRect();
        var dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2) * 6;
        var dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2) * 6;
        btn.style.setProperty('--mx', clamp(dx, -6, 6).toFixed(1) + 'px');
        btn.style.setProperty('--my', clamp(dy, -6, 6).toFixed(1) + 'px');
      });
      btn.addEventListener('pointerleave', function () {
        btn.style.setProperty('--mx', '0px');
        btn.style.setProperty('--my', '0px');
      });
    });
  }

  /* ---------- main loop ---------- */
  var raf = 0;
  var lastFrame = 0;
  var lastUI = 0;
  var sectionShift = 0;
  var lastShiftText = '';

  function frame(now) {
    raf = requestAnimationFrame(frame);
    var dt = lastFrame ? Math.min(now - lastFrame, 60) : 16;
    lastFrame = now;

    var k = reduceMq.matches ? 1 : 1 - Math.pow(1 - 0.08, dt / 16.667);
    currentDepth += (targetDepth - currentDepth) * k;
    if (Math.abs(targetDepth - currentDepth) < 0.4) currentDepth = targetDepth;

    if (reduceMq.matches) {
      sectionShift = 0;
    } else {
      scrollVelocity *= 0.94;
      sectionShift += (clamp(scrollVelocity, -1, 1) * 8 - sectionShift) * 0.1;
      if (Math.abs(sectionShift) < 0.02) sectionShift = 0;
    }
    var shiftText = sectionShift.toFixed(2) + 'px';
    if (shiftText !== lastShiftText) {
      doc.style.setProperty('--scroll-shift', shiftText);
      lastShiftText = shiftText;
    }

    if (world) world.frame(now, currentDepth);
    updateCursor();
    updateCounters(now);

    if (now - lastUI > 80) {
      updateDepthUI(currentDepth);
      lastUI = now;
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      lastFrame = 0;
    } else if (!raf) {
      var y = window.scrollY || 0;
      lastScrollY = y;
      targetDepth = depthAt(y);
      lastFrame = 0;
      raf = requestAnimationFrame(frame);
    }
  });

  measure();
  var y0 = window.scrollY || 0;
  lastScrollY = y0;
  targetDepth = depthAt(y0);
  currentDepth = targetDepth;
  updateDepthUI(currentDepth);
  if (world) world.setScrollVelocity(0);
  raf = requestAnimationFrame(frame);
})();
