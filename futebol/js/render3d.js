// Renderização 3D (Three.js): estádio, jogadores animados e câmera de TV.
// O motor usa unidades de 10 cm (x ao longo do campo, y na largura, z altura);
// aqui 1 unidade = 1 metro: X = x/10, Z = y/10, Y = z/10.
(function () {
  const CN = globalThis.CN, U = CN.U, D = CN.D;
  const FW = D.FW / 10, FH = D.FH / 10, CY = FH / 2;
  const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#a0673a'];
  const HAIR = ['#1b1b1b', '#3b2314', '#6b4423', '#1b1b1b', '#d4a017', '#1b1b1b'];

  function canvasTex(w, h, draw) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    return t;
  }
  function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }

  class Renderer3D {
    constructor(cv) {
      this.cv = cv; this.ok = false;
      if (!globalThis.THREE) return;
      try {
        this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
      } catch (e) { return; }
      if (!this.r || !this.r.getContext()) return;
      this.ok = true;
      this.scene = new THREE.Scene();
      this.cam = new THREE.PerspectiveCamera(38, 1, 0.5, 600);
      this.look = new THREE.Vector3(FW / 2, 0, CY);
      this.camPos = new THREE.Vector3(FW / 2, 30, CY + 40);
      this.v = new THREE.Vector3();
      this.geo = {};
      this.mats = {};
      this.buildStatic();
      this.resize();
    }
    resize() {
      if (!this.ok) return;
      const dpr = Math.min(window.devicePixelRatio || 1, this.touch ? 1.5 : 2);
      this.w = window.innerWidth; this.h = window.innerHeight;
      this.r.setPixelRatio(dpr);
      this.r.setSize(this.w, this.h, false);
      this.cam.aspect = this.w / this.h;
      this.cam.updateProjectionMatrix();
    }
    mat(color, opts) {
      const k = color + JSON.stringify(opts || {});
      if (!this.mats[k]) this.mats[k] = new THREE.MeshLambertMaterial(Object.assign({ color }, opts || {}));
      return this.mats[k];
    }

    // ---------- estádio ----------
    buildStatic() {
      const S = this.scene;
      S.background = new THREE.Color('#87b6d8');
      S.fog = new THREE.Fog('#87b6d8', 120, 320);
      this.hemi = new THREE.HemisphereLight('#ffffff', '#3a6b35', 0.75);
      S.add(this.hemi);
      this.sun = new THREE.DirectionalLight('#fff6e0', 0.75);
      this.sun.position.set(30, 80, 20);
      S.add(this.sun);
      // gramado com faixas e linhas desenhadas numa textura
      const PX = 20;
      const tex = canvasTex(FW * PX, FH * PX, (c, w, h) => {
        for (let i = 0; i < 14; i++) { c.fillStyle = i % 2 ? '#3e9a49' : '#47a952'; c.fillRect((i * w) / 14, 0, w / 14 + 1, h); }
        // leve textura de grama
        for (let i = 0; i < 9000; i++) { c.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.04)'; c.fillRect(Math.random() * w, Math.random() * h, 2, 3); }
        c.strokeStyle = '#f4f8f4'; c.lineWidth = 0.13 * PX; c.fillStyle = '#f4f8f4';
        const s = PX / 10; // unidades do motor -> pixels
        const L = 0.08 * PX;
        c.strokeRect(L, L, w - 2 * L, h - 2 * L);
        c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke();
        c.beginPath(); c.arc(w / 2, h / 2, D.CIRCLE * s, 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.arc(w / 2, h / 2, 0.25 * PX, 0, Math.PI * 2); c.fill();
        for (const side of [0, 1]) {
          const x0 = side ? w : 0, dir = side ? -1 : 1;
          c.strokeRect(side ? w - D.BOX_D * s : L, h / 2 - D.BOX_HALF * s, D.BOX_D * s - L, D.BOX_HALF * 2 * s);
          c.strokeRect(side ? w - D.SMALL_D * s : L, h / 2 - D.SMALL_HALF * s, D.SMALL_D * s - L, D.SMALL_HALF * 2 * s);
          c.beginPath(); c.arc(x0 + dir * D.PEN_SPOT * s, h / 2, 0.22 * PX, 0, Math.PI * 2); c.fill();
          c.beginPath();
          if (!side) c.arc(D.PEN_SPOT * s, h / 2, D.CIRCLE * s, -0.927, 0.927); else c.arc(w - D.PEN_SPOT * s, h / 2, D.CIRCLE * s, Math.PI - 0.927, Math.PI + 0.927);
          c.stroke();
          for (const y0 of [0, h]) { c.beginPath(); c.arc(x0, y0, 1 * PX, 0, Math.PI * 2); c.stroke(); }
        }
      });
      const pitch = new THREE.Mesh(new THREE.PlaneGeometry(FW, FH), new THREE.MeshLambertMaterial({ map: tex }));
      pitch.rotation.x = -Math.PI / 2; pitch.position.set(FW / 2, 0, CY);
      S.add(pitch);
      // entorno (grama mais escura)
      const around = new THREE.Mesh(new THREE.PlaneGeometry(FW + 40, FH + 34), this.mat('#2f7a3a'));
      around.rotation.x = -Math.PI / 2; around.position.set(FW / 2, -0.02, CY);
      S.add(around);
      const outer = new THREE.Mesh(new THREE.PlaneGeometry(700, 700), this.mat('#3d5a3a'));
      outer.rotation.x = -Math.PI / 2; outer.position.set(FW / 2, -0.06, CY);
      S.add(outer);
      this.buildGoals();
      this.buildBoards();
      this.buildStands();
      this.buildLights();
    }
    buildGoals() {
      const S = this.scene;
      const postM = this.mat('#ffffff');
      const gh = D.GOAL_HALF / 10, gz = D.GOAL_H / 10, depth = 2;
      const netTex = canvasTex(128, 128, (c, w, h) => {
        c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 2;
        for (let i = 0; i <= w; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); }
      });
      netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
      const netMat = (rx, ry) => { const t = netTex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }); };
      const postG = new THREE.CylinderGeometry(0.07, 0.07, gz, 10);
      const barG = new THREE.CylinderGeometry(0.07, 0.07, gh * 2 + 0.14, 10);
      for (const side of [0, 1]) {
        const x = side ? FW : 0, dir = side ? 1 : -1;
        const g = new THREE.Group();
        for (const zz of [CY - gh, CY + gh]) { const p = new THREE.Mesh(postG, postM); p.position.set(x, gz / 2, zz); g.add(p); }
        const bar = new THREE.Mesh(barG, postM); bar.rotation.x = Math.PI / 2; bar.position.set(x, gz, CY); g.add(bar);
        // rede: fundo, laterais e teto
        const back = new THREE.Mesh(new THREE.PlaneGeometry(gh * 2, gz), netMat(gh * 2 / 0.8, gz / 0.8));
        back.rotation.y = Math.PI / 2; back.position.set(x + dir * depth, gz / 2, CY); g.add(back);
        for (const zz of [CY - gh, CY + gh]) {
          const sd = new THREE.Mesh(new THREE.PlaneGeometry(depth, gz), netMat(depth / 0.8, gz / 0.8));
          sd.position.set(x + (dir * depth) / 2, gz / 2, zz); g.add(sd);
        }
        const top = new THREE.Mesh(new THREE.PlaneGeometry(depth, gh * 2), netMat(depth / 0.8, gh * 2 / 0.8));
        top.rotation.x = -Math.PI / 2; top.position.set(x + (dir * depth) / 2, gz, CY); g.add(top);
        S.add(g);
      }
    }
    buildBoards() {
      const words = ['CAPA NA HORA', 'FUTEBOL RAIZ', 'HORA H ⚡', 'VÁRZEA FC', 'CAPA NA HORA', 'BOLA NA REDE'];
      const cols = [['#c0392b', '#fff'], ['#1f4e9c', '#f4d03f'], ['#111', '#f39c12'], ['#145a32', '#fff'], ['#f39c12', '#111'], ['#6c3483', '#fff']];
      const mats = words.map((wd, i) => new THREE.MeshBasicMaterial({
        map: canvasTex(512, 64, (c, w, h) => {
          c.fillStyle = cols[i][0]; c.fillRect(0, 0, w, h);
          c.fillStyle = cols[i][1]; c.font = 'bold 40px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(wd, w / 2, h / 2 + 2);
        }),
      }));
      const geo = new THREE.BoxGeometry(12, 0.9, 0.15);
      let k = 0;
      for (const z of [-4, FH + 4]) {
        for (let x = 6; x < FW; x += 12.5) {
          const b = new THREE.Mesh(geo, mats[k++ % mats.length]);
          b.position.set(x, 0.45, z);
          if (z < 0) b.rotation.y = Math.PI;
          this.scene.add(b);
        }
      }
      for (const x of [-4.5, FW + 4.5]) {
        for (const z of [CY - 22, CY + 22]) {
          const b = new THREE.Mesh(geo, mats[k++ % mats.length]);
          b.position.set(x, 0.45, z); b.rotation.y = x < 0 ? -Math.PI / 2 : Math.PI / 2;
          this.scene.add(b);
        }
      }
    }
    buildStands() {
      const crowd = canvasTex(256, 64, (c, w, h) => {
        c.fillStyle = '#2c3e50'; c.fillRect(0, 0, w, h);
        const pal = ['#c0392b', '#ecf0f1', '#f1c40f', '#2980b9', '#e67e22', '#27ae60', '#8e44ad', '#ffffff', '#1b1b1b'];
        for (let y = 2; y < h; y += 6) for (let x = 1; x < w; x += 4) {
          if (Math.random() < 0.12) continue;
          c.fillStyle = pal[(Math.random() * pal.length) | 0]; c.fillRect(x, y, 3, 3);
          c.fillStyle = SKINS[(Math.random() * SKINS.length) | 0]; c.fillRect(x + 0.5, y - 2, 2, 2);
        }
      });
      crowd.wrapS = crowd.wrapT = THREE.RepeatWrapping;
      const concrete = this.mat('#7f8c8d');
      const add = (len, x, z, rotY) => {
        const g = new THREE.Group();
        for (let t = 0; t < 3; t++) {
          const tex = crowd.clone(); tex.needsUpdate = true; tex.repeat.set(len / 12, 1);
          const step = new THREE.Mesh(new THREE.BoxGeometry(len, 3, 6), [concrete, concrete, new THREE.MeshLambertMaterial({ map: tex }), concrete, concrete, concrete]);
          step.position.set(0, 1.5 + t * 3, -t * 6);
          g.add(step);
        }
        const roof = new THREE.Mesh(new THREE.BoxGeometry(len, 0.6, 20), this.mat('#34495e'));
        roof.position.set(0, 14, -7); g.add(roof);
        g.position.set(x, 0, z); g.rotation.y = rotY;
        this.scene.add(g);
      };
      add(FW + 20, FW / 2, -12, 0);
      add(FW + 20, FW / 2, FH + 12, Math.PI);
      add(FH + 10, -14, CY, Math.PI / 2);
      add(FH + 10, FW + 14, CY, -Math.PI / 2);
    }
    buildLights() {
      const pole = new THREE.CylinderGeometry(0.4, 0.6, 34, 8);
      const lamp = new THREE.BoxGeometry(5, 3, 1);
      const lm = new THREE.MeshBasicMaterial({ color: '#fffbe6' });
      for (const x of [-10, FW + 10]) for (const z of [-14, FH + 14]) {
        const p = new THREE.Mesh(pole, this.mat('#95a5a6')); p.position.set(x, 17, z); this.scene.add(p);
        const l = new THREE.Mesh(lamp, lm); l.position.set(x, 34, z); l.lookAt(FW / 2, 0, CY); this.scene.add(l);
      }
    }

    // ---------- jogadores ----------
    sharedGeo() {
      if (this.geo.torso) return this.geo;
      const G = this.geo;
      G.torso = new THREE.BoxGeometry(0.52, 0.62, 0.3);
      G.shorts = new THREE.BoxGeometry(0.5, 0.28, 0.32);
      G.leg = new THREE.BoxGeometry(0.17, 0.62, 0.17); G.leg.translate(0, -0.31, 0);
      G.boot = new THREE.BoxGeometry(0.18, 0.1, 0.3); G.boot.translate(0, -0.62, 0.05);
      G.arm = new THREE.BoxGeometry(0.13, 0.55, 0.13); G.arm.translate(0, -0.26, 0);
      G.head = new THREE.SphereGeometry(0.16, 12, 10);
      G.hair = new THREE.SphereGeometry(0.17, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
      G.back = new THREE.PlaneGeometry(0.36, 0.36);
      G.shadow = new THREE.CircleGeometry(0.5, 16);
      G.ring = new THREE.RingGeometry(0.75, 0.95, 28);
      G.aura = new THREE.RingGeometry(0.5, 0.8, 24);
      G.cone = new THREE.ConeGeometry(0.22, 0.45, 10);
      G.ball = new THREE.SphereGeometry(0.26, 18, 14);
      this.shadowMat = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.3, depthWrite: false });
      return G;
    }
    numberTex(n, fg, bg) {
      return canvasTex(64, 64, (c) => {
        c.fillStyle = bg; c.fillRect(0, 0, 64, 64);
        c.fillStyle = fg; c.font = 'bold 44px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), 32, 35);
      });
    }
    makeFigure(shirt, trim, shorts, skinIdx, num) {
      const G = this.sharedGeo();
      const fig = new THREE.Group();
      const body = new THREE.Group(); fig.add(body);
      const shirtM = this.mat(shirt), trimM = this.mat(trim), shortM = this.mat(shorts), skinM = this.mat(SKINS[skinIdx]), bootM = this.mat('#111');
      const torso = new THREE.Mesh(G.torso, shirtM); torso.position.y = 1.18; body.add(torso);
      const sh = new THREE.Mesh(G.shorts, shortM); sh.position.y = 0.8; body.add(sh);
      const legs = [], arms = [];
      for (const s of [-1, 1]) {
        const leg = new THREE.Group(); leg.position.set(s * 0.13, 0.68, 0);
        leg.add(new THREE.Mesh(G.leg, skinM)); leg.add(new THREE.Mesh(G.boot, bootM));
        body.add(leg); legs.push(leg);
        const arm = new THREE.Group(); arm.position.set(s * 0.34, 1.45, 0);
        arm.add(new THREE.Mesh(G.arm, shirtM));
        body.add(arm); arms.push(arm);
      }
      const head = new THREE.Mesh(G.head, skinM); head.position.y = 1.67; body.add(head);
      const hair = new THREE.Mesh(G.hair, this.mat(HAIR[skinIdx])); hair.position.y = 1.69; body.add(hair);
      if (num != null) {
        const back = new THREE.Mesh(G.back, new THREE.MeshBasicMaterial({ map: this.numberTex(num, trim, shirt) }));
        back.position.set(0, 1.2, -0.152); back.rotation.y = Math.PI; body.add(back);
        const front = new THREE.Mesh(G.back, new THREE.MeshBasicMaterial({ map: this.numberTex(num, trim, shirt) }));
        front.scale.set(0.5, 0.5, 1); front.position.set(0.12, 1.32, 0.152); body.add(front);
      }
      const shadow = new THREE.Mesh(G.shadow, this.shadowMat); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.02; fig.add(shadow);
      fig.scale.setScalar(1.3);
      fig.userData = { body, legs, arms, phase: Math.random() * 6 };
      return fig;
    }
    build(m) {
      if (this.players) { for (const o of this.players.values()) this.scene.remove(o); }
      if (this.extra) this.scene.remove(this.extra);
      this.players = new Map();
      this.m = m;
      const G = this.sharedGeo();
      const extra = (this.extra = new THREE.Group());
      this.scene.add(extra);
      // bola
      const ballTex = canvasTex(128, 64, (c, w, h) => {
        c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#222';
        for (const [x, y] of [[16, 16], [48, 40], [80, 16], [112, 40], [16, 56], [80, 56], [48, 8], [112, 8]]) { c.beginPath(); for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; c.lineTo(x + Math.cos(a) * 8, y + Math.sin(a) * 8); } c.fill(); }
      });
      this.ball = new THREE.Mesh(G.ball, new THREE.MeshLambertMaterial({ map: ballTex }));
      extra.add(this.ball);
      this.ballShadow = new THREE.Mesh(G.shadow, this.shadowMat); this.ballShadow.rotation.x = -Math.PI / 2; this.ballShadow.scale.setScalar(0.45);
      extra.add(this.ballShadow);
      // marcador do jogador controlado
      const ringM = new THREE.MeshBasicMaterial({ color: '#ffeb3b', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
      this.ctrlRings = [0, 1].map(() => { const r = new THREE.Mesh(G.ring, ringM); r.rotation.x = -Math.PI / 2; r.position.y = 0.04; r.visible = false; extra.add(r); return r; });
      this.ctrlCones = [0, 1].map(() => { const c = new THREE.Mesh(G.cone, new THREE.MeshBasicMaterial({ color: '#ffeb3b' })); c.rotation.x = Math.PI; c.visible = false; extra.add(c); return c; });
      // aura da Hora H
      this.auraMat = new THREE.MeshBasicMaterial({ color: '#f5b041', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
      // marcador de lance (árbitro)
      this.incRing = new THREE.Mesh(new THREE.RingGeometry(2, 2.3, 36), new THREE.MeshBasicMaterial({ color: '#ff4d4d', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }));
      this.incRing.rotation.x = -Math.PI / 2; this.incRing.position.y = 0.05; this.incRing.visible = false;
      extra.add(this.incRing);
      for (const T of m.teams) {
        const shorts = T.kit.trim === '#ffffff' ? '#f4f6f7' : T.kit.trim;
        for (const p of T.players) this.addPlayer(m, T, p, shorts);
      }
      const rf = this.makeFigure('#111111', '#f4d03f', '#111111', hashStr(m.ref.name) % SKINS.length, null);
      this.scene.add(rf); this.refFig = rf; this.players.set('__ref', rf);
      this.camInit = false;
    }
    addPlayer(m, T, p, shorts) {
      const shirt = p.isGK ? T.kit.gk : T.kit.shirt;
      const trim = p.isGK ? '#1b1b1b' : T.kit.trim;
      const fig = this.makeFigure(shirt, trim, p.isGK ? '#1b1b1b' : shorts, hashStr(p.name + p.id) % SKINS.length, p.num);
      fig.userData.pid = p.id; fig.userData.gk = p.isGK;
      const aura = new THREE.Mesh(this.geo.aura, this.auraMat); aura.rotation.x = -Math.PI / 2; aura.position.y = 0.03; aura.visible = false;
      fig.add(aura); fig.userData.aura = aura;
      this.scene.add(fig);
      this.players.set(p, fig);
    }
    pose(fig, p, dt, sp) {
      const u = fig.userData;
      const { body, legs, arms } = u;
      if (p.state === 'down' || p.state === 'sent') {
        body.rotation.set(-Math.PI / 2, 0, 0); body.position.set(0, 0.2, 0.75);
        legs.forEach((l) => (l.rotation.x = 0)); arms.forEach((a) => (a.rotation.x = 0, a.rotation.z = 0));
        return;
      }
      if (p.state === 'slide') {
        body.rotation.set(-1.25, 0, 0); body.position.set(0, 0.35, 0.4);
        legs[0].rotation.x = -0.4; legs[1].rotation.x = 0.2; arms[0].rotation.z = 0.8; arms[1].rotation.z = -0.8;
        return;
      }
      body.rotation.set(0, 0, 0); body.position.set(0, 0, 0);
      const run = U.clamp(sp / 9, 0, 1);
      u.phase += dt * (4 + sp * 1.1);
      const sw = Math.sin(u.phase) * 0.9 * run;
      legs[0].rotation.x = sw; legs[1].rotation.x = -sw;
      arms[0].rotation.x = -sw * 0.8; arms[1].rotation.x = sw * 0.8;
      arms[0].rotation.z = 0.08; arms[1].rotation.z = -0.08;
      body.rotation.x = run * 0.12;
      if (p.isGK && p.dive) { body.rotation.z = Math.sign(p.vy || 1) * -0.9; arms[0].rotation.z = 2.4; arms[1].rotation.z = -2.4; }
      if (p.isGK && this.m && this.m.ball.owner === p) { arms[0].rotation.x = -1.3; arms[1].rotation.x = -1.3; }
      if (p.charge) { legs[1].rotation.x = -0.6 - Math.min(1, p.charge.t) * 0.6; }
    }

    // ---------- desenho ----------
    draw(m, dt) {
      if (!this.ok) return;
      if (this.m !== m) this.build(m);
      const b = m.ball;
      // clima
      const wet = m.weather === 'chuva';
      const bg = wet ? '#5d6d7e' : m.weather === 'vento' ? '#9cc3e0' : '#87b6d8';
      if (this.bg !== bg) { this.bg = bg; this.scene.background.set(bg); this.scene.fog.color.set(bg); this.scene.fog.near = wet ? 70 : 120; this.hemi.intensity = wet ? 0.6 : 0.75; this.sun.intensity = wet ? 0.45 : 0.75; }
      // jogadores (substituições trocam objetos: recria quando aparece alguém novo)
      for (const T of m.teams) for (const p of T.players) if (!this.players.has(p)) this.addPlayer(m, T, p, T.kit.trim === '#ffffff' ? '#f4f6f7' : T.kit.trim);
      const live = new Set();
      let ci = 0;
      this.ctrlRings.forEach((r) => (r.visible = false)); this.ctrlCones.forEach((c) => (c.visible = false));
      const t = performance.now() / 1000;
      for (const T of m.teams) {
        for (const p of T.players) {
          const fig = this.players.get(p); live.add(p);
          if (p.state === 'sent') { fig.visible = false; continue; }
          fig.visible = true;
          fig.position.set(p.x / 10, 0, p.y / 10);
          fig.rotation.y = Math.atan2(p.fx, p.fy);
          this.pose(fig, p, dt, Math.hypot(p.vx, p.vy) / 10);
          fig.userData.aura.visible = T.horaH > 0;
          if (T.horaH > 0) fig.userData.aura.scale.setScalar(1 + Math.sin(t * 8) * 0.12);
          if (m.isHumanCtrl(p) && ci < 2) {
            const r = this.ctrlRings[ci], c = this.ctrlCones[ci]; ci++;
            r.visible = true; r.position.set(p.x / 10, 0.04, p.y / 10);
            c.visible = true; c.position.set(p.x / 10, 3.1 + Math.sin(t * 5) * 0.15, p.y / 10);
          }
        }
      }
      for (const [k, fig] of this.players) if (k !== '__ref' && !live.has(k)) { this.scene.remove(fig); this.players.delete(k); }
      // árbitro
      const r = m.ref;
      this.refFig.position.set(r.x / 10, 0, r.y / 10);
      const rs = Math.hypot(r.vx, r.vy);
      if (rs > 5) this.refFig.rotation.y = Math.atan2(r.vx, r.vy);
      this.pose(this.refFig, { state: 'ok', isGK: false, vy: 0 }, dt, rs / 10);
      // bola
      const bx = b.x / 10, bz = b.y / 10, by = b.z / 10 + 0.26;
      this.ball.position.set(bx, by, bz);
      const bsp = Math.hypot(b.vx, b.vy) / 10;
      if (bsp > 0.1) { const ax = new THREE.Vector3(b.vy, 0, -b.vx).normalize(); this.ball.rotateOnWorldAxis(ax, (bsp * dt) / 0.26); }
      this.ballShadow.position.set(bx, 0.03, bz);
      this.ballShadow.scale.setScalar(0.45 * U.clamp(1 - b.z / 120, 0.4, 1));
      // lance para decidir
      if (m.incident) {
        this.incRing.visible = true; this.incRing.position.set(m.incident.x / 10, 0.05, m.incident.y / 10);
        this.incRing.scale.setScalar(1 + Math.sin(t * 8) * 0.1);
      } else this.incRing.visible = false;
      this.updateCamera(m, dt);
      this.r.render(this.scene, this.cam);
    }
    updateCamera(m, dt) {
      const b = m.ball;
      let fx = b.x / 10, fz = b.y / 10;
      if (m.incident) { fx = m.incident.x / 10; fz = m.incident.y / 10; }
      else if (m.mode === 'arb') { fx = fx * 0.7 + (m.ref.x / 10) * 0.3; fz = fz * 0.7 + (m.ref.y / 10) * 0.3; }
      fx += (b.vx / 10) * 0.25;
      const asp = this.w / this.h;
      const dist = asp < 0.9 ? 74 : asp < 1.4 ? 52 : this.touch ? 40 : 44;
      const lx = U.clamp(fx, 8, FW - 8), lz = CY + (U.clamp(fz, 0, FH) - CY) * 0.55;
      const k = this.camInit ? Math.min(1, dt * 3) : 1;
      this.camInit = true;
      this.look.x += (lx - this.look.x) * k; this.look.z += (lz - this.look.z) * k; this.look.y = 0;
      const tx = this.look.x, ty = dist * 0.62, tz = this.look.z + dist * 0.8;
      this.camPos.x += (tx - this.camPos.x) * k; this.camPos.y += (ty - this.camPos.y) * k; this.camPos.z += (tz - this.camPos.z) * k;
      this.cam.position.copy(this.camPos);
      this.cam.lookAt(this.look.x, 0, this.look.z - 3);
    }
    // ponto do motor (x, y, z em 10 cm) -> pixel na tela
    project(x, y, z) {
      this.v.set(x / 10, z / 10, y / 10).project(this.cam);
      return { x: ((this.v.x + 1) / 2) * this.w, y: ((1 - this.v.y) / 2) * this.h, ok: this.v.z < 1 && Math.abs(this.v.x) < 1.2 && Math.abs(this.v.y) < 1.2 };
    }
  }
  CN.Renderer3D = Renderer3D;
})();
