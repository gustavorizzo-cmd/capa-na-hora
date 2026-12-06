// Laço principal
(function () {
  const CN = globalThis.CN, D = CN.D, C = CN.Career, UI = CN.UI;
  const G = (CN.G = { match: null, demo: null, paused: false, onEnd: null, car: null });

  G.startDemo = function () {
    if (G.demo) return;
    const pick = CN.U.shuffle(D.CLUBS.slice()).slice(0, 2).map((c) => Object.assign({}, c, { squad: D.makeSquad(c), formation: '4-4-2' }));
    G.demo = new CN.Match({ mode: 'watch', halfLen: 400, home: C.side(pick[0], C.bestXI(pick[0]), C.aiCards()), away: C.side(pick[1], C.bestXI(pick[1]), C.aiCards()) });
    G.demo.sfxQ = [];
  };
  G.setMatch = function (m, onEnd) { G.match = m; G.onEnd = onEnd; G.paused = false; G.demo = null; G.halftimeShown = false; };
  G.endMatch = function (silent) {
    const m = G.match, cb = G.onEnd;
    G.match = null; G.onEnd = null; G.paused = false;
    document.querySelector('#hud').className = '';
    UI.refPanel(null);
    if (!silent && cb) cb(m);
  };
  // simula o restante da partida com a IA controlando tudo
  G.simRest = function () {
    const m = G.match;
    m.humanSide = null; m.lockedId = null; m.ref.human = false; m.mode = 'watch'; m.subPlayer = null; m.timeScale = 1;
    if (m.state === 'incident') m.refDecide('seguir', true);
    let guard = 0;
    while (m.state !== 'fulltime' && guard++ < 200000) {
      if (m.state === 'halftime') m.startSecondHalf();
      m.step(1 / 30);
    }
    m.sfxQ = [];
    G.endMatch(false);
  };

  // 3D (Three.js) com HUD 2D por cima; cai para 2D se não houver WebGL
  G.gfxName = function () {
    const g = UI.opt.gfx || 'auto';
    if (g !== 'auto') return g;
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    return coarse ? 'medio' : 'alto';
  };
  G.applyGfx = function () { if (G.r3d && G.r3d.ok) G.r3d.setQuality(G.gfxName()); };
  G.use3d = function () { return UI.opt.view !== '2d' && G.r3d && G.r3d.ok; };
  G.draw = function (m, dt, noHud) {
    const on = G.use3d();
    document.querySelector('#game3d').style.display = on ? 'block' : 'none';
    document.querySelector('#vig').style.display = on ? 'block' : 'none';
    if (on) { G.r3d.touch = G.renderer.touch; G.r3d.draw(m, dt); G.renderer.drawOverlay(m, dt, G.r3d, noHud); }
    else G.renderer.draw(m, dt, noHud);
  };

  let last = performance.now();
  function loop(t) {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    const inp = G.input.poll();
    const m = G.match;
    if (m) {
      if (inp.down.pause) UI.togglePause();
      if (!G.paused) {
        m.input = inp;
        UI.refKeys(m, inp);
        m.step(dt);
        for (const s of m.sfxQ) CN.Sfx.play(s);
        m.sfxQ.length = 0;
        if (m.state === 'halftime' && !G.halftimeShown) { G.halftimeShown = true; UI.halftime(m); }
        if (m.state !== 'halftime') G.halftimeShown = false;
        if (m.state === 'fulltime') { G.endMatch(false); }
      }
      if (G.match) { G.draw(G.match, dt, false); UI.hudTick(G.match); }
    } else if (G.demo) {
      G.demo.step(dt);
      G.demo.sfxQ.length = 0;
      if (G.demo.state === 'halftime') G.demo.startSecondHalf();
      if (G.demo.state === 'fulltime') { G.demo = null; G.startDemo(); }
      G.draw(G.demo, dt, true);
    }
    requestAnimationFrame(loop);
  }

  window.addEventListener('load', () => {
    G.renderer = new CN.Renderer(document.querySelector('#game'));
    try { G.r3d = new CN.Renderer3D(document.querySelector('#game3d'), G.gfxName()); } catch (e) { G.r3d = null; }
    G.input = new CN.Input();
    G.input.bindTouch(document.querySelector('#hud'));
    window.addEventListener('resize', () => { G.renderer.resize(); if (G.r3d) G.r3d.resize(); });
    CN.Sfx.on = UI.opt.sound;
    UI.applyLeague();
    UI.init();
    UI.menu();
    requestAnimationFrame(loop);
  });
})();
