// Renderização 3D (Three.js): estádio, jogadores animados e câmera de TV.
// O motor usa unidades de 10 cm (x ao longo do campo, y na largura, z altura);
// aqui 1 unidade = 1 metro: X = x/10, Z = y/10, Y = z/10.
(function () {
  const CN = globalThis.CN, U = CN.U, D = CN.D;
  const FW = D.FW / 10, FH = D.FH / 10, CY = FH / 2;
  const SKINS = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac', '#a0673a', '#6b4226'];
  const HAIR = ['#1b1b1b', '#3b2314', '#6b4423', '#1b1b1b', '#d4a017', '#1b1b1b', '#111111'];
  const BOOTS = ['#111111', '#111111', '#f4f6f7', '#e74c3c', '#f1c40f', '#1abc9c', '#2e86de', '#ff7f50'];
  const KIT_STYLES = ['liso', 'listras', 'faixa', 'diagonal', 'liso', 'meio'];
  // visual do jogador (editável no Editor de jogadores)
  const LOOK = {
    SKIN: ['#ffdbac', '#f1c27d', '#e0ac69', '#c68642', '#a0673a', '#8d5524', '#5c3a21'],
    HAIRC: ['#111111', '#3b2314', '#6b4423', '#a0522d', '#d4a017', '#e8d8a0', '#8a8a8a'],
    HAIRC_NAMES: ['Preto', 'Castanho-escuro', 'Castanho', 'Ruivo', 'Loiro', 'Platinado', 'Grisalho'],
    STYLES: ['Careca', 'Raspado', 'Curto', 'Topete', 'Black power', 'Comprido', 'Moicano'],
    BEARDS: ['Sem barba', 'Barba curta', 'Barba cheia'],
    HEIGHTS: [[0.94, 'Baixo'], [1, 'Médio'], [1.06, 'Alto']],
  };
  function hashKey(s) { let h = 7; s = String(s); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  // visual padrão (sorteado de forma fixa pela chave do jogador)
  LOOK.defaultFor = (key) => {
    const h = hashKey(key);
    return { skin: h % 7, hair: [2, 2, 4, 1, 3, 2, 1, 0, 5, 2][(h >> 5) % 10], hairColor: [0, 0, 0, 1, 1, 2, 0, 4][(h >> 9) % 8], beard: [0, 0, 0, 1, 1, 2][(h >> 13) % 6], h: 1 };
  };
  CN.Look = LOOK;

  // qualidade: resolução, sombras, densidade da torcida e textura do gramado
  const QUAL = {
    alto: { dpr: 2, shadow: 2048, crowd: 1, px: 20, rain: 1400 },
    medio: { dpr: 1.5, shadow: 1024, crowd: 0.55, px: 16, rain: 900 },
    baixo: { dpr: 1, shadow: 0, crowd: 0.3, px: 12, rain: 500 },
  };
  // horários e tempo: céu, sol e refletores
  const SKY = {
    dia: { top: '#2a6fc9', hor: '#cfe3f3', sunC: '#fff2da', sunI: 1.25, hemiS: '#dcecff', hemiG: '#506b3c', hemiI: 0.62, dir: [0.45, 1, 0.75], lamps: 0.12, sunA: 1, exp: 1.0 },
    tarde: { top: '#22427c', hor: '#f4a261', sunC: '#ffbf7a', sunI: 1.25, hemiS: '#ffd8b0', hemiG: '#3e5531', hemiI: 0.5, dir: [-1, 0.42, 0.55], lamps: 0.55, sunA: 1, exp: 1.02, dim: 0.85 },
    noite: { top: '#02050d', hor: '#16263f', sunC: '#eef3ff', sunI: 1.15, hemiS: '#a8bddf', hemiG: '#24361f', hemiI: 0.32, dir: [0.25, 1, 0.45], lamps: 1, sunA: 0, stars: true, exp: 1.1, dim: 0.38 },
    nublado: { top: '#59646f', hor: '#9aa4ad', sunC: '#e9eef4', sunI: 0.5, hemiS: '#e3e9ef', hemiG: '#4b5a46', hemiI: 0.9, dir: [0.3, 1, 0.6], lamps: 0.5, sunA: 0, exp: 1.0 },
    chuvaNoite: { top: '#05080e', hor: '#1d2633', sunC: '#e9eef8', sunI: 0.95, hemiS: '#9fb0c8', hemiG: '#23301f', hemiI: 0.38, dir: [0.25, 1, 0.45], lamps: 1, sunA: 0, exp: 1.05, dim: 0.42 },
  };
  const TOD_NAMES = { dia: 'Tarde de sol', tarde: 'Fim de tarde', noite: 'Noite', nublado: 'Céu fechado', chuvaNoite: 'Noite de chuva' };

  function hashStr(s) { let h = 7; s = String(s); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h); }
  function hexRGB(hex) { const c = new THREE.Color(); c.setStyle(hex); return c; }
  // cor em sRGB crua (para shaders próprios, que não convertem cores)
  function rawVec(hex) { const n = parseInt(hex.slice(1), 16); return new THREE.Vector3(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); }
  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const ch = (v) => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
    return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => ch(v).toString(16).padStart(2, '0')).join('');
  }
  function lum(hex) { const n = parseInt(hex.slice(1), 16); return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; }
  const UP = { x: 0, y: 1, z: 0 };

  class Renderer3D {
    constructor(cv, quality) {
      this.cv = cv; this.ok = false;
      if (!globalThis.THREE) return;
      try {
        this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
      } catch (e) { return; }
      if (!this.r || !this.r.getContext()) return;
      this.ok = true;
      if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;
      this.r.outputEncoding = THREE.sRGBEncoding;
      this.r.toneMapping = THREE.ACESFilmicToneMapping;
      this.r.toneMappingExposure = 1;
      this.r.shadowMap.type = THREE.PCFSoftShadowMap;
      this.aniso = Math.min(8, this.r.capabilities.getMaxAnisotropy());
      this.qName = QUAL[quality] ? quality : 'alto';
      this.q = QUAL[this.qName];
      this.scene = new THREE.Scene();
      this.scene.fog = new THREE.Fog('#cfe3f3', 160, 420);
      this.cam = new THREE.PerspectiveCamera(34, 1, 0.5, 900);
      this.look = new THREE.Vector3(FW / 2, 0, CY);
      this.camPos = new THREE.Vector3(FW / 2, 30, CY + 40);
      this.v = new THREE.Vector3();
      this.up = new THREE.Vector3(UP.x, UP.y, UP.z);
      this.geo = {};
      this.mats = {};
      this.disp = [];
      this.time = 0;
      this.crowdJ = 0;
      this.buildStatic();
      this.applyQuality();
      this.setSky('dia', false);
      this.resize();
    }
    resize() {
      if (!this.ok) return;
      const dpr = Math.min(window.devicePixelRatio || 1, this.q.dpr);
      this.w = window.innerWidth; this.h = window.innerHeight;
      this.r.setPixelRatio(dpr);
      this.r.setSize(this.w, this.h, false);
      this.cam.aspect = this.w / this.h;
      this.cam.updateProjectionMatrix();
    }
    setQuality(name) {
      if (!this.ok || !QUAL[name] || name === this.qName) return;
      const old = this.q;
      this.qName = name; this.q = QUAL[name];
      if (old.px !== this.q.px) this.buildPitchTex();
      if (old.crowd !== this.q.crowd) { this.buildCrowd(); if (this.m) this.paintCrowd(this.m); }
      if (old.rain !== this.q.rain) { const vis = this.rain.visible; this.buildRain(); this.rain.visible = vis; }
      this.applyQuality();
      this.resize();
    }
    applyQuality() {
      const on = this.q.shadow > 0;
      this.r.shadowMap.enabled = on;
      this.sun.castShadow = on;
      if (on) {
        this.sun.shadow.mapSize.set(this.q.shadow, this.q.shadow);
        if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
      }
      this.scene.traverse((o) => {
        if (!o.material) return;
        (Array.isArray(o.material) ? o.material : [o.material]).forEach((mm) => (mm.needsUpdate = true));
      });
      if (this.ballShadow) this.ballShadow.visible = !on;
    }
    canvasTex(w, h, draw, color) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      draw(c.getContext('2d'), w, h);
      const t = new THREE.CanvasTexture(c);
      t.anisotropy = this.aniso;
      if (color !== false) t.encoding = THREE.sRGBEncoding;
      return t;
    }
    // material padrão (cache por cor)
    mat(color, rough, kind) {
      const k = color + '|' + (rough || 0.8) + '|' + (kind || 's');
      if (!this.mats[k]) {
        this.mats[k] = kind === 'l' ? new THREE.MeshLambertMaterial({ color })
          : new THREE.MeshStandardMaterial({ color, roughness: rough || 0.8, metalness: 0 });
      }
      return this.mats[k];
    }
    glowTex() {
      if (!this._glow) this._glow = this.canvasTex(64, 64, (c, w) => {
        const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
        g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,250,230,0.55)'); g.addColorStop(1, 'rgba(255,240,200,0)');
        c.fillStyle = g; c.fillRect(0, 0, w, w);
      });
      return this._glow;
    }

    // ---------- céu e luz ----------
    buildSky() {
      const S = this.scene;
      this.skyU = { top: { value: new THREE.Vector3() }, hor: { value: new THREE.Vector3() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunC: { value: new THREE.Vector3(1, 1, 1) }, sunA: { value: 1 } };
      const sky = new THREE.Mesh(new THREE.SphereGeometry(700, 32, 16), new THREE.ShaderMaterial({
        uniforms: this.skyU,
        vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform vec3 top; uniform vec3 hor; uniform vec3 sunDir; uniform vec3 sunC; uniform float sunA; varying vec3 vD;
          void main(){
            vec3 d = normalize(vD);
            float h = clamp(d.y, 0.0, 1.0);
            vec3 c = mix(hor, top, pow(h, 0.5));
            if (d.y < 0.0) c = hor * 0.85;
            float s = max(dot(d, normalize(sunDir)), 0.0);
            c += sunC * (pow(s, 900.0) * 1.6 + pow(s, 10.0) * 0.28) * sunA;
            gl_FragColor = vec4(c, 1.0);
          }`,
        side: THREE.BackSide, depthWrite: false, fog: false,
      }));
      sky.renderOrder = -10;
      S.add(sky); this.sky = sky;
      // estrelas
      const n = 900, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, e = Math.asin(0.08 + Math.random() * 0.92);
        pos[i * 3] = Math.cos(a) * Math.cos(e) * 650; pos[i * 3 + 1] = Math.sin(e) * 650; pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 650;
      }
      const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, depthWrite: false }));
      this.stars.renderOrder = -9;
      sky.add(this.stars);
    }
    setSky(name, wet) {
      const E = SKY[name];
      this.tod = name; this.env = E;
      this.skyU.top.value.copy(rawVec(E.top)); this.skyU.hor.value.copy(rawVec(E.hor));
      this.skyU.sunC.value.copy(rawVec(E.sunC)); this.skyU.sunA.value = E.sunA;
      this.sunDir = new THREE.Vector3(...E.dir).normalize();
      this.skyU.sunDir.value.copy(this.sunDir);
      this.stars.visible = !!E.stars;
      this.scene.fog.color.set(E.hor);
      this.scene.fog.near = wet ? 80 : 170; this.scene.fog.far = wet ? 330 : 520;
      this.sun.color.set(E.sunC); this.sun.intensity = E.sunI;
      this.hemi.color.set(E.hemiS); this.hemi.groundColor.set(E.hemiG); this.hemi.intensity = E.hemiI;
      this.r.toneMappingExposure = E.exp;
      for (const g of this.glows) g.material.opacity = E.lamps;
      for (const l of this.lampPanels) l.material.color.set(E.lamps > 0.5 ? '#ffffff' : '#c9ccc0');
      this.boardMat.forEach((mm) => mm.color.setScalar(E.lamps > 0.5 ? 1.2 : 1));
      this.pitchMat.roughness = wet ? 0.5 : 0.95;
      this.roofLights.visible = E.lamps > 0.5;
      const dim = E.dim || 1;
      for (const mm of this.dimMats) { if (!mm.userData.base) mm.userData.base = mm.color.clone(); mm.color.copy(mm.userData.base).multiplyScalar(dim); }
      if (this.crowd) this.crowd.forEach((c) => c.material.color.setScalar(dim));
    }

    // ---------- estádio ----------
    buildStatic() {
      const S = this.scene;
      this.buildSky();
      this.hemi = new THREE.HemisphereLight('#ffffff', '#3a6b35', 0.6);
      S.add(this.hemi);
      this.sun = new THREE.DirectionalLight('#fff6e0', 1);
      const sc = this.sun.shadow.camera;
      sc.left = -42; sc.right = 42; sc.top = 42; sc.bottom = -42; sc.near = 5; sc.far = 320;
      this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03;
      S.add(this.sun); S.add(this.sun.target);
      // gramado
      this.pitchMat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
      this.grassDetail(this.pitchMat, FW / 1.7, FH / 1.7);
      this.buildPitchTex();
      const pitch = new THREE.Mesh(new THREE.PlaneGeometry(FW, FH), this.pitchMat);
      pitch.rotation.x = -Math.PI / 2; pitch.position.set(FW / 2, 0, CY); pitch.receiveShadow = true;
      S.add(pitch);
      // entorno: grama e chão fora do estádio
      const AW = FW + 15, AH = FH + 12;
      const apronMat = new THREE.MeshStandardMaterial({ roughness: 0.95, map: this.canvasTex(8, 8, (c) => { c.fillStyle = '#3a843a'; c.fillRect(0, 0, 8, 8); }) });
      this.grassDetail(apronMat, AW / 1.7, AH / 1.7);
      const apron = new THREE.Mesh(new THREE.PlaneGeometry(AW, AH), apronMat);
      apron.rotation.x = -Math.PI / 2; apron.position.set(FW / 2, -0.02, CY); apron.receiveShadow = true;
      S.add(apron);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), this.mat('#545a5f', 1, 'l'));
      floor.rotation.x = -Math.PI / 2; floor.position.set(FW / 2, -0.06, CY);
      S.add(floor);
      this.buildGoals();
      this.buildBoards();
      this.buildStands();
      this.buildCrowd();
      this.buildLights();
      this.buildExtras();
      this.buildRain();
    }
    // textura fina de grama aplicada por cima do mapa (sem precisar de textura gigante)
    grassDetail(mat, rx, ry) {
      if (!this._detail) {
        const N = 256;
        const blades = document.createElement('canvas'); blades.width = blades.height = N;
        const b = blades.getContext('2d');
        b.fillStyle = '#808080'; b.fillRect(0, 0, N, N);
        for (let i = 0; i < 5200; i++) {
          const x = Math.random() * N, y = Math.random() * N, l = 2 + Math.random() * 4, v = Math.random();
          b.strokeStyle = v < 0.5 ? `rgba(30,30,30,${0.18 + Math.random() * 0.25})` : `rgba(235,235,235,${0.12 + Math.random() * 0.22})`;
          b.lineWidth = 1; b.beginPath(); b.moveTo(x, y); b.lineTo(x + (Math.random() - 0.5) * 1.5, y - l); b.stroke();
        }
        const blot = document.createElement('canvas'); blot.width = blot.height = N;
        const g = blot.getContext('2d');
        g.fillStyle = '#808080'; g.fillRect(0, 0, N, N);
        for (let i = 0; i < 70; i++) {
          const x = Math.random() * N, y = Math.random() * N, r = 10 + Math.random() * 40, v = Math.random() < 0.5 ? 60 : 200;
          for (const [ox, oy] of [[0, 0], [N, 0], [-N, 0], [0, N], [0, -N]]) {
            const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
            gr.addColorStop(0, `rgba(${v},${v},${v},0.35)`); gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
            g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
          }
        }
        const A = b.getImageData(0, 0, N, N), B = g.getImageData(0, 0, N, N);
        for (let i = 0; i < A.data.length; i += 4) A.data[i + 1] = B.data[i];
        b.putImageData(A, 0, 0);
        const t = new THREE.CanvasTexture(blades);
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = this.aniso;
        this._detail = t;
      }
      const det = this._detail;
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.detailMap = { value: det };
        sh.fragmentShader = 'uniform sampler2D detailMap;\n' + sh.fragmentShader.replace('#include <map_fragment>',
          `#include <map_fragment>
          vec2 dUv = vUv * vec2(${rx.toFixed(2)}, ${ry.toFixed(2)});
          float dg = texture2D(detailMap, dUv).r;
          float dl = texture2D(detailMap, dUv * 0.09).g;
          diffuseColor.rgb *= (0.8 + dg * 0.42) * (0.9 + dl * 0.2);`);
      };
      mat.customProgramCacheKey = () => 'grass' + rx.toFixed(1);
    }
    buildPitchTex() {
      const PX = this.q.px;
      if (this.pitchMat.map) this.pitchMat.map.dispose();
      const tex = this.canvasTex(FW * PX, FH * PX, (c, w, h) => {
        const n = 18;
        for (let i = 0; i < n; i++) { c.fillStyle = i % 2 ? '#3f8e3b' : '#4b9c45'; c.fillRect((i * w) / n, 0, w / n + 1, h); }
        // listras transversais bem suaves (corte cruzado)
        for (let j = 0; j < 10; j++) if (j % 2) { c.fillStyle = 'rgba(255,255,255,0.025)'; c.fillRect(0, (j * h) / 10, w, h / 10 + 1); }
        const s = PX / 10; // unidades do motor -> pixels
        // desgaste na pequena área, no ponto do pênalti e no meio
        const wear = (x, y, r, a) => {
          const g = c.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, `rgba(150,135,85,${a})`); g.addColorStop(1, 'rgba(150,135,85,0)');
          c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
        };
        for (const x0 of [0, w]) { wear(x0, h / 2, 6 * PX, 0.32); wear(Math.abs(x0 - D.PEN_SPOT * s), h / 2, 1.6 * PX, 0.4); }
        wear(w / 2, h / 2, 2.5 * PX, 0.18);
        c.strokeStyle = 'rgba(248,250,246,0.94)'; c.lineWidth = 0.12 * PX; c.fillStyle = 'rgba(248,250,246,0.94)';
        const L = 0.08 * PX;
        c.strokeRect(L, L, w - 2 * L, h - 2 * L);
        c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke();
        c.beginPath(); c.arc(w / 2, h / 2, D.CIRCLE * s, 0, Math.PI * 2); c.stroke();
        c.beginPath(); c.arc(w / 2, h / 2, 0.22 * PX, 0, Math.PI * 2); c.fill();
        for (const side of [0, 1]) {
          const x0 = side ? w : 0, dir = side ? -1 : 1;
          c.strokeRect(side ? w - D.BOX_D * s : L, h / 2 - D.BOX_HALF * s, D.BOX_D * s - L, D.BOX_HALF * 2 * s);
          c.strokeRect(side ? w - D.SMALL_D * s : L, h / 2 - D.SMALL_HALF * s, D.SMALL_D * s - L, D.SMALL_HALF * 2 * s);
          c.beginPath(); c.arc(x0 + dir * D.PEN_SPOT * s, h / 2, 0.2 * PX, 0, Math.PI * 2); c.fill();
          c.beginPath();
          if (!side) c.arc(D.PEN_SPOT * s, h / 2, D.CIRCLE * s, -0.927, 0.927); else c.arc(w - D.PEN_SPOT * s, h / 2, D.CIRCLE * s, Math.PI - 0.927, Math.PI + 0.927);
          c.stroke();
          for (const y0 of [0, h]) { c.beginPath(); c.arc(x0, y0, 1 * PX, 0, Math.PI * 2); c.stroke(); }
        }
      });
      this.pitchMat.map = tex;
      this.pitchMat.needsUpdate = true;
    }
    buildGoals() {
      const S = this.scene;
      const postM = this.mat('#ffffff', 0.35);
      const gh = D.GOAL_HALF / 10, gz = D.GOAL_H / 10, depth = 2.2;
      const netTex = this.canvasTex(128, 128, (c, w, h) => {
        c.strokeStyle = 'rgba(255,255,255,1)'; c.lineWidth = 2.2;
        for (let i = 0; i <= w; i += 16) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); }
      });
      netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
      const netMat = (rx, ry) => {
        const t = netTex.clone(); t.repeat.set(rx, ry);
        return new THREE.MeshLambertMaterial({ map: t, transparent: true, alphaTest: 0.25, opacity: 0.85, side: THREE.DoubleSide, color: '#f4f4f4' });
      };
      const postG = new THREE.CylinderGeometry(0.06, 0.06, gz, 12);
      const barG = new THREE.CylinderGeometry(0.06, 0.06, gh * 2 + 0.12, 12);
      const supG = new THREE.CylinderGeometry(0.025, 0.025, 1, 6);
      this.nets = [];
      for (const side of [0, 1]) {
        const x = side ? FW : 0, dir = side ? 1 : -1;
        const g = new THREE.Group();
        for (const zz of [CY - gh, CY + gh]) { const p = new THREE.Mesh(postG, postM); p.position.set(x, gz / 2, zz); p.castShadow = true; g.add(p); }
        const bar = new THREE.Mesh(barG, postM); bar.rotation.x = Math.PI / 2; bar.position.set(x, gz, CY); bar.castShadow = true; g.add(bar);
        // hastes de trás
        for (const zz of [CY - gh, CY + gh]) {
          const sp = new THREE.Mesh(supG, this.mat('#cfd3d6', 0.5)); sp.scale.y = Math.hypot(depth, gz);
          sp.position.set(x + (dir * depth) / 2, gz / 2, zz); sp.rotation.z = dir * Math.atan2(depth, gz); g.add(sp);
        }
        // rede: fundo (com malha para balançar), laterais e teto
        const backG = new THREE.PlaneGeometry(gh * 2, gz, 24, 8);
        const back = new THREE.Mesh(backG, netMat((gh * 2) / 0.6, gz / 0.6));
        back.rotation.y = Math.PI / 2; back.position.set(x + dir * depth, gz / 2, CY); g.add(back);
        this.nets.push({ mesh: back, base: backG.attributes.position.array.slice(), dir, hit: null });
        for (const zz of [CY - gh, CY + gh]) {
          const sd = new THREE.Mesh(new THREE.PlaneGeometry(depth, gz), netMat(depth / 0.6, gz / 0.6));
          sd.position.set(x + (dir * depth) / 2, gz / 2, zz); g.add(sd);
        }
        const top = new THREE.Mesh(new THREE.PlaneGeometry(depth, gh * 2), netMat(depth / 0.6, (gh * 2) / 0.6));
        top.rotation.x = -Math.PI / 2; top.position.set(x + (dir * depth) / 2, gz, CY); g.add(top);
        S.add(g);
      }
    }
    // placas de LED que trocam de anúncio
    buildBoards() {
      const ads = [['CAPA NA HORA', '#c0392b', '#ffffff'], ['FUTEBOL RAIZ', '#1f4e9c', '#f4d03f'], ['HORA H ⚡', '#111111', '#f39c12'], ['VÁRZEA FC', '#145a32', '#ffffff'],
        ['BOLA NA REDE', '#6c3483', '#ffffff'], ['PASTEL DO ZÉ', '#f1c40f', '#7b241c'], ['CHUTEIRA VELOZ', '#0b0b0b', '#2ecc71'], ['RÁDIO GERAL AM', '#e67e22', '#111111']];
      const SW = 384, SH = 36;
      const tex = this.canvasTex(SW * ads.length, SH, (c) => {
        ads.forEach(([t, bg, fg], i) => {
          c.fillStyle = bg; c.fillRect(i * SW, 0, SW, SH);
          c.fillStyle = fg; c.font = 'bold 26px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText(t, i * SW + SW / 2, SH / 2 + 1);
        });
      });
      this.nAds = ads.length;
      this.boardMat = []; this.boardTex = [];
      const geo = new THREE.BoxGeometry(10, 0.9, 0.12);
      const dark = this.mat('#1c1f22', 0.7);
      let k = 0;
      const put = (x, z, ry) => {
        const t = tex.clone(); t.repeat.set(1 / ads.length, 1); t.userData = { slot: k % ads.length };
        t.offset.x = t.userData.slot / ads.length;
        const face = new THREE.MeshBasicMaterial({ map: t });
        this.boardMat.push(face); this.boardTex.push(t);
        const b = new THREE.Mesh(geo, [dark, dark, dark, dark, face, dark]);
        b.position.set(x, 0.45, z); b.rotation.y = ry; b.castShadow = true;
        this.scene.add(b); k++;
      };
      // a face com o anúncio (+z) sempre virada para o campo
      for (let x = 5.5; x < FW; x += 10.4) {
        put(x, FH + 4, Math.PI);
        if (Math.abs(x - FW / 2) > 13) put(x, -4, 0);
      }
      for (const x of [-4.5, FW + 4.5]) for (let z = 5; z < FH; z += 10.4) put(x, z, x < 0 ? Math.PI / 2 : -Math.PI / 2);
    }
    // arquibancada em dois anéis (degraus extrudados), camarotes e cobertura
    buildStands() {
      const d = 0.8;
      const sh = new THREE.Shape();
      sh.moveTo(0, 0); sh.lineTo(0, 1.3);
      let u = 0, v = 1.3;
      const rows = [];
      for (let i = 0; i < 12; i++) { rows.push([u + d * 0.5, v]); sh.lineTo(u + d, v); u += d; v += 0.42; sh.lineTo(u, v); }
      // corredor e camarotes
      sh.lineTo(u + 1.2, v); u += 1.2; v += 3.2; sh.lineTo(u, v);
      this.boxBand = { u0: u, v0: v - 3.2 };
      for (let i = 0; i < 12; i++) { rows.push([u + d * 0.5, v]); sh.lineTo(u + d, v); u += d; v += 0.55; sh.lineTo(u, v); }
      sh.lineTo(u + 0.4, v + 1.2); sh.lineTo(u + 0.4, 0); sh.lineTo(0, 0);
      this.standRows = rows; this.standDepth = u + 0.4; this.standTop = v + 1.2;
      const concrete = this.mat('#8a9097', 0.95, 'l');
      const shell = this.mat('#5b6470', 0.9, 'l');
      const glass = new THREE.MeshStandardMaterial({ color: '#1d2b3a', roughness: 0.2, metalness: 0.3, emissive: '#2a3646' });
      const roofM = this.mat('#dfe3e6', 0.8, 'l');
      this.dimMats = [concrete, shell, roofM];
      this.stands = [];
      const E = 7, Z0 = 6.5;
      const make = (len, x, z, ry, roof) => {
        const g = new THREE.Group();
        const geo = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false });
        geo.translate(0, 0, -len / 2); geo.rotateY(Math.PI / 2);
        g.add(new THREE.Mesh(geo, [shell, concrete]));
        // faixa dos camarotes (vidro)
        const band = new THREE.Mesh(new THREE.PlaneGeometry(len, 2.6), glass);
        band.position.set(0, this.boxBand.v0 + 1.55, -this.boxBand.u0 + 0.02); g.add(band);
        if (roof) {
          const rg = new THREE.Mesh(new THREE.BoxGeometry(len, 0.5, 15), roofM);
          rg.position.set(0, this.standTop + 5, -this.standDepth + 6.5); rg.rotation.x = -0.08; g.add(rg);
          for (let px = -len / 2 + 4; px < len / 2; px += 16) {
            const col = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, this.standTop + 5, 8), shell);
            col.position.set(px, (this.standTop + 5) / 2, -this.standDepth - 0.2); g.add(col);
          }
        }
        g.position.set(x, 0, z); g.rotation.y = ry;
        this.scene.add(g);
        this.stands.push({ g, len, x, z, ry });
      };
      const LL = FW + 2 * (E + this.standDepth);
      make(LL, FW / 2, -Z0, 0, true);
      make(LL, FW / 2, FH + Z0, Math.PI, true);
      make(FH + 2 * Z0, -E, CY, Math.PI / 2, false);
      make(FH + 2 * Z0, FW + E, CY, -Math.PI / 2, false);
      // luzes sob a cobertura (acesas à noite)
      this.roofLights = new THREE.Group();
      const lm = new THREE.MeshBasicMaterial({ color: '#fff6d8' });
      const lg = new THREE.BoxGeometry(LL * 0.9, 0.15, 0.4);
      for (const s of [-1, 1]) {
        const l = new THREE.Mesh(lg, lm);
        l.position.set(FW / 2, this.standTop + 4.6, s < 0 ? -Z0 - 2 : FH + Z0 + 2);
        this.roofLights.add(l);
      }
      this.scene.add(this.roofLights);
    }
    // torcida: milhares de torcedores instanciados que pulam no gol
    buildCrowd() {
      if (this.crowd) this.crowd.forEach((c) => { this.scene.remove(c); c.dispose(); });
      const dens = this.q.crowd, sp = 0.62 / Math.sqrt(dens), spR = dens < 0.5 ? 2 : 1;
      const spots = [];
      for (const st of this.stands) {
        const long = st.ry === 0 || Math.abs(st.ry) === Math.PI;
        const limit = long ? FW / 2 + 7.5 : FH / 2 + 4;
        const c = Math.cos(st.ry), s = Math.sin(st.ry);
        this.standRows.forEach(([u, v], ri) => {
          if (ri % spR) return;
          for (let a = -limit; a <= limit; a += sp) {
            if (Math.random() < 0.1) continue;
            // local: eixo X ao longo da arquibancada, -Z para trás
            const lx = a + (Math.random() - 0.5) * 0.15, lz = -u;
            spots.push({ x: st.x + lx * c + lz * s, y: v, z: st.z - lx * s + lz * c, ry: st.ry, end: !long });
          }
        });
      }
      this.crowdSpots = spots;
      const bodyG = new THREE.BoxGeometry(0.44, 0.62, 0.3); bodyG.translate(0, 0.31, 0);
      const headG = new THREE.BoxGeometry(0.22, 0.24, 0.22); headG.translate(0, 0.76, 0);
      this.crowdU = this.crowdU || { uT: { value: 0 }, uJ: { value: 0 } };
      const mk = (geo) => {
        const mm = new THREE.MeshLambertMaterial({ color: '#ffffff' });
        mm.onBeforeCompile = (sh) => {
          sh.uniforms.uT = this.crowdU.uT; sh.uniforms.uJ = this.crowdU.uJ;
          sh.vertexShader = 'uniform float uT; uniform float uJ;\n' + sh.vertexShader.replace('#include <begin_vertex>',
            `#include <begin_vertex>
            #ifdef USE_INSTANCING
              float ph = instanceMatrix[3].x * 1.73 + instanceMatrix[3].z * 2.31;
              float hop = max(0.0, sin(uT * 9.0 + ph * 3.0));
              transformed.y += uJ * hop * 0.45 + 0.025 * sin(uT * 2.1 + ph);
            #endif`);
        };
        mm.customProgramCacheKey = () => 'crowd';
        const im = new THREE.InstancedMesh(geo, mm, spots.length);
        im.frustumCulled = false;
        const o = new THREE.Object3D();
        spots.forEach((p, i) => { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
        im.instanceMatrix.needsUpdate = true;
        this.scene.add(im);
        return im;
      };
      this.crowd = [mk(bodyG), mk(headG)];
      if (this.env) this.crowd.forEach((c) => c.material.color.setScalar(this.env.dim || 1));
      this.paintCrowd(null);
    }
    paintCrowd(m) {
      if (!this.crowd) return;
      const [body, head] = this.crowd;
      const c = new THREE.Color();
      const home = m ? m.teams[0].kit : { shirt: '#c0392b', trim: '#ffffff' };
      const away = m ? m.teams[1].kit : { shirt: '#1f4e9c', trim: '#ffffff' };
      const misc = ['#2c3e50', '#ecf0f1', '#7f8c8d', '#34495e', '#95a5a6', '#d35400', '#16a085', '#1b1b1b'];
      this.crowdSpots.forEach((p, i) => {
        // visitantes concentrados atrás do gol da direita
        const awayZone = p.end && p.x > FW / 2;
        const r = Math.random();
        let col;
        if (awayZone) col = r < 0.7 ? away.shirt : r < 0.8 ? away.trim : misc[((r * 97) | 0) % misc.length];
        else col = r < 0.62 ? home.shirt : r < 0.72 ? home.trim : r < 0.77 ? away.shirt : misc[((r * 97) | 0) % misc.length];
        c.set(col); c.multiplyScalar(0.8 + Math.random() * 0.3);
        body.setColorAt(i, c);
        c.set(SKINS[(Math.random() * SKINS.length) | 0]);
        head.setColorAt(i, c);
      });
      body.instanceColor.needsUpdate = true; head.instanceColor.needsUpdate = true;
    }
    buildLights() {
      this.glows = []; this.lampPanels = [];
      const pole = new THREE.CylinderGeometry(0.5, 0.9, 46, 8);
      const panelTex = this.canvasTex(128, 80, (c, w, h) => {
        c.fillStyle = '#2b2f33'; c.fillRect(0, 0, w, h);
        for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) {
          const g = c.createRadialGradient(10 + x * 21, 10 + y * 20, 0, 10 + x * 21, 10 + y * 20, 9);
          g.addColorStop(0, '#ffffff'); g.addColorStop(0.6, '#fff4cf'); g.addColorStop(1, '#8a8a7a');
          c.fillStyle = g; c.beginPath(); c.arc(10 + x * 21, 10 + y * 20, 8, 0, Math.PI * 2); c.fill();
        }
      });
      const dx = 7 + this.standDepth + 4, dz = 6.5 + this.standDepth + 4;
      for (const x of [-dx, FW + dx]) for (const z of [-dz, FH + dz]) {
        const p = new THREE.Mesh(pole, this.mat('#7f8a93', 0.6, 'l')); p.position.set(x, 23, z); this.scene.add(p);
        const head = new THREE.Group(); head.position.set(x, 47, z);
        const pm = new THREE.MeshBasicMaterial({ map: panelTex, color: '#ffffff' });
        this.lampPanels.push({ material: pm });
        head.add(new THREE.Mesh(new THREE.PlaneGeometry(9, 5.6), pm));
        const frame = new THREE.Mesh(new THREE.BoxGeometry(9.4, 6, 0.6), this.mat('#3a4046', 0.7, 'l')); frame.position.z = -0.35; head.add(frame);
        head.lookAt(FW / 2, 0, CY);
        this.scene.add(head);
        const gl = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex(), color: '#fff3d6', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
        gl.scale.set(30, 30, 1); gl.position.set(x, 47, z);
        gl.position.addScaledVector(new THREE.Vector3(FW / 2 - x, -47, CY - z).normalize(), 1.5);
        this.scene.add(gl); this.glows.push(gl);
      }
    }
    // bandeirinhas, bancos de reservas e telão
    buildExtras() {
      const S = this.scene;
      this.flags = [];
      const flagG = new THREE.BufferGeometry();
      flagG.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.55, -0.18, 0, 0, -0.38, 0], 3));
      flagG.computeVertexNormals();
      for (const x of [0, FW]) for (const z of [0, FH]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.6, 6), this.mat('#f4f4f4', 0.5)); p.position.set(x, 0.8, z); p.castShadow = true; S.add(p);
        const f = new THREE.Mesh(flagG, new THREE.MeshStandardMaterial({ color: '#f1c40f', side: THREE.DoubleSide, roughness: 0.8 }));
        f.position.set(x, 1.6, z); S.add(f); this.flags.push(f);
      }
      // bancos de reservas do lado de lá (casco de acrílico aberto para o campo)
      const plex = new THREE.MeshStandardMaterial({ color: '#cfe8ff', transparent: true, opacity: 0.35, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false });
      for (const s of [-1, 1]) {
        const g = new THREE.Group();
        const shell = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 7, 18, 1, true, Math.PI / 4, (Math.PI * 3) / 4), plex);
        shell.rotation.z = Math.PI / 2; g.add(shell);
        const bench = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.45, 0.6), this.mat('#2f3a45', 0.7)); bench.position.set(0, 0.23, -0.7); g.add(bench);
        const floor = new THREE.Mesh(new THREE.BoxGeometry(7, 0.1, 2.2), this.mat('#6b7178', 0.9)); floor.position.y = 0.05; g.add(floor);
        g.position.set(FW / 2 + s * 7.5, 0, -5.2); S.add(g);
      }
      // telão atrás do gol da esquerda
      this.scoreKey = '';
      this.scoreCv = document.createElement('canvas'); this.scoreCv.width = 512; this.scoreCv.height = 192;
      this.scoreTex = new THREE.CanvasTexture(this.scoreCv); this.scoreTex.encoding = THREE.sRGBEncoding; this.scoreTex.anisotropy = this.aniso;
      const scr = new THREE.Group();
      scr.add(new THREE.Mesh(new THREE.BoxGeometry(18, 7.6, 1), this.mat('#20252a', 0.7, 'l')));
      const face = new THREE.Mesh(new THREE.PlaneGeometry(17, 6.4), new THREE.MeshBasicMaterial({ map: this.scoreTex }));
      face.position.z = 0.52; scr.add(face);
      const legs = new THREE.Mesh(new THREE.BoxGeometry(14, this.standTop, 0.6), this.mat('#454c53', 0.9, 'l'));
      legs.position.set(0, -this.standTop / 2 - 3.6, -0.3); scr.add(legs);
      scr.position.set(-7 - this.standDepth - 1, this.standTop + 4, CY); scr.rotation.y = Math.PI / 2;
      S.add(scr);
      this.drawScore(null);
    }
    drawScore(m) {
      const key = m ? m.teams[0].club.short + m.teams[0].score + m.teams[1].club.short + m.teams[1].score + m.clockText() + m.state : '-';
      if (key === this.scoreKey) return;
      this.scoreKey = key;
      const c = this.scoreCv.getContext('2d'), w = 512, h = 192;
      c.fillStyle = '#05070a'; c.fillRect(0, 0, w, h);
      c.textAlign = 'center'; c.textBaseline = 'middle';
      if (!m) { c.fillStyle = '#f5b041'; c.font = 'bold 64px sans-serif'; c.fillText('CAPA NA HORA', w / 2, h / 2); }
      else if (m.state === 'goal') { c.fillStyle = '#f5b041'; c.font = 'bold 96px sans-serif'; c.fillText('GOOOL!', w / 2, h / 2 + 4); }
      else {
        const [A, B] = m.teams;
        c.fillStyle = A.kit.shirt; c.fillRect(20, 30, 14, 80); c.fillStyle = B.kit.shirt; c.fillRect(w - 34, 30, 14, 80);
        c.fillStyle = '#ffffff'; c.font = 'bold 54px sans-serif';
        c.fillText(A.club.short, 110, 72); c.fillText(B.club.short, w - 110, 72);
        c.fillStyle = '#f9e79f'; c.font = 'bold 72px sans-serif'; c.fillText(A.score + ' – ' + B.score, w / 2, 72);
        c.fillStyle = '#9fd8ff'; c.font = 'bold 40px sans-serif'; c.fillText(m.clockText(), w / 2, 150);
      }
      // efeito de LED
      c.fillStyle = 'rgba(0,0,0,0.22)';
      for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1);
      this.scoreTex.needsUpdate = true;
    }
    buildRain() {
      if (this.rain) { this.scene.remove(this.rain); this.rain.geometry.dispose(); }
      const n = this.q.rain;
      this.rainP = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { this.rainP[i * 3] = (Math.random() - 0.5) * 70; this.rainP[i * 3 + 1] = Math.random() * 30; this.rainP[i * 3 + 2] = (Math.random() - 0.5) * 50; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
      this.rain = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#d6e2ee', transparent: true, opacity: 0.38, depthWrite: false }));
      this.rain.frustumCulled = false; this.rain.visible = false;
      this.scene.add(this.rain);
    }
    updateRain(dt, wind) {
      const n = this.q.rain, P = this.rainP, a = this.rain.geometry.attributes.position.array;
      const cx = this.look.x, cz = this.look.z + 6;
      const wx = wind ? wind.x * 0.1 : 0, wz = wind ? wind.y * 0.1 : 0;
      for (let i = 0; i < n; i++) {
        const j = i * 3;
        P[j + 1] -= dt * 26; P[j] += wx * dt; P[j + 2] += wz * dt;
        if (P[j + 1] < 0) { P[j + 1] += 30; P[j] = (Math.random() - 0.5) * 70; P[j + 2] = (Math.random() - 0.5) * 50; }
        const x = cx + P[j], y = P[j + 1], z = cz + P[j + 2];
        a[i * 6] = x; a[i * 6 + 1] = y; a[i * 6 + 2] = z;
        a[i * 6 + 3] = x - wx * 0.03; a[i * 6 + 4] = y + 0.7; a[i * 6 + 5] = z - wz * 0.03;
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }

    // ---------- jogadores ----------
    sharedGeo() {
      if (this.geo.torso) return this.geo;
      const G = this.geo;
      G.torso = new THREE.CylinderGeometry(0.2, 0.165, 0.56, 16, 1); G.torso.scale(1, 1, 0.62);
      G.shoulder = new THREE.SphereGeometry(0.075, 10, 8);
      G.shorts = new THREE.CylinderGeometry(0.172, 0.195, 0.27, 14, 1); G.shorts.scale(1, 1, 0.74);
      G.thigh = new THREE.CapsuleGeometry(0.078, 0.3, 4, 10); G.thigh.translate(0, -0.22, 0);
      G.shin = new THREE.CapsuleGeometry(0.062, 0.32, 4, 10); G.shin.translate(0, -0.22, 0);
      G.boot = new THREE.BoxGeometry(0.11, 0.08, 0.27); G.boot.translate(0, -0.44, 0.05);
      G.upper = new THREE.CapsuleGeometry(0.06, 0.17, 4, 8); G.upper.translate(0, -0.13, 0);
      G.fore = new THREE.CapsuleGeometry(0.05, 0.18, 4, 8); G.fore.translate(0, -0.13, 0);
      G.hand = new THREE.SphereGeometry(0.058, 8, 6); G.hand.translate(0, -0.27, 0);
      G.neck = new THREE.CylinderGeometry(0.058, 0.065, 0.12, 10);
      G.head = new THREE.SphereGeometry(0.122, 16, 12); G.head.scale(0.92, 1.08, 1);
      // cabelos na ordem de LOOK.STYLES (0 = careca)
      const short = new THREE.SphereGeometry(0.13, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.48); short.scale(0.95, 1.05, 1.05);
      const quiff = new THREE.SphereGeometry(0.075, 12, 8); quiff.scale(1.25, 0.6, 1); quiff.translate(0, 0.115, 0.045);
      const longBack = new THREE.BoxGeometry(0.22, 0.2, 0.07); longBack.translate(0, -0.06, -0.11);
      const mohawk = new THREE.BoxGeometry(0.045, 0.07, 0.25); mohawk.translate(0, 0.125, -0.01);
      const shaved = new THREE.SphereGeometry(0.127, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.38); shaved.scale(0.93, 1.09, 1.03);
      G.hair = [
        null,
        [shaved], // raspado
        [short], // curto
        [short, quiff], // topete
        [new THREE.SphereGeometry(0.168, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62)], // black power
        [short, longBack], // comprido
        [mohawk], // moicano
      ];
      // barba: só queixo (curta) ou bochechas + queixo (cheia), sem cobrir olhos e nariz
      G.beard = [null,
        new THREE.SphereGeometry(0.127, 14, 6, Math.PI / 2 - 0.8, 1.6, Math.PI * 0.7, Math.PI * 0.24),
        new THREE.SphereGeometry(0.128, 16, 8, Math.PI / 2 - 1.3, 2.6, Math.PI * 0.62, Math.PI * 0.33)];
      G.beard[1].scale(0.93, 1.08, 1.02); G.beard[2].scale(0.95, 1.09, 1.04);
      // olhos: duas esferas pequenas numa geometria só (1 draw call)
      const eye = new THREE.SphereGeometry(0.017, 8, 6).toNonIndexed();
      const ep = eye.attributes.position.array, en = eye.attributes.normal.array;
      const pos = new Float32Array(ep.length * 2), nor = new Float32Array(en.length * 2);
      for (let k = 0; k < 2; k++) for (let i = 0; i < ep.length; i += 3) {
        const j = k * ep.length + i;
        pos[j] = ep[i] + (k ? 0.042 : -0.042); pos[j + 1] = ep[i + 1] + 0.018; pos[j + 2] = ep[i + 2] * 0.6 + 0.108;
        nor[j] = en[i]; nor[j + 1] = en[i + 1]; nor[j + 2] = en[i + 2];
      }
      G.eyes = new THREE.BufferGeometry();
      G.eyes.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      G.eyes.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      G.collar = new THREE.TorusGeometry(0.068, 0.018, 6, 14); G.collar.rotateX(Math.PI / 2);
      G.num = new THREE.PlaneGeometry(0.27, 0.33);
      G.shadow = new THREE.CircleGeometry(0.45, 18);
      G.ring = new THREE.RingGeometry(0.7, 0.9, 32);
      G.aura = new THREE.RingGeometry(0.5, 0.85, 28);
      G.cone = new THREE.ConeGeometry(0.2, 0.4, 12);
      G.ball = new THREE.SphereGeometry(0.22, 24, 16);
      const sh = this.canvasTex(64, 64, (c, w) => {
        const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
        g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; c.fillRect(0, 0, w, w);
      });
      this.shadowMat = new THREE.MeshBasicMaterial({ map: sh, transparent: true, depthWrite: false, opacity: 0.55 });
      return G;
    }
    // uniforme com padrão (liso, listrado, faixa, diagonal, meio a meio)
    kitTex(shirt, trim, style) {
      const t = this.canvasTex(256, 128, (c, w, h) => {
        c.fillStyle = shirt; c.fillRect(0, 0, w, h);
        c.fillStyle = trim;
        if (style === 'listras') for (let i = 0; i < 12; i += 2) c.fillRect((i * w) / 12, 0, w / 12, h);
        else if (style === 'faixa') c.fillRect(0, h * 0.3, w, h * 0.18);
        else if (style === 'aros') for (let i = 1; i < 8; i += 2) c.fillRect(0, (i * h) / 8, w, h / 8);
        else if (style === 'diagonal') {
          c.beginPath(); c.moveTo(w * 0.72, 0); c.lineTo(w * 0.86, 0); c.lineTo(w * 1.18, h); c.lineTo(w * 1.04, h); c.fill();
          c.beginPath(); c.moveTo(-w * 0.28, 0); c.lineTo(-w * 0.14, 0); c.lineTo(w * 0.18, h); c.lineTo(w * 0.04, h); c.fill();
        } else if (style === 'meio') c.fillRect(0, 0, w / 2, h);
        // gola e barra
        c.fillStyle = trim; c.fillRect(0, 0, w, 5);
        c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(0, h - 6, w, 6);
      });
      this.disp.push(t);
      return new THREE.MeshStandardMaterial({ map: t, roughness: 0.78 });
    }
    numberTex(n, name, fg, outline) {
      const t = this.canvasTex(128, 160, (c, w) => {
        c.textAlign = 'center'; c.textBaseline = 'middle';
        if (name) {
          c.font = 'bold 19px sans-serif';
          c.lineWidth = 4; c.strokeStyle = outline; c.strokeText(name, w / 2, 18);
          c.fillStyle = fg; c.fillText(name, w / 2, 18);
        }
        c.font = 'bold 96px sans-serif';
        c.lineWidth = 7; c.strokeStyle = outline; c.strokeText(String(n), w / 2, 96);
        c.fillStyle = fg; c.fillText(String(n), w / 2, 96);
      });
      this.disp.push(t);
      return new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    }
    // o: { kit (material do tronco), sleeve, trim, shorts, socks, thigh, skin, hair, hairStyle, boots, num, name, numFg, numOutline, gloves, longSleeve }
    makeFigure(o) {
      const G = this.sharedGeo();
      const fig = new THREE.Group();
      const body = new THREE.Group(); fig.add(body);
      const skinM = this.mat(o.skin, 0.7), trimM = this.mat(o.trim, 0.7);
      const add = (geo, m, x, y, z, parent) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; (parent || body).add(me); return me; };
      add(G.torso, o.kit, 0, 1.27, 0);
      add(G.collar, trimM, 0, 1.55, 0);
      add(G.shorts, this.mat(o.shorts, 0.8), 0, 0.89, 0);
      add(G.neck, skinM, 0, 1.6, 0);
      add(G.head, skinM, 0, 1.73, 0);
      const hairM = this.mat(o.hair, 0.9);
      for (const hg of G.hair[o.hairStyle] || []) add(hg, hairM, 0, 1.735, o.hairStyle === 6 || o.hairStyle === 1 ? 0 : -0.008);
      add(G.eyes, this.mat('#1d1712', 0.4), 0, 1.73, 0);
      if (G.beard[o.beard]) {
        // barba curta = por fazer: cor do cabelo misturada com a pele
        const bc = o.beard === 1 ? '#' + new THREE.Color(o.hair).lerp(new THREE.Color(o.skin), 0.35).getHexString() : o.hair;
        add(G.beard[o.beard], this.mat(bc, 0.95), 0, 1.73, 0);
      }
      const legs = [], knees = [], arms = [], elbows = [];
      for (const s of [-1, 1]) {
        const leg = new THREE.Group(); leg.position.set(s * 0.095, 0.92, 0); body.add(leg);
        add(G.thigh, this.mat(o.thigh || o.skin, 0.7), 0, 0, 0, leg);
        const knee = new THREE.Group(); knee.position.y = -0.44; leg.add(knee);
        add(G.shin, this.mat(o.socks, 0.8), 0, 0, 0, knee);
        add(G.boot, this.mat(o.boots, 0.45), 0, 0, 0, knee);
        legs.push(leg); knees.push(knee);
        const arm = new THREE.Group(); arm.position.set(s * 0.235, 1.5, 0); body.add(arm);
        add(G.shoulder, o.sleeve, 0, -0.02, 0, arm);
        add(G.upper, o.sleeve, 0, 0, 0, arm);
        const elbow = new THREE.Group(); elbow.position.y = -0.27; arm.add(elbow);
        add(G.fore, o.longSleeve ? o.sleeve : skinM, 0, 0, 0, elbow);
        add(G.hand, o.gloves ? this.mat(o.gloves, 0.6) : skinM, 0, 0, 0, elbow);
        arms.push(arm); elbows.push(elbow);
      }
      if (o.num != null) {
        const nm = this.numberTex(o.num, o.name, o.numFg, o.numOutline);
        const back = new THREE.Mesh(G.num, nm); back.position.set(0, 1.28, -0.118); back.rotation.y = Math.PI; body.add(back);
        const front = new THREE.Mesh(G.num, nm); front.scale.set(0.38, 0.38, 1); front.position.set(0.075, 1.4, 0.118); body.add(front);
      }
      const shadow = new THREE.Mesh(G.shadow, this.shadowMat); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.015; fig.add(shadow);
      fig.scale.setScalar(1.22 * (o.height || 1));
      fig.userData = { body, legs, knees, arms, elbows, phase: Math.random() * 6, kickT: 0 };
      return fig;
    }
    teamLook(T) {
      const h = hashStr(T.club.id || T.club.short || T.club.name);
      // uniforme: o do clube (arquivo de dados) ou um padrão sorteado; o reserva é liso
      const style = T.kit.alt ? 'liso' : T.club.style || KIT_STYLES[h % KIT_STYLES.length];
      const shorts = !T.kit.alt && T.club.shorts ? T.club.shorts : T.kit.trim === '#ffffff' ? '#f4f6f7' : T.kit.trim;
      // número contrastando com o tronco
      const busy = style === 'listras' || style === 'meio' || style === 'aros';
      const numFg = busy ? (lum(T.kit.shirt) > 0.6 ? '#111111' : '#ffffff') : T.kit.trim;
      const numOutline = busy ? (lum(numFg) > 0.5 ? '#111111' : '#ffffff') : shade(T.kit.shirt, -0.45);
      return {
        kit: this.kitTex(T.kit.shirt, T.kit.trim, style),
        gkKit: this.kitTex(T.kit.gk, '#1b1b1b', 'liso'),
        sleeve: this.mat(style === 'meio' ? T.kit.trim : T.kit.shirt, 0.78), gkSleeve: this.mat(T.kit.gk, 0.78),
        shorts, socks: style === 'listras' || style === 'aros' ? T.kit.trim : T.kit.shirt, numFg, numOutline,
      };
    }
    build(m) {
      if (this.extra) this.scene.remove(this.extra);
      for (const t of this.disp) t.dispose();
      this.disp = [];
      this.players = new Map();
      this.m = m;
      const G = this.sharedGeo();
      const extra = (this.extra = new THREE.Group());
      this.scene.add(extra);
      // horário e tempo da partida
      const wet = m.weather === 'chuva';
      const r = Math.random();
      this.setSky(wet ? (r < 0.5 ? 'nublado' : 'chuvaNoite') : r < 0.42 ? 'dia' : r < 0.68 ? 'tarde' : 'noite', wet);
      m.skyName = TOD_NAMES[this.tod];
      this.rain.visible = wet;
      // bola de verdade: gomos de icosaedro truncado (Voronoi de 32 centros)
      if (!this.ballTex) this.ballTex = this.makeBallTex();
      this.ball = new THREE.Mesh(G.ball, new THREE.MeshStandardMaterial({ map: this.ballTex, roughness: 0.38 }));
      this.ball.castShadow = true;
      extra.add(this.ball);
      this.ballShadow = new THREE.Mesh(G.shadow, this.shadowMat); this.ballShadow.rotation.x = -Math.PI / 2; this.ballShadow.scale.setScalar(0.5);
      this.ballShadow.visible = this.q.shadow === 0;
      extra.add(this.ballShadow);
      // rastro dos chutes fortes
      this.trail = []; this.trailHist = [];
      for (let i = 0; i < 7; i++) {
        const t = new THREE.Mesh(G.ball, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.32 * (1 - i / 7), depthWrite: false }));
        t.scale.setScalar(1 - i * 0.1); t.visible = false; extra.add(t); this.trail.push(t);
      }
      // marcador do jogador controlado
      const ringM = new THREE.MeshBasicMaterial({ color: '#ffeb3b', transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
      this.ctrlRings = [0, 1].map(() => { const rr = new THREE.Mesh(G.ring, ringM); rr.rotation.x = -Math.PI / 2; rr.visible = false; extra.add(rr); return rr; });
      this.ctrlCones = [0, 1].map(() => { const c = new THREE.Mesh(G.cone, new THREE.MeshBasicMaterial({ color: '#ffeb3b' })); c.rotation.x = Math.PI; c.visible = false; extra.add(c); return c; });
      this.auraMat = new THREE.MeshBasicMaterial({ color: '#f5b041', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
      this.incRing = new THREE.Mesh(new THREE.RingGeometry(2, 2.3, 40), new THREE.MeshBasicMaterial({ color: '#ff4d4d', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
      this.incRing.rotation.x = -Math.PI / 2; this.incRing.position.y = 0.05; this.incRing.visible = false;
      extra.add(this.incRing);
      // confete do gol
      const NC = 500;
      this.confP = new Float32Array(NC * 3); this.confV = new Float32Array(NC * 3);
      const cg = new THREE.BufferGeometry();
      cg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NC * 3), 3));
      cg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(NC * 3), 3));
      this.confetti = new THREE.Points(cg, new THREE.PointsMaterial({ size: 0.14, vertexColors: true, transparent: true, depthWrite: false }));
      this.confetti.frustumCulled = false; this.confetti.visible = false; this.confT = 0;
      extra.add(this.confetti);
      this.looks = m.teams.map((T) => this.teamLook(T));
      for (const T of m.teams) for (const p of T.players) this.addPlayer(m, T, p);
      const rs = hashStr(m.ref.name);
      const rf = this.makeFigure({ kit: this.kitTex('#141414', '#f4d03f', 'liso'), sleeve: this.mat('#141414', 0.8), trim: '#f4d03f', shorts: '#141414', socks: '#141414', skin: SKINS[rs % SKINS.length], hair: HAIR[rs % HAIR.length], hairStyle: rs % 3 === 0 ? 1 : 2, boots: '#111111' });
      extra.add(rf); this.refFig = rf;
      // técnicos à beira do campo
      this.coaches = m.teams.map((T, i) => {
        const h = hashStr(T.club.name + 'tec');
        const jacket = this.mat(shade(T.kit.shirt, -0.25), 0.8);
        const f = this.makeFigure({ kit: jacket, sleeve: jacket, trim: T.kit.trim, shorts: '#22262b', thigh: '#22262b', socks: '#22262b', skin: SKINS[h % SKINS.length], hair: HAIR[h % HAIR.length], hairStyle: h % 4 === 1 ? 1 : 2, beard: h % 3 === 0 ? 1 : 0, boots: '#111111', longSleeve: true });
        f.position.set(FW / 2 + (i ? 7.5 : -7.5), 0, -2.2); f.userData.home = f.position.clone();
        extra.add(f); return f;
      });
      this.camInit = false;
      this.lastState = m.state; this.kickSeen = m.kickSeq || 0;
      for (const n of this.nets) if (n.hit) { n.hit.t = 99; this.updateNet(n, 0); }
      this.confetti.visible = false;
      this.paintCrowd(m);
    }
    addPlayer(m, T, p) {
      const L = this.looks[T.side];
      const h = hashStr(p.name + p.id);
      const gk = p.isGK;
      const fig = this.makeFigure(this.playerOpts(L, T.kit, gk, p.look || LOOK.defaultFor(p.uid || p.name + p.id), p.num, p.name, h));
      fig.userData.pid = p.id; fig.userData.gk = gk;
      const aura = new THREE.Mesh(this.geo.aura, this.auraMat); aura.rotation.x = -Math.PI / 2; aura.position.y = 0.03; aura.visible = false;
      fig.add(aura); fig.userData.aura = aura;
      this.extra.add(fig);
      this.players.set(p, fig);
    }
    // opções do boneco a partir do uniforme do time e do visual do jogador
    playerOpts(L, kit, gk, look, num, name, h) {
      const lk = Object.assign(LOOK.defaultFor(name), look || {});
      return {
        kit: gk ? L.gkKit : L.kit, sleeve: gk ? L.gkSleeve : L.sleeve, trim: gk ? '#1b1b1b' : kit.trim,
        shorts: gk ? '#1b1b1b' : L.shorts, socks: gk ? kit.gk : L.socks,
        skin: LOOK.SKIN[lk.skin] || LOOK.SKIN[0], hair: LOOK.HAIRC[lk.hairColor] || LOOK.HAIRC[0], hairStyle: lk.hair, beard: lk.beard, height: lk.h || 1,
        boots: BOOTS[(h >> 7) % BOOTS.length], num, name: String(name).split(' ').slice(-1)[0].toUpperCase().slice(0, 10),
        numFg: gk ? '#ffffff' : L.numFg, numOutline: gk ? '#1b1b1b' : L.numOutline, gloves: gk ? '#e8f86b' : null, longSleeve: gk,
      };
    }
    // boneco avulso para a prévia do editor
    previewFigure(club, gk, look, num, name) {
      const T = { club, kit: { shirt: club.c1, trim: club.c2, gk: '#2ecc71' } };
      const L = this.teamLook(T);
      return this.makeFigure(this.playerOpts(L, T.kit, gk, look, num, name, hashStr(name)));
    }
    makeBallTex() {
      const W = 512, H = 256;
      const pts = [];
      const phi = (1 + Math.sqrt(5)) / 2, ip = 1 / phi;
      // 12 vértices do icosaedro (pentágonos pretos) + 20 do dodecaedro (hexágonos brancos)
      for (const a of [-1, 1]) for (const b of [-phi, phi]) pts.push([0, a, b, 1], [a, b, 0, 1], [b, 0, a, 1]);
      for (const a of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) pts.push([a, b, c, 0]);
      for (const a of [-1, 1]) for (const b of [-1, 1]) pts.push([0, a * ip, b * phi, 0], [a * ip, b * phi, 0, 0], [b * phi, 0, a * ip, 0]);
      for (const p of pts) { const l = Math.hypot(p[0], p[1], p[2]); p[0] /= l; p[1] /= l; p[2] /= l; }
      return this.canvasTex(W, H, (c) => {
        const img = c.createImageData(W, H);
        for (let y = 0; y < H; y++) {
          const th = ((y + 0.5) / H) * Math.PI, st = Math.sin(th), ct = Math.cos(th);
          for (let x = 0; x < W; x++) {
            const ph = ((x + 0.5) / W) * Math.PI * 2;
            const dx = -Math.cos(ph) * st, dy = ct, dz = Math.sin(ph) * st;
            let b1 = -2, b2 = -2, k1 = null;
            for (const p of pts) { const d = p[0] * dx + p[1] * dy + p[2] * dz; if (d > b1) { b2 = b1; b1 = d; k1 = p; } else if (d > b2) b2 = d; }
            let v = k1[3] ? 30 : 246;
            if (b1 - b2 < 0.01) v = 140;
            const i = (y * W + x) * 4;
            img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
          }
        }
        c.putImageData(img, 0, 0);
      });
    }
    pose(fig, p, dt, sp, ctx) {
      const u = fig.userData;
      const { body, legs, knees, arms, elbows } = u;
      const t = this.time;
      body.rotation.set(0, 0, 0); body.position.set(0, 0, 0);
      for (let i = 0; i < 2; i++) { legs[i].rotation.set(0, 0, 0); knees[i].rotation.set(0, 0, 0); arms[i].rotation.set(0, 0, 0); elbows[i].rotation.set(0, 0, 0); }
      const S = [-1, 1];
      if (p.state === 'down' || p.state === 'sent') {
        body.rotation.x = -Math.PI / 2; body.position.set(0, 0.13, 0);
        knees[0].rotation.x = 0.6 + Math.sin(t * 3 + u.phase) * 0.25; legs[0].rotation.x = -0.4;
        arms[0].rotation.x = -2.6; elbows[0].rotation.x = -1.6; arms[1].rotation.z = 0.9;
        return;
      }
      if (p.state === 'slide') {
        body.rotation.x = -1.2; body.position.y = 0.06;
        knees[1].rotation.x = 1.3; legs[1].rotation.x = 0.3;
        arms[0].rotation.z = -0.6; arms[1].rotation.z = 0.9; arms[1].rotation.x = 0.6;
        return;
      }
      if (p.isGK && p.dive) {
        // mergulho para o lado em que o goleiro se move
        const s = Math.sign((p.vx || 0) * (p.fy || 0) - (p.vy || 0) * (p.fx || 0)) || 1;
        body.rotation.z = -s * 1.15; body.position.set(s * 0.3, 0.45, 0);
        arms[0].rotation.x = -2.9; arms[1].rotation.x = -2.9;
        legs[0].rotation.z = -0.15; legs[1].rotation.z = 0.15; knees[0].rotation.x = 0.3;
        return;
      }
      // corrida: coxa, joelho, braços e balanço do corpo
      const run = U.clamp(sp / 8, 0, 1);
      u.phase += dt * (2.2 + sp * 1.45);
      const ph = u.phase, A = 0.14 + 0.46 * run;
      for (let i = 0; i < 2; i++) {
        const q = ph + i * Math.PI;
        legs[i].rotation.x = Math.sin(q) * A;
        knees[i].rotation.x = 0.08 + run * (0.15 + 1.0 * Math.max(0, -Math.cos(q)));
        arms[i].rotation.x = -Math.sin(q) * A * 0.85;
        arms[i].rotation.z = S[i] * 0.1;
        elbows[i].rotation.x = -0.3 - 0.95 * run;
      }
      body.position.y = Math.abs(Math.cos(ph)) * 0.06 * run;
      body.rotation.x = 0.04 + 0.13 * run;
      if (sp < 0.3) { // parado: respira e solta os braços
        body.position.y = Math.sin(t * 2 + u.phase) * 0.008;
        for (let i = 0; i < 2; i++) { legs[i].rotation.x = 0; knees[i].rotation.x = 0.05; arms[i].rotation.x = 0; elbows[i].rotation.x = -0.25; arms[i].rotation.z = S[i] * 0.12; legs[i].rotation.z = S[i] * 0.06; }
      }
      if (p.isGK && this.m && this.m.ball.owner === p) { arms[0].rotation.x = arms[1].rotation.x = -1.2; elbows[0].rotation.x = elbows[1].rotation.x = -0.6; arms[0].rotation.z = 0.25; arms[1].rotation.z = -0.25; }
      if (ctx === 'party') { // comemoração
        for (let i = 0; i < 2; i++) { arms[i].rotation.z = S[i] * 2.5; arms[i].rotation.x = -0.3; elbows[i].rotation.x = -0.2; }
        body.position.y += Math.max(0, Math.sin(t * 7 + u.phase)) * 0.22;
      } else if (ctx === 'sad') { // mãos na cintura
        for (let i = 0; i < 2; i++) { arms[i].rotation.z = S[i] * 0.55; arms[i].rotation.x = 0.3; elbows[i].rotation.x = -1.4; elbows[i].rotation.y = S[i] * 0.6; }
        body.rotation.x = 0.18;
      } else if (ctx === 'point') { // árbitro marcando
        arms[1].rotation.x = -1.9; elbows[1].rotation.x = 0;
      }
      if (p.charge) {
        const c = Math.min(1, p.charge.t);
        legs[1].rotation.x = 0.35 + c * 0.6; knees[1].rotation.x = 0.5 + c * 0.9;
        arms[0].rotation.z = -0.7; arms[1].rotation.z = 0.5;
      }
      if (u.kickT > 0) { // chute / passe: perna direita varre para a frente
        const k = 1 - u.kickT / 0.34, e = k < 0.35 ? k / 0.35 : 1 - (k - 0.35) / 0.65;
        legs[1].rotation.x = k < 0.35 ? 0.9 * (1 - e) - 1.25 * e : -1.25 * e;
        knees[1].rotation.x = k < 0.35 ? 1.3 * (1 - e) + 0.15 : 0.15 + 0.4 * (1 - e);
        legs[0].rotation.x = 0.1; knees[0].rotation.x = 0.25;
        arms[0].rotation.z = -0.9; arms[1].rotation.z = 0.5; arms[0].rotation.x = -0.4;
        body.rotation.x = -0.08;
        u.kickT -= dt;
      }
    }

    // ---------- desenho ----------
    draw(m, dt) {
      if (!this.ok) return;
      if (this.m !== m) this.build(m);
      dt = Math.min(dt, 0.1);
      this.time += dt;
      const t = this.time;
      const b = m.ball;
      // eventos: gol e chute
      if (m.state === 'goal' && this.lastState !== 'goal') this.onGoal(m);
      this.lastState = m.state;
      if ((m.kickSeq || 0) !== this.kickSeen) {
        this.kickSeen = m.kickSeq || 0;
        const f = m.kicker && this.players.get(m.kicker);
        if (f) f.userData.kickT = 0.34;
      }
      const lastGoal = m.goals.length ? m.goals[m.goals.length - 1] : null;
      const party = m.state === 'goal' && lastGoal ? lastGoal.side : -1;
      // jogadores (substituições trocam objetos: recria quando aparece alguém novo)
      for (const T of m.teams) for (const p of T.players) if (!this.players.has(p)) this.addPlayer(m, T, p);
      const live = new Set();
      let ci = 0;
      this.ctrlRings.forEach((r) => (r.visible = false)); this.ctrlCones.forEach((c) => (c.visible = false));
      for (const T of m.teams) {
        for (const p of T.players) {
          const fig = this.players.get(p); live.add(p);
          if (p.state === 'sent') { fig.visible = false; continue; }
          fig.visible = true;
          fig.position.set(p.x / 10, 0, p.y / 10);
          fig.rotation.y = Math.atan2(p.fx, p.fy);
          const ctx = party < 0 ? null : T.side === party ? (Math.hypot(p.x - b.x, p.y - b.y) < 350 || (lastGoal && lastGoal.id === p.id) ? 'party' : null) : 'sad';
          this.pose(fig, p, dt, Math.hypot(p.vx, p.vy) / 10, ctx);
          fig.userData.aura.visible = T.horaH > 0;
          if (T.horaH > 0) fig.userData.aura.scale.setScalar(1 + Math.sin(t * 8) * 0.12);
          if (m.isHumanCtrl(p) && ci < 2) {
            const r = this.ctrlRings[ci], c = this.ctrlCones[ci]; ci++;
            r.visible = true; r.position.set(p.x / 10, 0.04, p.y / 10); r.rotation.z = t * 1.5;
            c.visible = true; c.position.set(p.x / 10, 2.85 + Math.sin(t * 5) * 0.12, p.y / 10);
          }
        }
      }
      for (const [k, fig] of this.players) if (!live.has(k)) { this.extra.remove(fig); this.players.delete(k); }
      // árbitro
      const r = m.ref;
      this.refFig.position.set(r.x / 10, 0, r.y / 10);
      const rsp = Math.hypot(r.vx, r.vy);
      if (rsp > 5) this.refFig.rotation.y = Math.atan2(r.vx, r.vy);
      const point = m.state === 'restart' && m.rs && (m.rs.type === 'free' || m.rs.type === 'penalty');
      this.pose(this.refFig, { state: 'ok' }, dt, rsp / 10, point ? 'point' : null);
      // técnicos: andam um pouco na área técnica e gesticulam
      this.coaches.forEach((f, i) => {
        const a = t * 0.3 + i * 2, vx = Math.cos(a) * 0.75;
        f.position.x = f.userData.home.x + Math.sin(a) * 2.5;
        const walking = Math.abs(vx) > 0.45;
        f.rotation.y = walking ? Math.atan2(vx, 0.3) : 0;
        this.pose(f, { state: 'ok' }, dt, walking ? 1.4 : 0, party === i ? 'party' : party >= 0 ? 'sad' : null);
        if (party < 0 && Math.sin(t * 0.9 + i * 3) > 0.7) { f.userData.arms[1].rotation.x = -1.4; f.userData.elbows[1].rotation.x = -0.3; }
      });
      // bola
      const bx = b.x / 10, bz = b.y / 10, by = b.z / 10 + 0.22;
      this.ball.position.set(bx, by, bz);
      const bsp = Math.hypot(b.vx, b.vy) / 10;
      if (bsp > 0.1) { this.v.set(b.vy, 0, -b.vx).normalize(); this.ball.rotateOnWorldAxis(this.v, (bsp * dt) / 0.22); }
      if (b.spin) this.ball.rotateOnWorldAxis(this.up, b.spin * dt * 2);
      this.ballShadow.position.set(bx, 0.02, bz);
      this.ballShadow.scale.setScalar(0.5 * U.clamp(1 - b.z / 120, 0.4, 1));
      // rastro em chutes fortes
      this.trailHist.unshift([bx, by, bz]); if (this.trailHist.length > 16) this.trailHist.pop();
      const fast = bsp > 20 && !b.owner;
      this.trail.forEach((tr, i) => {
        const h = this.trailHist[(i + 1) * 2];
        tr.visible = fast && !!h;
        if (tr.visible) tr.position.set(h[0], h[1], h[2]);
      });
      // rede balança depois do gol
      for (const n of this.nets) if (n.hit) this.updateNet(n, dt);
      // lance para decidir
      if (m.incident) {
        this.incRing.visible = true; this.incRing.position.set(m.incident.x / 10, 0.05, m.incident.y / 10);
        this.incRing.scale.setScalar(1 + Math.sin(t * 8) * 0.1);
      } else this.incRing.visible = false;
      // torcida: pula no gol e se levanta nas chances
      const nearGoal = !!b.shot || ((b.x < 250 || b.x > D.FW - 250) && Math.abs(b.y - D.FH / 2) < 250);
      const tj = m.state === 'goal' ? 1 : nearGoal ? 0.25 : 0.03;
      this.crowdJ += (tj - this.crowdJ) * Math.min(1, dt * (tj > this.crowdJ ? 6 : 0.8));
      this.crowdU.uT.value = t; this.crowdU.uJ.value = this.crowdJ;
      // placas de LED trocam a cada 7 s
      const page = Math.floor(t / 7);
      if (page !== this.adPage) { this.adPage = page; this.boardTex.forEach((tx) => (tx.offset.x = ((tx.userData.slot + page) % this.nAds) / this.nAds)); }
      // bandeirinhas ao vento
      const wv = m.wind && (m.wind.x || m.wind.y) ? Math.atan2(m.wind.y, m.wind.x) : 0.4;
      this.flags.forEach((f, i) => { f.rotation.y = -wv + Math.sin(t * 3 + i) * 0.25; });
      if (this.rain.visible) this.updateRain(dt, m.wind);
      if (this.confetti.visible) this.updateConfetti(dt);
      this.drawScore(m);
      this.updateCamera(m, dt);
      // o sol acompanha a câmera para a sombra ficar nítida onde se olha
      this.sun.target.position.set(this.look.x, 0, this.look.z);
      this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 140);
      this.sky.position.copy(this.cam.position);
      this.r.render(this.scene, this.cam);
    }
    onGoal(m) {
      const b = m.ball, side = b.x > D.FW / 2 ? 1 : 0;
      const n = this.nets[side];
      n.hit = { lx: -(U.clamp(b.y / 10, CY - 3.4, CY + 3.4) - CY), ly: U.clamp(b.z / 10, 0.3, 2.2) - D.GOAL_H / 20, t: 0 };
      const lg = m.goals[m.goals.length - 1];
      this.goalFocus = null;
      if (lg && !lg.own) for (const T of m.teams) for (const p of T.players) if (p.id === lg.id) this.goalFocus = p;
      // confete com as cores do time
      const T = lg ? m.teams[lg.side] : m.teams[0];
      const cols = [hexRGB(T.kit.shirt), hexRGB(T.kit.trim), hexRGB('#f9e79f')];
      const pos = this.confetti.geometry.attributes.position.array, col = this.confetti.geometry.attributes.color.array;
      const gx = side ? FW : 0;
      for (let i = 0; i < this.confP.length / 3; i++) {
        const j = i * 3;
        this.confP[j] = gx + (side ? -1 : 1) * Math.random() * 30; this.confP[j + 1] = 5 + Math.random() * 14; this.confP[j + 2] = Math.random() * FH;
        this.confV[j] = (Math.random() - 0.5) * 2; this.confV[j + 1] = -1.5 - Math.random() * 1.5; this.confV[j + 2] = (Math.random() - 0.5) * 2;
        const c = cols[i % 3]; col[j] = c.r; col[j + 1] = c.g; col[j + 2] = c.b;
        pos[j] = this.confP[j]; pos[j + 1] = this.confP[j + 1]; pos[j + 2] = this.confP[j + 2];
      }
      this.confetti.geometry.attributes.color.needsUpdate = true;
      this.confetti.visible = true; this.confT = 0;
    }
    updateConfetti(dt) {
      this.confT += dt;
      const P = this.confP, V = this.confV, a = this.confetti.geometry.attributes.position.array;
      for (let i = 0; i < P.length; i += 3) {
        P[i] += (V[i] + Math.sin(this.time * 4 + i) * 1.2) * dt; P[i + 1] += V[i + 1] * dt; P[i + 2] += (V[i + 2] + Math.cos(this.time * 3 + i) * 1.2) * dt;
        if (P[i + 1] < 0.05) P[i + 1] = 0.05;
        a[i] = P[i]; a[i + 1] = P[i + 1]; a[i + 2] = P[i + 2];
      }
      this.confetti.geometry.attributes.position.needsUpdate = true;
      this.confetti.material.opacity = U.clamp(6 - this.confT, 0, 1);
      if (this.confT > 6) this.confetti.visible = false;
    }
    updateNet(n, dt) {
      const h = n.hit; h.t += dt;
      const pos = n.mesh.geometry.attributes.position, a = pos.array, base = n.base;
      if (h.t > 3) { n.hit = null; for (let i = 0; i < a.length; i++) a[i] = base[i]; pos.needsUpdate = true; return; }
      const amp = 0.85 * Math.exp(-h.t * 2.2) * (0.6 + 0.4 * Math.cos(h.t * 11));
      for (let i = 0; i < a.length; i += 3) {
        const dx = base[i] - h.lx, dy = base[i + 1] - h.ly;
        a[i + 2] = base[i + 2] + n.dir * amp * Math.exp(-(dx * dx + dy * dy) / 1.6);
      }
      pos.needsUpdate = true;
    }
    updateCamera(m, dt) {
      const b = m.ball;
      const asp = this.w / this.h;
      const dist = asp < 0.9 ? 82 : asp < 1.4 ? 58 : this.touch ? 45 : 50;
      let lx, ly = 0, lz, tx, ty, tz, k = this.camInit ? Math.min(1, dt * 3) : 1, ahead = 3;
      if (m.state === 'restart' && m.rs && m.rs.type === 'penalty') {
        // pênalti: câmera atrás do batedor
        const gx = m.rs.x > D.FW / 2 ? FW : 0, dir = gx ? 1 : -1;
        lx = gx; ly = 1.2; lz = CY;
        tx = m.rs.x / 10 - dir * 9; ty = 3.4; tz = m.rs.y / 10 + 1.5;
        k = this.camInit ? Math.min(1, dt * 2) : 1; ahead = 0;
      } else if (m.state === 'goal') {
        // gol: a câmera desce e gira devagar em volta de quem fez
        const f = this.goalFocus || b;
        lx = U.clamp(f.x / 10, 2, FW - 2); lz = U.clamp(f.y / 10, 2, FH - 2); ly = 1;
        const a = (m.goalT || 0) * 0.35 - 0.2, dd = dist * 0.42;
        tx = lx + Math.sin(a) * dd * 0.8; tz = lz + Math.cos(a) * dd * 0.8; ty = dd * 0.42;
        k = Math.min(1, dt * 1.6); ahead = 0;
      } else {
        let fx = b.x / 10, fz = b.y / 10;
        if (m.incident) { fx = m.incident.x / 10; fz = m.incident.y / 10; }
        else if (m.mode === 'arb') { fx = fx * 0.7 + (m.ref.x / 10) * 0.3; fz = fz * 0.7 + (m.ref.y / 10) * 0.3; }
        fx += (b.vx / 10) * 0.25;
        lx = U.clamp(fx, 8, FW - 8); lz = CY + (U.clamp(fz, 0, FH) - CY) * 0.55;
        tx = lx; ty = dist * 0.52; tz = lz + dist * 0.86;
      }
      this.camInit = true;
      this.look.x += (lx - this.look.x) * k; this.look.y += (ly - this.look.y) * k; this.look.z += (lz - this.look.z) * k;
      this.camPos.x += (tx - this.camPos.x) * k; this.camPos.y += (ty - this.camPos.y) * k; this.camPos.z += (tz - this.camPos.z) * k;
      this.cam.position.copy(this.camPos);
      this.cam.lookAt(this.look.x, this.look.y, this.look.z - ahead);
    }
    // ponto do motor (x, y, z em 10 cm) -> pixel na tela
    project(x, y, z) {
      this.v.set(x / 10, z / 10, y / 10).project(this.cam);
      return { x: ((this.v.x + 1) / 2) * this.w, y: ((1 - this.v.y) / 2) * this.h, ok: this.v.z < 1 && Math.abs(this.v.x) < 1.2 && Math.abs(this.v.y) < 1.2 };
    }
  }
  CN.Renderer3D = Renderer3D;

  // prévia 3D girando (editor de jogadores): usa os bonecos do renderizador principal
  class Preview3D {
    constructor(cv, main) {
      this.main = main; this.cv = cv;
      this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
      this.r.outputEncoding = THREE.sRGBEncoding; this.r.toneMapping = THREE.ACESFilmicToneMapping;
      this.r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.r.setSize(cv.clientWidth || 220, cv.clientHeight || 300, false);
      this.scene = new THREE.Scene();
      this.scene.add(new THREE.HemisphereLight('#e8f0ff', '#4a5a3a', 0.8));
      const sun = new THREE.DirectionalLight('#fff4e0', 1.3); sun.position.set(2, 4, 3); this.scene.add(sun);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(1.1, 32), new THREE.MeshStandardMaterial({ color: '#3f8e3b', roughness: 0.95 }));
      floor.rotation.x = -Math.PI / 2; this.scene.add(floor);
      this.cam = new THREE.PerspectiveCamera(30, (cv.clientWidth || 220) / (cv.clientHeight || 300), 0.1, 50);
      this.cam.position.set(0, 1.55, 5.6); this.cam.lookAt(0, 1.15, 0);
      this.rot = 0.5; this.fig = null; this.alive = true;
      const loop = () => {
        if (!this.alive || !document.body.contains(this.cv)) { this.dispose(); return; }
        this.rot += 0.012;
        if (this.fig) this.fig.rotation.y = this.rot;
        this.r.render(this.scene, this.cam);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    }
    show(club, gk, look, num, name) {
      if (this.fig) this.scene.remove(this.fig);
      this.fig = this.main.previewFigure(club, gk, look, num, name);
      const u = this.fig.userData;
      u.elbows.forEach((e) => (e.rotation.x = -0.25)); u.arms[0].rotation.z = -0.12; u.arms[1].rotation.z = 0.12;
      this.fig.scale.multiplyScalar(0.82);
      this.scene.add(this.fig);
    }
    dispose() { this.alive = false; try { this.r.dispose(); this.r.forceContextLoss(); } catch (e) {} }
  }
  CN.Preview3D = Preview3D;
})();
