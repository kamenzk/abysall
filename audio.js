(function () {
  'use strict';

  var KEY = 'abyssal.sound';
  var ctx = null;
  var master = null;
  var started = false;
  var enabled = false;
  var supported = !!(window.AudioContext || window.webkitAudioContext);
  var fadeTimer = 0;
  var offTimer = 0;

  function readPreference() {
    try {
      return localStorage.getItem(KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  function savePreference(v) {
    try {
      localStorage.setItem(KEY, v ? '1' : '0');
    } catch (e) { /* file:// with storage disabled */ }
  }

  function ensure() {
    if (!supported) return false;
    if (started) return true;

    var AC = window.AudioContext || window.webkitAudioContext;
    try {
      ctx = new AC();
    } catch (e) {
      supported = false;
      return false;
    }

    master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);

    var low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 155;
    low.Q.value = 0.8;

    var droneGain = ctx.createGain();
    droneGain.gain.value = 0.2;
    low.connect(droneGain);
    droneGain.connect(master);

    var freqs = [55, 82.5];
    for (var i = 0; i < freqs.length; i++) {
      var osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freqs[i];
      osc.detune.value = i === 0 ? -5 : 6;
      var g = ctx.createGain();
      g.gain.value = i === 0 ? 0.55 : 0.3;
      osc.connect(g);
      g.connect(low);
      osc.start();
    }

    var seconds = 2;
    var buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    var data = buffer.getChannelData(0);
    var last = 0;
    for (var n = 0; n < data.length; n++) {
      var white = Math.random() * 2 - 1;
      last = (last + 0.018 * white) / 1.018;
      data[n] = last * 3.2 + white * 0.12;
    }
    var noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    var band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 380;
    band.Q.value = 0.55;
    var noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.045;
    noise.connect(band);
    band.connect(noiseGain);
    noiseGain.connect(master);
    noise.start();

    started = true;
    return true;
  }

  function fade(to, ms) {
    if (!ctx || !master) return;
    var now = ctx.currentTime;
    var g = master.gain;
    if (g.cancelAndHoldAtTime) {
      g.cancelAndHoldAtTime(now);
    } else {
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value), now);
    }
    g.linearRampToValueAtTime(Math.max(0.0001, to), now + ms / 1000);
  }

  function startAudio() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
    enabled = true;
    clearTimeout(offTimer);
    fade(0.18, 800);
    clearTimeout(fadeTimer);
    fadeTimer = setTimeout(function () { /* keep context warm while enabled */ }, 820);
  }

  function stopAudio() {
    enabled = false;
    if (!ctx) return;
    fade(0.0001, 800);
    clearTimeout(offTimer);
    offTimer = setTimeout(function () {
      if (!enabled && ctx && ctx.state === 'running') ctx.suspend();
    }, 900);
  }

  function setEnabled(on) {
    savePreference(on);
    if (on) {
      startAudio();
    } else {
      stopAudio();
    }
    return enabled;
  }

  function unlock() {
    if (!readPreference()) return;
    if (!started) startAudio();
    else if (ctx && ctx.state === 'suspended') {
      ctx.resume();
      enabled = true;
      fade(0.18, 800);
    }
  }

  function ping() {
    if (!supported || !enabled || !ctx || ctx.state !== 'running') return;
    var now = ctx.currentTime;
    var osc = ctx.createOscillator();
    var osc2 = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = 'sine';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.85);
    osc2.frequency.setValueAtTime(1760, now);
    osc2.frequency.exponentialRampToValueAtTime(990, now + 0.6);
    var g2 = ctx.createGain();
    g2.gain.value = 0.18;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.085, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
    osc.connect(g);
    osc2.connect(g2);
    g2.connect(g);
    g.connect(master);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 1.2);
    osc2.stop(now + 1.2);
  }

  function isEnabled() {
    return enabled;
  }

  window.AbyssalAudio = {
    supported: supported,
    readPreference: readPreference,
    setEnabled: setEnabled,
    isEnabled: isEnabled,
    unlock: unlock,
    ping: ping
  };
})();
