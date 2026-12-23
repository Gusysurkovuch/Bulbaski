/* Звуковые эффекты синтезируются через Web Audio API — не требуют внешних файлов и интернета */
(function (global) {
  'use strict';
  const WS = (global.WS = global.WS || {});

  let ctx = null;
  let noiseBuffer = null;

  function ensure() {
    if (!ctx) {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
    }
    if (ctx.state === 'suspended') {
      try { ctx.resume(); } catch (e) { /* ожидание жеста пользователя */ }
    }
    return ctx;
  }

  function tone(freq, duration, type, volume, endFreq, delay) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime + (delay || 0);
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume || 0.08, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function noise(duration, volume, filterFreq) {
    const c = ensure();
    if (!c) return;
    if (!noiseBuffer) {
      const len = Math.floor(c.sampleRate * 0.6);
      noiseBuffer = c.createBuffer(1, len, c.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    const now = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq || 900, now);
    filter.frequency.linearRampToValueAtTime((filterFreq || 900) * 1.5, now + duration);
    filter.Q.value = 1.2;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume || 0.045, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  WS.Audio = {
    enabled: true,
    vibration: true,

    unlock: function () { ensure(); },

    vibrate: function (ms) {
      if (this.enabled && this.vibration && global.navigator && global.navigator.vibrate) {
        try { global.navigator.vibrate(ms || 12); } catch (e) { /* ignore */ }
      }
    },

    play: function (name) {
      if (!this.enabled) return;
      switch (name) {
        case 'select':
          tone(520, 0.08, 'sine', 0.055, 680);
          break;
        case 'deselect':
          tone(460, 0.07, 'sine', 0.04, 340);
          break;
        case 'pour':
          noise(0.34, 0.05, 780);
          tone(330, 0.28, 'sine', 0.045, 520, 0.06);
          break;
        case 'error':
          tone(220, 0.12, 'triangle', 0.06, 160);
          break;
        case 'undo':
          tone(600, 0.12, 'sine', 0.06, 380);
          break;
        case 'shuffle':
          tone(380, 0.09, 'triangle', 0.05, 560);
          tone(560, 0.11, 'triangle', 0.05, 420, 0.09);
          break;
        case 'bonus':
          tone(480, 0.09, 'sine', 0.06, 640);
          tone(640, 0.12, 'sine', 0.06, 820, 0.08);
          break;
        case 'unlock':
          tone(520, 0.11, 'sine', 0.07, 780);
          tone(780, 0.16, 'sine', 0.07, 1040, 0.1);
          break;
        case 'coin':
          tone(880, 0.09, 'sine', 0.07, 1180);
          tone(1320, 0.14, 'sine', 0.05, 1560, 0.07);
          break;
        case 'win':
          [523, 659, 784, 1046].forEach(function (f, i) {
            tone(f, 0.22, 'sine', 0.075, f * 1.01, i * 0.1);
          });
          break;
        default:
          tone(500, 0.06, 'sine', 0.04);
      }
    }
  };
})(window);
