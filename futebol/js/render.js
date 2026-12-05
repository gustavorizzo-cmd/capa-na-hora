// Renderização (Canvas 2D, visão de cima)
(function () {
  const CN = globalThis.CN, U = CN.U, D = CN.D;
  const FW = D.FW, FH = D.FH, CY = FH / 2;

  class Renderer {
    constructor(cv) {
      this.cv = cv; this.c = cv.getContext('2d');
      this.cam = { x: FW / 2, y: CY };
      this.rain = [];
      for (let i = 0; i < 120; i++) this.rain.push({ x: Math.random(), y: Math.random(), s: U.rnd(0.6, 1.2) });
      this.resize();
    }
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.dpr = dpr; this.w = window.innerWidth; this.h = window.innerHeight;
      this.cv.width = Math.round(this.w * dpr); this.cv.height = Math.round(this.h * dpr);
    }
    draw(m, dt, noHud) {
      const c = this.c, W = this.w, H = this.h, dpr = this.dpr;
      const sc = this.touch ? Math.min(W / 430, H / 270) : Math.min(W / 600, H / 360);
      this.sc = sc;
      let fx = m.ball.x, fy = m.ball.y;
      if (m.incident) { fx = m.incident.x; fy = m.incident.y; }
      else if (m.mode === 'arb') { fx = m.ball.x * 0.7 + m.ref.x * 0.3; fy = m.ball.y * 0.7 + m.ref.y * 0.3; }
      const k = Math.min(1, dt * 4);
      this.cam.x += (fx - this.cam.x) * k; this.cam.y += (fy - this.cam.y) * k;
      const hw = W / 2 / sc, hh = H / 2 / sc;
      const mx = 60, my = 50;
      this.cam.x = hw * 2 > FW + mx * 2 ? FW / 2 : U.clamp(this.cam.x, hw - mx, FW + mx - hw);
      this.cam.y = hh * 2 > FH + my * 2 ? CY : U.clamp(this.cam.y, hh - my, FH + my - hh);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.fillStyle = '#245a2c'; c.fillRect(0, 0, W, H);
      c.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * (W / 2 - this.cam.x * sc), dpr * (H / 2 - this.cam.y * sc));
      this.pitch(c, m);
      this.goals(c, false);
      this.entities(c, m);
      this.goals(c, true);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (m.weather === 'chuva') this.drawRain(c, W, H, dt);
      if (!noHud) this.hud(c, m, W, H);
    }
    // modo 3D: este canvas fica transparente por cima do WebGL, só com HUD e rótulos
    drawOverlay(m, dt, r3d, noHud) {
      const c = this.c, W = this.w, H = this.h, dpr = this.dpr;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.clearRect(0, 0, W, H);
      if (noHud) return;
      const t = performance.now() / 1000;
      for (const T of m.teams) for (const p of T.players) {
        if (p.state === 'sent' || !m.isHumanCtrl(p)) continue;
        const s = r3d.project(p.x, p.y, 40 + Math.sin(t * 5) * 1.5);
        if (!s.ok) continue;
        this.sLabel(c, s.x, s.y - 10, p.name, '#fff');
        this.sBar(c, s.x - 22, s.y - 4, 44, p.stamina, p.stamina > 0.35 ? '#58d68d' : '#ec7063', 4);
        if (p.charge) {
          const v = Math.min(1, p.charge.t / (p.charge.k === 'shot' ? 0.9 : 1.0));
          this.sBar(c, s.x - 30, s.y + 3, 60, v, p.charge.k === 'shot' ? (v > 0.85 ? '#e74c3c' : '#f5b041') : '#5dade2', 7);
        }
        if (p.callT > 0) this.sLabel(c, s.x + 34, s.y - 8, '🙋', '#fff');
        if (p.yellow) { c.fillStyle = '#f4d03f'; c.fillRect(s.x + 26, s.y - 20, 7, 10); }
      }
      // cartões amarelos de todos (pequeno indicador)
      for (const T of m.teams) for (const p of T.players) {
        if (p.state === 'sent' || !p.yellow || m.isHumanCtrl(p)) continue;
        const s = r3d.project(p.x, p.y, 30);
        if (s.ok) { c.fillStyle = '#f4d03f'; c.fillRect(s.x + 8, s.y - 6, 6, 9); }
      }
      if (m.ref.human) {
        const r = m.ref, s = r3d.project(r.x, r.y, 32);
        if (s.ok) { this.sLabel(c, s.x, s.y - 10, 'VOCÊ', '#f9e79f'); this.sBar(c, s.x - 22, s.y - 4, 44, r.stamina, '#58d68d', 4); }
      }
      if (m.weather === 'chuva') this.drawRain(c, W, H, dt);
      this.hud(c, m, W, H);
    }
    sLabel(c, x, y, t, col) {
      c.font = 'bold 13px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 3.5; c.strokeStyle = 'rgba(0,0,0,0.75)'; c.strokeText(t, x, y);
      c.fillStyle = col; c.fillText(t, x, y);
    }
    sBar(c, x, y, w, v, col, h) {
      c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(x - 1, y - 1, w + 2, h + 2);
      c.fillStyle = col; c.fillRect(x, y, w * U.clamp(v, 0, 1), h);
    }
    pitch(c, m) {
      // arquibancada / pista
      c.fillStyle = '#2d6a35'; c.fillRect(-80, -70, FW + 160, FH + 140);
      for (let i = 0; i < 14; i++) { c.fillStyle = i % 2 ? '#3c9446' : '#43a24e'; c.fillRect(i * 75, 0, 75, FH); }
      c.strokeStyle = 'rgba(255,255,255,0.9)'; c.lineWidth = 2;
      c.strokeRect(0, 0, FW, FH);
      c.beginPath(); c.moveTo(FW / 2, 0); c.lineTo(FW / 2, FH); c.stroke();
      c.beginPath(); c.arc(FW / 2, CY, D.CIRCLE, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(FW / 2, CY, 2.5, 0, Math.PI * 2); c.fill();
      for (const s of [0, 1]) {
        const x0 = s ? FW : 0, dir = s ? -1 : 1;
        c.strokeRect(s ? FW - D.BOX_D : 0, CY - D.BOX_HALF, D.BOX_D, D.BOX_HALF * 2);
        c.strokeRect(s ? FW - D.SMALL_D : 0, CY - D.SMALL_HALF, D.SMALL_D, D.SMALL_HALF * 2);
        c.beginPath(); c.arc(x0 + dir * D.PEN_SPOT, CY, 2.5, 0, Math.PI * 2); c.fill();
        c.beginPath();
        if (!s) c.arc(D.PEN_SPOT, CY, D.CIRCLE, -0.927, 0.927); else c.arc(FW - D.PEN_SPOT, CY, D.CIRCLE, Math.PI - 0.927, Math.PI + 0.927);
        c.stroke();
        for (const y0 of [0, FH]) { c.beginPath(); c.arc(x0, y0, 10, 0, Math.PI * 2); c.stroke(); }
      }
      // nome do mandante no gramado
      c.save(); c.globalAlpha = 0.08; c.fillStyle = '#fff'; c.font = 'bold 60px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(m.teams[0].club.short, FW / 2, CY); c.restore();
    }
    goals(c, front) {
      for (const s of [0, 1]) {
        const x = s ? FW : -20, y = CY - D.GOAL_HALF;
        if (!front) {
          c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(x, y, 20, D.GOAL_HALF * 2);
          c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 0.6;
          for (let i = 0; i <= 20; i += 4) { c.beginPath(); c.moveTo(x + i, y); c.lineTo(x + i, y + D.GOAL_HALF * 2); c.stroke(); }
          for (let j = 0; j <= D.GOAL_HALF * 2; j += 4) { c.beginPath(); c.moveTo(x, y + j); c.lineTo(x + 20, y + j); c.stroke(); }
        } else {
          c.strokeStyle = '#fff'; c.lineWidth = 2.5;
          c.beginPath(); c.moveTo(s ? FW : 0, y); c.lineTo(s ? FW + 20 : -20, y); c.lineTo(s ? FW + 20 : -20, y + D.GOAL_HALF * 2); c.lineTo(s ? FW : 0, y + D.GOAL_HALF * 2); c.stroke();
          c.fillStyle = '#fff';
          c.beginPath(); c.arc(s ? FW : 0, y, 2.2, 0, 7); c.fill();
          c.beginPath(); c.arc(s ? FW : 0, y + D.GOAL_HALF * 2, 2.2, 0, 7); c.fill();
        }
      }
    }
    entities(c, m) {
      const b = m.ball;
      const list = [];
      for (const T of m.teams) for (const p of T.players) if (p.state !== 'sent') list.push(p);
      list.sort((a, c2) => a.y - c2.y);
      // sombras
      c.fillStyle = 'rgba(0,0,0,0.22)';
      for (const p of list) { c.beginPath(); c.ellipse(p.x + 2, p.y + 3, 7, 5, 0, 0, 7); c.fill(); }
      c.beginPath(); c.ellipse(m.ref.x + 2, m.ref.y + 3, 6, 4.5, 0, 0, 7); c.fill();
      // aura da Hora H
      const t = performance.now() / 1000;
      for (const T of m.teams) if (T.horaH > 0) {
        c.fillStyle = 'rgba(255,200,40,' + (0.18 + Math.sin(t * 8) * 0.08) + ')';
        for (const p of T.players) if (p.state !== 'sent') { c.beginPath(); c.arc(p.x, p.y, 12, 0, 7); c.fill(); }
      }
      // indicador de recepção / incidente
      if (m.incident) {
        c.strokeStyle = 'rgba(255,80,80,' + (0.5 + Math.sin(t * 10) * 0.3) + ')'; c.lineWidth = 2;
        c.beginPath(); c.arc(m.incident.x, m.incident.y, 22, 0, 7); c.stroke();
        c.setLineDash([4, 4]); c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1;
        c.beginPath(); c.moveTo(m.ref.x, m.ref.y); c.lineTo(m.incident.x, m.incident.y); c.stroke(); c.setLineDash([]);
      }
      const ctrl = [];
      for (const p of list) {
        const T = m.teams[p.side];
        const shirt = p.isGK ? T.kit.gk : T.kit.shirt, trim = p.isGK ? '#222' : T.kit.trim;
        c.save(); c.translate(p.x, p.y);
        if (p.state === 'down' || p.state === 'slide') {
          c.rotate(Math.atan2(p.fy, p.fx));
          c.fillStyle = shirt; c.strokeStyle = trim; c.lineWidth = 1.5;
          c.beginPath(); c.ellipse(0, 0, 9.5, 5, 0, 0, 7); c.fill(); c.stroke();
          c.fillStyle = '#d9a066'; c.beginPath(); c.arc(7, 0, 2.6, 0, 7); c.fill();
        } else {
          c.fillStyle = shirt; c.strokeStyle = trim; c.lineWidth = 1.6;
          c.beginPath(); c.arc(0, 0, 6.5, 0, 7); c.fill(); c.stroke();
          // "nariz" indicando direção
          c.fillStyle = trim;
          c.beginPath(); c.moveTo(p.fx * 9.5, p.fy * 9.5); c.lineTo(p.fx * 5.5 - p.fy * 3, p.fy * 5.5 + p.fx * 3); c.lineTo(p.fx * 5.5 + p.fy * 3, p.fy * 5.5 - p.fx * 3); c.fill();
          c.fillStyle = trim; c.font = 'bold 6.5px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.fillText(p.num, 0, 0.5);
        }
        if (p.yellow) { c.fillStyle = '#f4d03f'; c.fillRect(6, -11, 3, 4.5); }
        c.restore();
        if (m.isHumanCtrl(p)) ctrl.push(p);
      }
      // árbitro
      const r = m.ref;
      c.fillStyle = '#111'; c.strokeStyle = '#f4d03f'; c.lineWidth = 1.6;
      c.beginPath(); c.arc(r.x, r.y, 5.8, 0, 7); c.fill(); c.stroke();
      if (r.human) {
        c.strokeStyle = '#f9e79f'; c.lineWidth = 1.5; c.beginPath(); c.arc(r.x, r.y, 10.5, 0, 7); c.stroke();
        this.label(c, r.x, r.y - 15, 'VOCÊ', '#f9e79f');
        this.bar(c, r.x - 9, r.y + 9, 18, r.stamina, '#58d68d');
      }
      // jogador controlado
      for (const p of ctrl) {
        c.strokeStyle = '#ffeb3b'; c.lineWidth = 1.6;
        c.beginPath(); c.arc(p.x, p.y, 10.5, 0, 7); c.stroke();
        c.fillStyle = '#ffeb3b';
        c.beginPath(); c.moveTo(p.x, p.y - 12); c.lineTo(p.x - 4, p.y - 18); c.lineTo(p.x + 4, p.y - 18); c.fill();
        this.label(c, p.x, p.y - 22, p.name, '#fff');
        this.bar(c, p.x - 9, p.y + 10, 18, p.stamina, p.stamina > 0.35 ? '#58d68d' : '#ec7063');
        if (p.charge) {
          const v = Math.min(1, p.charge.t / (p.charge.k === 'shot' ? 0.9 : 1.0));
          this.bar(c, p.x - 12, p.y + 14, 24, v, p.charge.k === 'shot' ? (v > 0.85 ? '#e74c3c' : '#f5b041') : '#5dade2', 3);
        }
        if (p.callT > 0) this.label(c, p.x + 14, p.y - 8, '🙋', '#fff');
      }
      // seta indicando o humano fora da tela não é necessária: câmera segue a bola
      // bola
      const bz = b.z;
      c.fillStyle = 'rgba(0,0,0,0.3)';
      c.beginPath(); c.ellipse(b.x + bz * 0.25, b.y + 1 + bz * 0.3, 3 + bz * 0.02, 2.2 + bz * 0.015, 0, 0, 7); c.fill();
      const br = 3 + bz * 0.045;
      c.fillStyle = '#fff'; c.strokeStyle = '#222'; c.lineWidth = 0.8;
      c.beginPath(); c.arc(b.x, b.y - bz * 0.6, br, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#222'; c.beginPath(); c.arc(b.x, b.y - bz * 0.6, br * 0.35, 0, 7); c.fill();
    }
    label(c, x, y, t, col) {
      c.font = 'bold 6px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.lineWidth = 2; c.strokeStyle = 'rgba(0,0,0,0.7)'; c.strokeText(t, x, y);
      c.fillStyle = col; c.fillText(t, x, y);
    }
    bar(c, x, y, w, v, col, h) {
      h = h || 2;
      c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(x, y, w, h);
      c.fillStyle = col; c.fillRect(x, y, w * U.clamp(v, 0, 1), h);
    }
    drawRain(c, W, H, dt) {
      c.strokeStyle = 'rgba(200,220,255,0.35)'; c.lineWidth = 1;
      c.beginPath();
      for (const r of this.rain) {
        r.y += dt * 1.6 * r.s; r.x += dt * 0.25 * r.s;
        if (r.y > 1) { r.y -= 1; r.x = Math.random(); }
        if (r.x > 1) r.x -= 1;
        const x = r.x * W, y = r.y * H;
        c.moveTo(x, y); c.lineTo(x - 4, y - 12);
      }
      c.stroke();
    }
    rr(c, x, y, w, h, r) {
      c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
    }
    hud(c, m, W, H) {
      const [h, a] = m.teams;
      const small = W < 700 || this.touch;
      // placar
      c.font = 'bold 15px sans-serif'; c.textBaseline = 'middle';
      const bw = 236, bx = 10, by = 10;
      c.fillStyle = 'rgba(10,20,30,0.82)'; this.rr(c, bx, by, bw, 34, 8); c.fill();
      c.fillStyle = h.kit.shirt; c.fillRect(bx + 8, by + 9, 6, 16);
      c.fillStyle = a.kit.shirt; c.fillRect(bx + 120, by + 9, 6, 16);
      c.fillStyle = '#fff'; c.textAlign = 'left';
      c.fillText(h.club.short, bx + 20, by + 17);
      c.fillText(a.club.short, bx + 132, by + 17);
      c.textAlign = 'center';
      c.fillText(h.score + ' – ' + a.score, bx + 88, by + 17);
      c.fillStyle = '#f9e79f'; c.fillText(m.clockText(), bx + 205, by + 17);
      // embalo
      for (const T of m.teams) {
        const x = bx + (T.side ? 120 : 8), y = by + 38;
        c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(x, y, 104, 7);
        const full = T.embalo >= 100;
        c.fillStyle = T.horaH > 0 ? '#f5b041' : full ? (Math.sin(performance.now() / 120) > 0 ? '#f9e79f' : '#f5b041') : '#5dade2';
        c.fillRect(x, y, 104 * (T.horaH > 0 ? T.horaH / 12 : T.embalo / 100), 7);
        if (T.active) {
          const cd = D.CARDS[T.active.id];
          c.font = '11px sans-serif'; c.textAlign = 'left'; c.fillStyle = '#fff';
          c.fillText(cd.icon + ' ' + Math.ceil(T.cardT) + 's', x, y + 17);
        }
      }
      // árbitro / clima / temperatura (canto direito)
      const rx = W - 10;
      c.textAlign = 'right'; c.font = '12px sans-serif';
      const wtxt = D.WEATHER[m.weather].icon + (m.weather === 'vento' ? ' ' + this.windArrow(m.wind) : '');
      c.fillStyle = 'rgba(10,20,30,0.7)'; this.rr(c, rx - 190, 10, 190, small ? 34 : 50, 8); c.fill();
      c.fillStyle = '#fff';
      c.fillText((m.ref.human ? '🧑‍⚖️ Você' : '🧑‍⚖️ ' + m.ref.name) + '  ' + wtxt, rx - 8, 22);
      // termômetro do jogo
      c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(rx - 120, 32, 104, 6);
      const tp = m.temperature / 100;
      c.fillStyle = tp > 0.7 ? '#e74c3c' : tp > 0.45 ? '#f5b041' : '#58d68d'; c.fillRect(rx - 120, 32, 104 * tp, 6);
      c.fillStyle = 'rgba(255,255,255,0.8)'; c.font = '10px sans-serif'; c.fillText('🌡', rx - 124, 36);
      if (!small) { c.fillText(D.refProfile(m.ref), rx - 8, 50); }
      // banners
      let yb = H * 0.28;
      for (const bn of m.banners) {
        const al = Math.min(1, (bn.dur - bn.t) / 0.4, bn.t / 0.12);
        c.globalAlpha = U.clamp(al, 0, 1);
        const big = bn.text.startsWith('GOO');
        c.font = 'bold ' + (big ? Math.min(64, W / 9) : Math.min(26, W / 22)) + 'px sans-serif';
        c.textAlign = 'center';
        c.lineWidth = big ? 6 : 4; c.strokeStyle = 'rgba(0,0,0,0.75)';
        c.strokeText(bn.text, W / 2, yb); c.fillStyle = bn.color; c.fillText(bn.text, W / 2, yb);
        yb += big ? 64 : 34;
        c.globalAlpha = 1;
      }
      // feed
      c.textAlign = 'left'; c.font = '12px sans-serif';
      const recent = m.feed.filter((f) => m.T - f.t < 6).slice(-3);
      let fy = small ? 108 : H - 24 - (recent.length - 1) * 17;
      for (const f of recent) {
        const txt = f.min + ' ' + f.text;
        c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(8, fy - 9, c.measureText(txt).width + 10, 16);
        c.fillStyle = '#fff'; c.fillText(txt, 13, fy);
        fy += 17;
      }
      // minimapa
      const mw = small ? 110 : 150, mh = (mw * FH) / FW;
      const mx0 = small ? W - mw - 10 : W / 2 - mw / 2, my0 = small ? 50 : H - mh - 10;
      if (small) { c.globalAlpha = 0.85; }
      c.fillStyle = 'rgba(20,70,30,0.75)'; c.fillRect(mx0, my0, mw, mh);
      c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1; c.strokeRect(mx0, my0, mw, mh);
      c.beginPath(); c.moveTo(mx0 + mw / 2, my0); c.lineTo(mx0 + mw / 2, my0 + mh); c.stroke();
      const sx = mw / FW, sy = mh / FH;
      for (const T of m.teams) {
        c.fillStyle = T.kit.shirt;
        for (const p of T.players) if (p.state !== 'sent') { c.fillRect(mx0 + p.x * sx - 1.5, my0 + p.y * sy - 1.5, 3, 3); }
      }
      c.fillStyle = '#f4d03f'; c.fillRect(mx0 + m.ref.x * sx - 1.5, my0 + m.ref.y * sy - 1.5, 3, 3);
      c.fillStyle = '#fff'; c.beginPath(); c.arc(mx0 + m.ball.x * sx, my0 + m.ball.y * sy, 2.2, 0, 7); c.fill();
      c.globalAlpha = 1;
      // dicas
      c.textAlign = 'center'; c.font = 'bold 13px sans-serif';
      const hs = m.humanSide;
      let tip = null;
      if (m.subPlayer) tip = 'Você está no banco — entra aos ' + m.subAt + "'  (jogo acelerado)";
      else if (m.state === 'restart' && m.rs && m.rs.ready && m.isHumanCtrl(m.rs.taker)) {
        const nm = { free: 'Falta', corner: 'Escanteio', throw: 'Lateral', goalkick: 'Tiro de meta', penalty: 'Pênalti', kickoff: 'Saída de bola' }[m.rs.type];
        tip = nm + (this.touch ? ': mire com o analógico · PASSE ou CHUTE' : ': mire com a direção · PASSE (J) ou CHUTE (K)');
      } else if (hs != null && !m.lockedId && m.teams[hs].embalo >= 100 && m.teams[hs].horaH <= 0) tip = this.touch ? '⚡ HORA H pronta! Toque no ⚡' : '⚡ HORA H pronta! Aperte E';
      if (tip) {
        if (small) c.font = 'bold 12px sans-serif';
        const tw = c.measureText(tip).width + 20, tw2 = tw;
        const ty = small ? (tw2 < W - 520 ? 24 : 98 + mh) : H - mh - 34;
        c.fillStyle = 'rgba(0,0,0,0.6)'; this.rr(c, W / 2 - tw / 2, ty - 12, tw, 24, 6); c.fill();
        c.fillStyle = '#f9e79f'; c.fillText(tip, W / 2, ty);
      }
    }
    windArrow(w) {
      const a = Math.atan2(w.y, w.x);
      const arrows = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];
      return arrows[(Math.round(a / (Math.PI / 4)) + 8) % 8];
    }
  }
  CN.Renderer = Renderer;
})();
