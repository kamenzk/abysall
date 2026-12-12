(function () {
  'use strict';

  var TAU = Math.PI * 2;

  function clamp(v, a, b) {
    return v < a ? a : (v > b ? b : v);
  }

  function sprite(r, g, b) {
    var c = document.createElement('canvas');
    c.width = c.height = 96;
    var x = c.getContext('2d');
    var grad = x.createRadialGradient(48, 48, 0, 48, 48, 48);
    grad.addColorStop(0, 'rgba(' + r + ',' + g + ',' + b + ',1)');
    grad.addColorStop(0.12, 'rgba(' + r + ',' + g + ',' + b + ',0.75)');
    grad.addColorStop(0.42, 'rgba(' + r + ',' + g + ',' + b + ',0.22)');
    grad.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
    x.fillStyle = grad;
    x.fillRect(0, 0, 96, 96);
    return c;
  }

  var SPRITES = {
    accent: sprite(127, 227, 212),
    warm: sprite(240, 180, 106),
    pale: sprite(180, 224, 218),
    white: sprite(236, 248, 245)
  };

  window.AbyssalWorld = function (canvas) {
    if (!canvas) return null;
    var ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return null;

    var reduceMq = window.matchMedia('(prefers-reduced-motion: reduce)');
    var fineMq = window.matchMedia('(pointer: fine)');

    var W = 0, H = 0, DPR = 1;
    var time = 0;
    var lastNow = 0;
    var scrollVel = 0;
    var parallaxX = 0, parallaxY = 0;
    var pointerX = 0, pointerY = 0, pointerOn = false;
    var zone = 0, fromZone = 0, transStart = -1;
    var lastDepth = 0;
    var backgrounds = [];
    var surfaceWarm = null;
    var rayGrad = null;
    var vignette = null;
    var lastTransform = '';

    var snow = [];
    var bubbles = [];
    var lights = [];
    var embers = [];
    var pressure = [];
    var jellies = [
      { x: 0.27, y: 0.34, s: 0.6, p: 0.4 },
      { x: 0.72, y: 0.58, s: 0.43, p: 2.3 },
      { x: 0.53, y: 0.2, s: 0.29, p: 4.5 }
    ];
    var tubes = [
      { x: 0.19, h: 0.22, w: 0.032, lean: -0.01 },
      { x: 0.46, h: 0.31, w: 0.045, lean: 0.008 },
      { x: 0.78, h: 0.18, w: 0.026, lean: 0.014 }
    ];

    function rnd(a, b) {
      return a + Math.random() * (b - a);
    }

    function buildParticles() {
      snow.length = 0;
      bubbles.length = 0;
      lights.length = 0;
      embers.length = 0;
      pressure.length = 0;

      var budget = window.innerWidth < 700 ? 400 : 900;
      var nSnow = Math.round(budget * 0.32);
      var nBubble = Math.round(budget * 0.055);
      var nLight = Math.round(budget * 0.18);
      var nEmber = Math.round(budget * 0.09);
      var nPressure = Math.round(budget * 0.24);
      var i, p;

      for (i = 0; i < nSnow; i++) {
        snow.push({
          x: Math.random(), y: Math.random(), z: rnd(0.35, 1),
          r: rnd(0.5, 1.7), p: rnd(0, TAU), s: rnd(0.006, 0.026)
        });
      }
      for (i = 0; i < nBubble; i++) {
        bubbles.push({
          x: Math.random(), y: Math.random(), z: rnd(0.4, 1),
          r: rnd(1.1, 3.4), p: rnd(0, TAU), s: rnd(0.01, 0.045)
        });
      }
      for (i = 0; i < nLight; i++) {
        lights.push({
          x: Math.random(), y: Math.random(), r: rnd(0.7, 2.4),
          p: rnd(0, TAU), s: rnd(0.25, 1.25), drift: rnd(0.002, 0.012)
        });
      }
      for (i = 0; i < nEmber; i++) {
        p = { x: rnd(0.08, 0.92), y: rnd(0.5, 1.1), r: rnd(0.6, 2), p: rnd(0, TAU), s: rnd(0.008, 0.036) };
        embers.push(p);
      }
      for (i = 0; i < nPressure; i++) {
        pressure.push({
          x: Math.random(), y: Math.random(), r: rnd(0.5, 1.3),
          p: rnd(0, TAU), s: rnd(0.001, 0.006), a: rnd(0.08, 0.42)
        });
      }
    }

    function buildGradients() {
      backgrounds = [];
      var i;

      function grad(stops) {
        var g = ctx.createLinearGradient(0, 0, 0, H);
        for (var k = 0; k < stops.length; k++) {
          g.addColorStop(stops[k][0], stops[k][1]);
        }
        return g;
      }

      backgrounds[0] = grad([
        [0, '#15484f'], [0.14, '#0c333c'], [0.4, '#06202a'],
        [0.72, '#031018'], [1, '#02070a']
      ]);
      backgrounds[1] = grad([
        [0, '#082433'], [0.25, '#051723'], [0.62, '#030d15'], [1, '#020609']
      ]);
      backgrounds[2] = grad([
        [0, '#02090f'], [0.5, '#010509'], [1, '#010305']
      ]);
      backgrounds[3] = grad([
        [0, '#050607'], [0.55, '#030304'], [0.82, '#040302'], [1, '#070403']
      ]);
      backgrounds[4] = grad([
        [0, '#010203'], [0.6, '#010102'], [1, '#000000']
      ]);

      surfaceWarm = ctx.createLinearGradient(0, 0, 0, H * 0.46);
      surfaceWarm.addColorStop(0, 'rgba(240,180,106,.32)');
      surfaceWarm.addColorStop(0.38, 'rgba(206,178,140,.075)');
      surfaceWarm.addColorStop(1, 'rgba(240,180,106,0)');

      rayGrad = ctx.createLinearGradient(0, 0, 0, H * 0.94);
      rayGrad.addColorStop(0, 'rgba(203,246,237,.18)');
      rayGrad.addColorStop(0.4, 'rgba(160,236,224,.055)');
      rayGrad.addColorStop(1, 'rgba(120,210,200,0)');

      vignette = ctx.createRadialGradient(W * 0.5, H * 0.44, Math.min(W, H) * 0.14, W * 0.5, H * 0.5, Math.max(W, H) * 0.82);
      vignette.addColorStop(0, 'rgba(0,0,0,0)');
      vignette.addColorStop(0.68, 'rgba(0,0,0,.13)');
      vignette.addColorStop(1, 'rgba(0,0,0,.55)');
    }

    function resize() {
      DPR = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth + 40;
      H = window.innerHeight + 40;
      canvas.width = Math.max(1, Math.round(W * DPR));
      canvas.height = Math.max(1, Math.round(H * DPR));
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      buildGradients();
      buildParticles();
      lastTransform = '';
      draw(performance.now(), lastDepth, true);
    }

    function glow(img, x, y, size, alpha) {
      if (alpha <= 0.002) return;
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, x - size * 0.5, y - size * 0.5, size, size);
    }

    function updateParticles(dt) {
      var i, p, k = reduceMq.matches ? 0.3 : 1;
      var step = dt * k;

      for (i = 0; i < snow.length; i++) {
        p = snow[i];
        p.y += p.s * p.z * step;
        if (p.y > 1.04) {
          p.y = -0.04;
          p.x = Math.random();
        }
      }
      for (i = 0; i < bubbles.length; i++) {
        p = bubbles[i];
        p.y -= p.s * (0.65 + p.z) * step;
        if (p.y < -0.04) {
          p.y = 1.05;
          p.x = Math.random();
        }
      }
      for (i = 0; i < embers.length; i++) {
        p = embers[i];
        p.y -= p.s * step;
        if (p.y < 0.4) {
          p.y = 1.06;
          p.x = Math.random();
        }
      }
      for (i = 0; i < pressure.length; i++) {
        p = pressure[i];
        p.x += p.s * step;
        if (p.x > 1.01) p.x = -0.01;
      }
    }

    function drawSurface(a) {
      if (a <= 0.002) return;
      ctx.globalAlpha = a;
      ctx.fillStyle = surfaceWarm;
      ctx.fillRect(0, 0, W, H * 0.46);
      ctx.globalAlpha = 1;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(SPRITES.warm, W * 0.58, -H * 0.12, H * 0.95, a * 0.16);
      glow(SPRITES.warm, W * 0.78, H * 0.03, H * 0.52, a * 0.2);
      glow(SPRITES.pale, W * 0.34, -H * 0.04, H * 0.48, a * 0.11);
      for (var i = 0; i < 5; i++) {
        var x = W * (0.08 + i * 0.2) + Math.sin(time * 0.09 + i * 1.4) * W * 0.025;
        var bw = W * (0.028 + (i % 3) * 0.011);
        ctx.save();
        ctx.translate(x, 0);
        ctx.rotate((i - 2) * 0.045 + Math.sin(time * 0.05 + i) * 0.012);
        ctx.globalAlpha = a * (0.7 - i * 0.06);
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(-bw * 0.5, -20);
        ctx.lineTo(bw * 0.5, -20);
        ctx.lineTo(bw * 1.8, H * 0.94);
        ctx.lineTo(-bw * 1.1, H * 0.94);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#b7f1e5';
      ctx.lineWidth = 1;
      for (var c = 0; c < 13; c++) {
        var baseY = H * (0.035 + c * 0.032);
        ctx.globalAlpha = a * (0.11 - c * 0.0055);
        ctx.beginPath();
        for (var x2 = -40; x2 <= W + 40; x2 += 46) {
          var y2 = baseY +
            Math.sin(x2 * 0.0105 + time * 0.55 + c * 0.75) * (8 + c * 1.1) +
            Math.sin(x2 * 0.0031 - time * 0.22 + c * 1.9) * 15;
          if (x2 === -40) ctx.moveTo(x2, y2); else ctx.lineTo(x2, y2);
        }
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.strokeStyle = 'rgba(205,242,235,.52)';
      ctx.lineWidth = 1;
      for (var b = 0; b < bubbles.length; b++) {
        var p = bubbles[b];
        var bx = (p.x + Math.sin(time * 0.24 + p.p) * 0.012) * W;
        var by = p.y * H;
        var rr = p.r * (0.7 + p.z * 0.7);
        ctx.globalAlpha = a * (0.22 + p.z * 0.3);
        ctx.beginPath();
        ctx.arc(bx, by, rr, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    function drawSnow(a, fraction) {
      if (a <= 0.002) return;
      var count = Math.floor(snow.length * fraction);
      ctx.fillStyle = '#dff2ee';
      for (var i = 0; i < count; i++) {
        var p = snow[i];
        var x = (p.x + Math.sin(time * 0.13 + p.p) * 0.01) * W;
        var y = p.y * H;
        var s = p.r * p.z;
        ctx.globalAlpha = a * (0.14 + p.z * 0.5);
        ctx.fillRect(x, y, s, s);
      }
      ctx.globalAlpha = 1;
    }

    function drawJellies(a) {
      if (a <= 0.002) return;
      for (var i = 0; i < jellies.length; i++) {
        var j = jellies[i];
        var s = Math.min(W, H) * j.s * 0.16;
        var x = W * j.x + Math.sin(time * 0.16 + j.p) * W * 0.024;
        var y = H * j.y + Math.sin(time * 0.23 + j.p * 1.7) * H * 0.016;
        var pulse = 1 + Math.sin(time * 1.05 + j.p) * 0.1;

        glow(SPRITES.accent, x, y - s * 0.25, s * 3.6, a * 0.14);
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(pulse, 2 - pulse);

        ctx.beginPath();
        ctx.moveTo(-s, 0);
        ctx.bezierCurveTo(-s * 0.98, -s * 0.92, -s * 0.46, -s * 1.12, 0, -s * 1.08);
        ctx.bezierCurveTo(s * 0.46, -s * 1.12, s * 0.98, -s * 0.92, s, 0);
        ctx.globalAlpha = a * 0.05;
        ctx.fillStyle = '#bff0e8';
        ctx.fill();
        ctx.globalAlpha = a * 0.7;
        ctx.strokeStyle = 'rgba(194,239,231,.72)';
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.globalAlpha = a * 0.3;
        ctx.beginPath();
        ctx.ellipse(0, -s * 0.46, s * 0.56, s * 0.26, 0, 0, TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(0, -s * 0.24, s * 0.3, s * 0.16, 0, 0, TAU);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(180,235,226,.48)';
        for (var t = 0; t < 6; t++) {
          var tx = -s * 0.78 + t * (s * 1.56 / 5);
          ctx.globalAlpha = a * 0.3;
          ctx.beginPath();
          ctx.moveTo(tx, 0);
          ctx.bezierCurveTo(
            tx + Math.sin(time * 0.7 + t + j.p) * s * 0.16, s * 0.55,
            tx + Math.sin(time * 0.52 + t * 1.6) * s * 0.24, s * 1.2,
            tx + Math.sin(time * 0.9 + t) * s * 0.15, s * 1.85
          );
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    function drawLights(a) {
      if (a <= 0.002) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var i = 0; i < lights.length; i++) {
        var p = lights[i];
        var tw = 0.5 + 0.5 * Math.sin(time * p.s + p.p);
        var x = (p.x + Math.sin(time * 0.045 + p.p) * 0.02) * W;
        var y = (p.y + Math.sin(time * 0.035 + p.p * 1.7) * 0.012) * H;
        var al = a * (0.05 + tw * 0.34);
        glow(SPRITES.accent, x, y, 9 + p.r * 11, al);
        ctx.globalAlpha = a * (0.16 + tw * 0.7);
        ctx.fillStyle = '#dffff9';
        ctx.fillRect(x, y, 1.4, 1.4);
        if (i % 11 === 0) {
          glow(SPRITES.pale, x, y, 14, a * 0.18 * tw);
        }
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    function drawLure(a) {
      if (a <= 0.002) return;
      var sway = Math.sin(time * 0.18);
      var tipX = W * 0.69 + sway * W * 0.045;
      var tipY = H * 0.35 + Math.sin(time * 0.14 + 1) * H * 0.035;
      var bend = W * 0.07 + Math.sin(time * 0.11) * W * 0.018;

      ctx.save();
      ctx.globalAlpha = a * 0.5;
      ctx.strokeStyle = 'rgba(127,227,212,.34)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(W * 0.77, H * 0.98);
      ctx.bezierCurveTo(W * 0.82, H * 0.7, W * 0.79 + bend, H * 0.5, tipX, tipY + 26);
      ctx.stroke();

      ctx.globalAlpha = a * 0.22;
      ctx.beginPath();
      ctx.moveTo(W * 0.77, H * 0.98);
      ctx.bezierCurveTo(W * 0.74, H * 0.74, W * 0.68, H * 0.58, tipX - W * 0.04, tipY + 42);
      ctx.stroke();
      ctx.restore();

      var gs = Math.min(W, H) * (0.1 + Math.sin(time * 0.85) * 0.008);
      glow(SPRITES.accent, tipX, tipY, gs * 4.4, a * 0.13);
      glow(SPRITES.pale, tipX, tipY, gs * 1.7, a * 0.42);
      ctx.globalAlpha = a * 0.95;
      ctx.fillStyle = '#e9fff9';
      ctx.beginPath();
      ctx.arc(tipX, tipY, 2.4, 0, TAU);
      ctx.fill();

      ctx.save();
      ctx.globalAlpha = a * 0.32;
      ctx.strokeStyle = 'rgba(127,227,212,.3)';
      ctx.beginPath();
      ctx.ellipse(W * 0.71, H * 0.89, W * 0.09, H * 0.028, -0.18, 0, TAU);
      ctx.stroke();
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    function drawVents(a) {
      if (a <= 0.002) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      glow(SPRITES.warm, W * 0.5, H * 1.02, H * 0.95, a * 0.15);
      glow(SPRITES.warm, W * 0.17, H * 1.04, H * 0.55, a * 0.1);
      glow(SPRITES.warm, W * 0.84, H * 1.03, H * 0.62, a * 0.08);
      ctx.restore();

      ctx.save();
      for (var i = 0; i < tubes.length; i++) {
        var t = tubes[i];
        var x = W * t.x;
        var h = H * t.h;
        var w = W * t.w;
        ctx.globalAlpha = a * 0.92;
        ctx.fillStyle = '#010202';
        ctx.beginPath();
        ctx.moveTo(x - w, H + 10);
        ctx.bezierCurveTo(x - w * 0.82, H - h * 0.34, x - w * 0.5 + W * t.lean, H - h * 0.78, x - w * 0.3 + W * t.lean, H - h);
        ctx.lineTo(x + w * 0.25 + W * t.lean, H - h * 0.97);
        ctx.bezierCurveTo(x + w * 0.66 + W * t.lean, H - h * 0.66, x + w * 0.92, H - h * 0.22, x + w, H + 10);
        ctx.closePath();
        ctx.fill();

        ctx.globalAlpha = a * 0.26;
        ctx.strokeStyle = 'rgba(240,180,106,.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(x + W * t.lean, H - h, w * 0.32, w * 0.12, 0, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (var e = 0; e < embers.length; e++) {
        var p = embers[e];
        var ex = (p.x + Math.sin(time * 0.35 + p.p) * 0.012) * W;
        var ey = p.y * H;
        ctx.globalAlpha = a * (0.28 + 0.22 * Math.sin(time * 0.8 + p.p));
        ctx.fillStyle = '#f4bd7c';
        ctx.fillRect(ex, ey, p.r, p.r);
        if (e % 9 === 0) glow(SPRITES.warm, ex, ey, 13, a * 0.2);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    function drawPressure(a) {
      if (a <= 0.002) return;
      ctx.fillStyle = '#dff2ee';
      for (var i = 0; i < pressure.length; i++) {
        var p = pressure[i];
        var x = (p.x + Math.sin(time * 0.08 + p.p) * 0.004) * W;
        var y = (p.y + Math.cos(time * 0.06 + p.p * 1.3) * 0.0025) * H;
        ctx.globalAlpha = a * p.a * (0.65 + 0.35 * Math.sin(time * 0.6 + p.p)) * 1.35;
        ctx.fillRect(x, y, p.r, p.r);
      }
      ctx.globalAlpha = 1;
    }

    function drawGiant(a) {
      if (a <= 0.002) return;
      var cycle = (time + 4.5) % 18;
      if (cycle > 7.4) return;
      var p = cycle / 7.4;
      var x = -H * 0.55 + p * (W + H * 0.9);
      var y = H * (0.56 + Math.sin(time * 0.07) * 0.02);
      var s = Math.max(0.72, Math.min(W, H) / 760);
      var fade = clamp(Math.min(p * 5.5, (1 - p) * 5.5), 0, 1);

      ctx.save();
      ctx.translate(x, y);
      ctx.scale(s, s);
      ctx.globalAlpha = a * 0.92 * fade;
      ctx.fillStyle = '#000204';
      ctx.beginPath();
      ctx.moveTo(-310, 18);
      ctx.bezierCurveTo(-285, -46, -214, -102, -104, -112);
      ctx.bezierCurveTo(-14, -121, 72, -88, 130, -42);
      ctx.bezierCurveTo(172, -10, 190, -34, 224, -52);
      ctx.bezierCurveTo(248, -64, 276, -50, 270, -28);
      ctx.bezierCurveTo(264, -4, 230, 12, 208, 26);
      ctx.bezierCurveTo(250, 30, 278, 44, 292, 56);
      ctx.bezierCurveTo(300, 66, 288, 76, 272, 70);
      ctx.bezierCurveTo(228, 54, 200, 46, 166, 50);
      ctx.bezierCurveTo(140, 88, 46, 116, -56, 102);
      ctx.bezierCurveTo(-170, 88, -266, 62, -308, 34);
      ctx.closePath();
      ctx.fill();

      ctx.globalAlpha = a * 0.3 * fade;
      ctx.strokeStyle = 'rgba(127,227,212,.4)';
      ctx.lineWidth = 1.3;
      ctx.stroke();

      ctx.globalAlpha = a * 0.5 * fade;
      ctx.fillStyle = '#7fe3d4';
      ctx.beginPath();
      ctx.arc(-154, -54, 2.2, 0, TAU);
      ctx.fill();
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    function drawZone(index, a) {
      if (a <= 0.002) return;
      ctx.globalAlpha = a;
      ctx.fillStyle = backgrounds[index];
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;

      if (index === 0) {
        drawSurface(a);
      } else if (index === 1) {
        drawSnow(a, 1);
        drawJellies(a);
        drawLights(a * 0.32);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        var flash = (time * 1000) % 6100;
        if (flash < 760) {
          var fl = Math.sin((flash / 760) * Math.PI) * 0.22;
          glow(SPRITES.pale, W * 0.36, H * 0.47, 26, a * fl);
          glow(SPRITES.accent, W * 0.36, H * 0.47, 5, a * fl * 2);
        }
        ctx.restore();
      } else if (index === 2) {
        drawLights(a);
        drawLure(a);
      } else if (index === 3) {
        drawSnow(a * 0.6, 0.38);
        drawVents(a);
        drawLights(a * 0.15);
      } else if (index === 4) {
        drawPressure(a);
        drawGiant(a);
      }
    }

    function zoneForDepth(depth) {
      if (depth < 200) return 0;
      if (depth < 1000) return 1;
      if (depth < 4000) return 2;
      if (depth < 6000) return 3;
      return 4;
    }

    function smoothstep(t) {
      return t * t * (3 - 2 * t);
    }

    function updateParallax() {
      var tx = 0, ty = 0;
      if (!reduceMq.matches && fineMq.matches && pointerOn) {
        tx = (pointerX - 0.5) * 20;
        ty = (pointerY - 0.5) * 14;
      }
      if (!reduceMq.matches) ty += clamp(scrollVel, -1, 1) * -6;
      parallaxX += (tx - parallaxX) * 0.08;
      parallaxY += (ty - parallaxY) * 0.08;
      if (Math.abs(parallaxX) < 0.02) parallaxX = 0;
      if (Math.abs(parallaxY) < 0.02) parallaxY = 0;
      var tr = 'translate3d(' + parallaxX.toFixed(2) + 'px,' + parallaxY.toFixed(2) + 'px,0)';
      if (tr !== lastTransform) {
        canvas.style.transform = tr;
        lastTransform = tr;
      }
    }

    function draw(now, depth, force) {
      var dt = lastNow ? Math.min(now - lastNow, 50) : 16;
      lastNow = now;
      if (!force) time += (dt / 1000) * (reduceMq.matches ? 0.3 : 1);
      if (!force) updateParticles(dt);

      var next = zoneForDepth(depth);
      if (next !== zone) {
        fromZone = zone;
        zone = next;
        transStart = now;
      }

      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#020506';
      ctx.fillRect(0, 0, W, H);

      lastDepth = depth;
      var progress = transStart < 0 ? 1 : clamp((now - transStart) / 600, 0, 1);
      if (progress < 1) {
        drawZone(fromZone, 1);
        drawZone(zone, smoothstep(progress));
      } else {
        drawZone(zone, 1);
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, W, H);

      if (!force) {
        scrollVel *= 0.94;
        updateParallax();
      }
    }

    function frame(now, depth) {
      draw(now, depth, false);
    }

    function setScrollVelocity(v) {
      scrollVel = clamp(v, -1, 1);
    }

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('orientationchange', resize, { passive: true });
    if (fineMq.matches) {
      window.addEventListener('pointermove', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
        pointerX = e.clientX / Math.max(1, window.innerWidth);
        pointerY = e.clientY / Math.max(1, window.innerHeight);
        pointerOn = true;
      }, { passive: true });
      document.addEventListener('mouseleave', function () {
        pointerOn = false;
      });
    }
    if (reduceMq.addEventListener) {
      reduceMq.addEventListener('change', function () {
        scrollVel = 0;
        parallaxX = 0;
        parallaxY = 0;
      });
    }

    resize();

    return {
      frame: frame,
      setScrollVelocity: setScrollVelocity,
      resize: resize
    };
  };
})();
