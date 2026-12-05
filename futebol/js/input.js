// Entrada: teclado, toque (analógico virtual + botões) e controle (gamepad); sons simples
(function () {
  const CN = globalThis.CN;
  const KEYS = ['pass', 'shoot', 'sprint', 'swit', 'hora', 'c1', 'c2', 'c3', 'pause', 'd1', 'd2', 'd3', 'd4', 'd5', 'd6'];

  class Input {
    constructor() {
      this.keys = new Set(); this.hit = new Set(); this.tapHit = {}; this.prev = {}; this.touch = { active: false, mx: 0, my: 0, btn: {} };
      addEventListener('keydown', (e) => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
        this.keys.add(e.code); this.hit.add(e.code);
        if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      });
      addEventListener('keyup', (e) => this.keys.delete(e.code));
      addEventListener('blur', () => { this.keys.clear(); this.touch.btn = {}; });
    }
    bindTouch(root) {
      const joy = root.querySelector('#joy'), knob = root.querySelector('#knob');
      let id = null, cx = 0, cy = 0;
      const R = 50;
      const move = (x, y) => {
        let dx = x - cx, dy = y - cy;
        const l = Math.hypot(dx, dy);
        if (l > R) { dx = (dx / l) * R; dy = (dy / l) * R; }
        knob.style.transform = `translate(${dx}px,${dy}px)`;
        this.touch.mx = dx / R; this.touch.my = dy / R;
        if (Math.hypot(this.touch.mx, this.touch.my) < 0.15) { this.touch.mx = 0; this.touch.my = 0; }
      };
      joy.addEventListener('pointerdown', (e) => {
        e.preventDefault(); id = e.pointerId; joy.setPointerCapture(id);
        const r = joy.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2;
        this.touch.active = true; move(e.clientX, e.clientY);
      });
      joy.addEventListener('pointermove', (e) => { if (e.pointerId === id) move(e.clientX, e.clientY); });
      const end = (e) => { if (e.pointerId !== id) return; id = null; this.touch.active = false; this.touch.mx = this.touch.my = 0; knob.style.transform = ''; };
      joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
      root.querySelectorAll('[data-btn]').forEach((el) => {
        const k = el.dataset.btn;
        el.addEventListener('pointerdown', (e) => { e.preventDefault(); this.touch.btn[k] = true; this.tapHit[k] = true; el.classList.add('on'); });
        const up = (e) => { e.preventDefault(); this.touch.btn[k] = false; el.classList.remove('on'); };
        el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up);
      });
    }
    pad() {
      const gps = navigator.getGamepads ? navigator.getGamepads() : [];
      for (const g of gps) if (g && g.connected) return g;
      return null;
    }
    poll() {
      // teclas apertadas e soltas entre dois quadros também contam
      const k = new Set([...this.keys, ...this.hit]); this.hit.clear();
      const t = Object.assign({}, this.touch.btn); for (const x in this.tapHit) t[x] = true; this.tapHit = {};
      let mx = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
      let my = (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
      if (mx && my) { mx *= 0.7071; my *= 0.7071; }
      if (this.touch.active) { mx = this.touch.mx; my = this.touch.my; }
      const cur = {
        pass: k.has('KeyJ') || k.has('KeyZ') || !!t.pass,
        shoot: k.has('KeyK') || k.has('KeyX') || !!t.shoot,
        sprint: k.has('KeyL') || k.has('ShiftLeft') || k.has('ShiftRight') || k.has('KeyC') || !!t.sprint,
        swit: k.has('Space') || k.has('KeyQ') || !!t.swit,
        hora: k.has('KeyE') || !!t.hora,
        c1: k.has('Digit1') || !!t.c1, c2: k.has('Digit2') || !!t.c2, c3: k.has('Digit3') || !!t.c3,
        pause: k.has('Escape') || k.has('KeyP') || !!t.pause,
        d1: k.has('Digit1'), d2: k.has('Digit2'), d3: k.has('Digit3'), d4: k.has('Digit4'), d5: k.has('Digit5'), d6: k.has('Digit6'),
      };
      const g = this.pad();
      if (g) {
        const ax = g.axes[0] || 0, ay = g.axes[1] || 0;
        if (Math.hypot(ax, ay) > 0.2) { mx = ax; my = ay; }
        const B = (i) => g.buttons[i] && g.buttons[i].pressed;
        if (B(14)) mx = -1; if (B(15)) mx = 1; if (B(12)) my = -1; if (B(13)) my = 1;
        cur.pass ||= B(0); cur.shoot ||= B(1); cur.sprint ||= B(7) || B(5); cur.swit ||= B(4) || B(2); cur.hora ||= B(3); cur.pause ||= B(9);
      }
      const out = { mx, my, down: {}, up: {} };
      for (const key of KEYS) {
        out[key] = cur[key];
        out.down[key] = cur[key] && !this.prev[key];
        out.up[key] = !cur[key] && !!this.prev[key];
      }
      this.prev = cur;
      return out;
    }
  }
  CN.Input = Input;

  // Sons sintetizados (sem arquivos externos)
  const Sfx = (CN.Sfx = { on: true, ctx: null });
  Sfx.init = function () {
    if (this.ctx) return;
    try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; }
  };
  Sfx.tone = function (f, dur, type, vol, f2) {
    const c = this.ctx; if (!c) return;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, c.currentTime);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, c.currentTime + dur);
    g.gain.setValueAtTime(vol || 0.15, c.currentTime); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    o.connect(g).connect(c.destination); o.start(); o.stop(c.currentTime + dur);
  };
  Sfx.noise = function (dur, vol, freq) {
    const c = this.ctx; if (!c) return;
    const n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.min(1, i / (n * 0.2)) * Math.min(1, (n - i) / (n * 0.4));
    const s = c.createBufferSource(); s.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 900; f.Q.value = 0.6;
    const g = c.createGain(); g.gain.value = vol || 0.2;
    s.connect(f).connect(g).connect(c.destination); s.start();
  };
  Sfx.play = function (n) {
    if (!this.on || !this.ctx) return;
    switch (n) {
      case 'whistle': this.tone(2900, 0.25, 'square', 0.05); break;
      case 'whistleEnd': this.tone(2900, 0.2, 'square', 0.05); setTimeout(() => this.tone(2900, 0.2, 'square', 0.05), 260); setTimeout(() => this.tone(2900, 0.5, 'square', 0.05), 520); break;
      case 'kick': this.tone(160, 0.12, 'sine', 0.3, 60); break;
      case 'pass': this.tone(220, 0.07, 'sine', 0.15, 90); break;
      case 'goal': this.noise(2.5, 0.35, 700); break;
      case 'crowd': this.noise(0.8, 0.12, 500); break;
      case 'boo': this.noise(1.2, 0.18, 250); break;
      case 'save': this.noise(0.6, 0.15, 900); break;
      case 'post': this.tone(900, 0.3, 'triangle', 0.2, 600); break;
      case 'hora': this.tone(440, 0.15, 'sawtooth', 0.08, 880); setTimeout(() => this.tone(660, 0.25, 'sawtooth', 0.08, 1320), 150); break;
    }
  };
})();
