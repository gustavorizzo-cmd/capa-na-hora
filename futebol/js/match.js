// Motor da partida: física, posse, chutes/passes, faltas, árbitro, regras
(function () {
  const CN = globalThis.CN, U = CN.U, D = CN.D;
  const FW = D.FW, FH = D.FH, CY = FH / 2, GH = D.GOAL_HALF, GZ = D.GOAL_H;
  const GRAV = 98;
  const STEP = 1 / 60;
  const GK_KITS = ['#f4d03f', '#48c9b0'];

  class Match {
    constructor(o) {
      this.o = o;
      this.mode = o.mode || 'quick'; // quick | tec | jog | arb | watch
      this.halfLen = o.halfLen || 150;
      this.weather = o.weather || 'sol';
      this.wind = { x: 0, y: 0 };
      if (this.weather === 'vento') {
        const a = U.rnd(0, Math.PI * 2), s = U.rnd(22, 40);
        this.wind = { x: Math.cos(a) * s, y: Math.sin(a) * s };
      }
      this.fric = this.weather === 'chuva' ? 0.72 : 1.0;
      this.ctrlMul = this.weather === 'chuva' ? 0.8 : 1;
      this.T = 0; this.time = 0; this.half = 1;
      this.addedMin = 0; this.addedReal = 0; this.stoppages = 0;
      this.timeScale = 1;
      this.feed = []; this.banners = []; this.sfxQ = [];
      this.tier = o.tier || 0;
      this.temperature = 18 + this.tier * 6;
      this.decisions = []; this.refPos = { sum: 0, n: 0 };
      this.goals = []; this.cardsLog = [];
      this.incSeq = 0; this.incCount = 0; this.shotSeq = 0;
      this.ball = { x: FW / 2, y: CY, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, owner: null, last: null, shot: null, pass: null, inNet: false };
      const r = o.referee || D.genReferee(this.tier);
      this.ref = Object.assign({ x: FW / 2, y: CY - 150, vx: 0, vy: 0, mx: 0, my: 0, sprint: false, stamina: 1 }, r, { human: !!o.refHuman });
      this.humanSide = o.humanSide == null ? null : o.humanSide;
      this.lockedId = o.lockedId || null;
      this.subAt = o.subAt || null; this.subPlayer = o.subPlayer || null;
      this.teams = [this.makeTeam(o.home, 0), this.makeTeam(o.away, 1)];
      // uniformes: visitante troca se as cores forem parecidas
      const h = this.teams[0], a = this.teams[1];
      h.kit = { shirt: h.club.c1, trim: h.club.c2 };
      a.kit = U.colorDist(h.club.c1, a.club.c1) < 140 ? { shirt: a.club.c2, trim: a.club.c1, alt: true } : { shirt: a.club.c1, trim: a.club.c2 };
      h.kit.gk = GK_KITS[0]; a.kit.gk = GK_KITS[1];
      this.offside = null; this.lines = [0.5, 0.5];
      this.pendingRef = null; this.incident = null;
      this.input = null;
      this.state = 'restart';
      this.setRestart('kickoff', 0, FW / 2, CY);
      this.stoppages = 0;
      this.say('Apita o árbitro! Começa o jogo.', true);
      this.sfx('whistle');
      if (this.subPlayer) this.timeScale = 3;
    }

    // ---------- construção ----------
    makeTeam(t, side) {
      const T = {
        side, dir: side === 0 ? 1 : -1, club: t.club, formation: t.formation || '4-4-2', score: 0,
        embalo: 0, horaH: 0, readyMsg: false,
        cards: (t.cards || []).map((id) => ({ id, used: false })), active: null, cardT: 0,
        human: !!t.human, ctrl: null, aggr: t.aggr || 0, aiThink: 5,
        stats: { pos: 0, sh: 0, sot: 0, pa: 0, paok: 0, fl: 0, ye: 0, re: 0, cor: 0, off: 0, tkl: 0 },
        bench: (t.bench || []).slice(), subs: 0, subLog: [],
      };
      const F = D.FORMATIONS[T.formation];
      T.players = t.lineup.map((pl, i) => this.makePlayer(pl, F[i], T, i));
      return T;
    }
    makePlayer(pl, slot, T, i) {
      let lvl = 0;
      if (this.o.humanSide != null && !T.human && this.mode !== 'jog') lvl = { facil: -7, normal: 0, dificil: 5 }[this.o.difficulty || 'normal'] || 0;
      const a = {};
      for (const k of D.ATTR) a[k] = U.clamp((pl.a[k] || 40) + lvl, 10, 99);
      const p = {
        id: pl.id, name: pl.name, num: pl.num || i + 1, pos: pl.pos, look: pl.look, uid: pl.uid, role: slot[0], sx: slot[1], sy: slot[2], a, side: T.side,
        x: 0, y: 0, vx: 0, vy: 0, fx: T.dir, fy: 0, mx: 0, my: 0, sprint: false, stamina: 1, state: 'ok', stT: 0,
        tackleCd: 0, kickCd: 0, think: Math.random() * 0.3, recvT: 0, yellow: 0, callT: 0, queued: null, charge: null,
        runT: 0, holdT: 0, dive: false, slideDone: false, assistBy: null,
        st: { g: 0, as: 0, sh: 0, sot: 0, pa: 0, paok: 0, tkl: 0, fl: 0, sv: 0, touches: 0 }, isGK: slot[0] === 'GOL',
      };
      const w = this.slotWorld(T, p, 0.5, 0.5, false, true);
      p.x = w.x; p.y = w.y;
      return p;
    }

    // ---------- coordenadas ----------
    fxOf(T, x) { return T.dir > 0 ? x / FW : 1 - x / FW; }
    xOf(T, f) { return T.dir > 0 ? f * FW : (1 - f) * FW; }
    oppGoalX(T) { return T.dir > 0 ? FW : 0; }
    ownGoalX(T) { return T.dir > 0 ? 0 : FW; }
    other(T) { return this.teams[1 - T.side]; }
    teamOf(p) { return this.teams[p.side]; }
    onPitch(T) { return T.players.filter((p) => p.state !== 'sent'); }
    inBox(T, x, y) { const f = this.fxOf(T, x) * FW; return f >= -5 && f < D.BOX_D && Math.abs(y - CY) < D.BOX_HALF; }
    possession() {
      const b = this.ball;
      if (b.owner) return b.owner.side;
      return b.last ? b.last.side : -1;
    }
    minute() {
      const base = (this.half - 1) * 45;
      if (this.time <= this.halfLen) return base + Math.floor((this.time / this.halfLen) * 45);
      return base + 45 + Math.ceil(((this.time - this.halfLen) / this.halfLen) * 45);
    }
    clockText() {
      const base = (this.half - 1) * 45;
      if (this.time <= this.halfLen) return base + Math.floor((this.time / this.halfLen) * 45) + "'";
      return base + 45 + '+' + Math.max(1, Math.ceil(((this.time - this.halfLen) / this.halfLen) * 45)) + "'";
    }
    attr(p, k) {
      const T = this.teams[p.side];
      let v = p.a[k];
      if (T.horaH > 0) v += 12;
      if (p.stamina < 0.35) v -= 6;
      if (T.active) {
        if (T.active.id === 'toque' && k === 'pas') v += 8;
        if (T.active.id === 'chuveirinho' && k === 'fis') v += 10;
      }
      return v;
    }
    maxSpeed(p, sprint) {
      const T = this.teams[p.side];
      let s = (p.isGK ? 54 : 56) + this.attr(p, 'vel') * 0.32;
      if (sprint && p.stamina > 0.1) s *= 1.28;
      if (this.ball.owner === p) s *= 0.9;
      if (T.horaH > 0) s *= 1.1;
      if (p.stamina < 0.3) s *= 0.9;
      if (p.isGK && p.dive) s *= 1.7;
      return s;
    }
    pressure(p) {
      let m = 999;
      for (const o of this.other(this.teams[p.side]).players) {
        if (o.state === 'sent') continue;
        const d = U.dist(o.x, o.y, p.x, p.y);
        if (d < m) m = d;
      }
      return m;
    }
    aggression(T) {
      let a = 0.12 + this.temperature / 230 + T.aggr + this.tier * 0.03;
      if (T.active && T.active.id === 'pressao') a += 0.1;
      if (this.half === 2 && T.score < this.other(T).score) a += 0.08;
      return a;
    }
    isHumanCtrl(p) {
      if (this.mode === 'arb' || this.mode === 'watch' || p.side !== this.humanSide) return false;
      if (this.lockedId) return p.id === this.lockedId;
      return this.teams[p.side].ctrl === p;
    }

    // posição tática de um jogador (formação + bloco que se move com a bola)
    slotWorld(T, p, bfx, bfy, att, kick) {
      let fx, fy;
      if (p.isGK) { fx = 0.03; fy = 0.5 + (bfy - 0.5) * 0.12; }
      else if (kick) { fx = Math.min(p.sx * 0.85 + 0.03, 0.46); fy = p.sy; }
      else {
        const c = T.active && T.active.id;
        let shift = (bfx - 0.5) * 0.42 + (att ? 0.11 : -0.04);
        let spread = att ? 1.12 : 0.88;
        if (c === 'pressao' && !att) shift += 0.1;
        if (c === 'retranca') { shift -= 0.1; spread *= 0.85; }
        fx = p.sx * spread + shift + 0.02;
        fy = 0.5 + (p.sy - 0.5) * (att ? 1.05 : c === 'retranca' ? 0.62 : 0.78) + (bfy - 0.5) * (att ? 0.18 : 0.32);
        if (!att) {
          if (p.role !== 'ATA' && p.role !== 'MEI') fx = Math.min(fx, bfx - 0.035);
          if (c === 'contra' && p.role === 'ATA') fx = Math.max(fx, 0.56);
          fx = Math.max(fx, bfx < 0.2 ? 0.04 : 0.1);
        } else {
          const line = this.lines[T.side];
          if (fx > line - 0.012) fx = line - 0.012;
        }
        fx = U.clamp(fx, 0.03, 0.97); fy = U.clamp(fy, 0.04, 0.96);
      }
      return { x: this.xOf(T, fx), y: fy * FH };
    }
    // linha de impedimento (em coordenadas do time atacante)
    computeLines() {
      for (const T of this.teams) {
        const O = this.other(T);
        const xs = this.onPitch(O).map((o) => this.fxOf(T, o.x)).sort((a, b) => b - a);
        const second = xs.length > 1 ? xs[1] : 0.5;
        this.lines[T.side] = Math.max(second, this.fxOf(T, this.ball.x), 0.5);
      }
    }

    // ---------- mensagens ----------
    say(text, big, color) {
      this.feed.push({ min: this.clockText(), text, t: this.T });
      if (this.feed.length > 40) this.feed.shift();
      if (big) this.banner(text, color);
    }
    banner(text, color, dur) { this.banners.push({ text, color: color || '#fff', t: 0, dur: dur || 2.2 }); if (this.banners.length > 3) this.banners.shift(); }
    sfx(n) { this.sfxQ.push(n); }

    // ---------- reinícios ----------
    setRestart(type, side, x, y) {
      const b = this.ball, T = this.teams[side];
      this.state = 'restart';
      this.pendingRef = null;
      b.owner = null; b.vx = b.vy = b.vz = 0; b.z = 0; b.spin = 0; b.shot = null; b.pass = null; b.inNet = false;
      this.offside = null; this.pkMode = false;
      if (type !== 'kickoff') this.stoppages++;
      if (type === 'goalkick') { x = this.xOf(T, 0.052); y = CY + (y < CY ? -45 : 45); }
      if (type === 'corner') { x = this.xOf(T, 1) - T.dir * 1; y = y < CY ? 1 : FH - 1; }
      if (type === 'penalty') { x = this.xOf(T, 1) - T.dir * D.PEN_SPOT; y = CY; }
      if (type === 'throw') { y = y < CY ? 0.5 : FH - 0.5; x = U.clamp(x, 5, FW - 5); }
      if (type === 'free') { x = U.clamp(x, 3, FW - 3); y = U.clamp(y, 3, FH - 3); }
      if (type === 'kickoff') { x = FW / 2; y = CY; }
      b.x = x; b.y = y;
      for (const tt of this.teams) for (const p of tt.players) {
        if (p.state !== 'sent') { p.state = 'ok'; p.stT = 0; }
        p.recvT = 0; p.charge = null; p.queued = null; p.dive = false; p.holdT = 0;
      }
      const act = this.onPitch(T);
      let tk = null;
      if (type === 'goalkick') tk = act.find((p) => p.isGK);
      else if (type === 'penalty') tk = act.filter((p) => !p.isGK).sort((a, c) => c.a.chu - a.a.chu)[0];
      else if (type === 'kickoff') tk = act.filter((p) => !p.isGK).sort((a, c) => c.sx - a.sx || Math.abs(a.sy - 0.5) - Math.abs(c.sy - 0.5))[0];
      else tk = act.filter((p) => !p.isGK).sort((a, c) => U.dist(a.x, a.y, x, y) - U.dist(c.x, c.y, x, y))[0];
      // carreira de jogador: se você for o mais perto, você cobra
      if (this.lockedId && side === this.humanSide && ['throw', 'free', 'corner'].includes(type)) {
        const me = act.find((p) => p.id === this.lockedId);
        if (me && U.dist(me.x, me.y, x, y) < 160) tk = me;
      }
      if (!tk) tk = act[0];
      let din;
      if (type === 'throw') din = [0, y < CY ? 1 : -1];
      else if (type === 'corner') din = U.norm(this.xOf(T, 1) - T.dir * D.PEN_SPOT - x, CY - y);
      else if (type === 'free') din = U.norm(this.oppGoalX(T) - x, CY - y);
      else din = [T.dir, 0];
      if (type === 'kickoff') {
        for (const tt of this.teams) for (const p of this.onPitch(tt)) {
          const w = this.slotWorld(tt, p, 0.5, 0.5, false, true);
          p.x = w.x; p.y = w.y; p.vx = p.vy = 0; p.fx = tt.dir; p.fy = 0;
        }
      }
      tk.x = b.x - din[0] * 8; tk.y = b.y - din[1] * 8; tk.vx = tk.vy = 0; tk.fx = din[0]; tk.fy = din[1];
      if (type === 'penalty') this.arrangePenalty(T, tk);
      b.owner = tk; b.last = tk;
      this.rs = { type, side, x, y, t: 0, wait: 0, taker: tk, freeze: type === 'penalty' };
      if (this.humanSide === side && !this.lockedId) T.ctrl = tk;
    }
    arrangePenalty(T, tk) {
      const O = this.other(T);
      for (const tt of this.teams) for (const p of this.onPitch(tt)) {
        if (p === tk) continue;
        if (p.isGK && tt === O) { p.x = this.xOf(O, 0.004); p.y = CY; p.vx = p.vy = 0; continue; }
        if (p.isGK) continue;
        p.x = this.xOf(T, 1 - (D.BOX_D + U.rnd(15, 90)) / FW);
        p.y = CY + U.rnd(-220, 220); p.vx = p.vy = 0;
      }
      const gk = this.onPitch(O).find((p) => p.isGK);
      if (gk) gk.pkGuess = Math.random() < 0.2 ? 0 : U.pick([-1, 1]);
    }
    updateRestart(dt) {
      const rs = this.rs, b = this.ball, tk = rs.taker;
      rs.t += dt;
      if (tk.state === 'sent') { this.setRestart(rs.type, rs.side, rs.x, rs.y); return; }
      b.owner = tk; b.x = rs.x; b.y = rs.y; b.z = 0;
      tk.vx = tk.vy = 0;
      const ready = rs.t > (rs.type === 'kickoff' ? 1.2 : rs.type === 'penalty' ? 1.6 : 1.0);
      rs.ready = ready;
      if (!ready) return;
      if (this.isHumanCtrl(tk)) {
        rs.wait += dt;
        if (rs.wait > 8) CN.AI.restartKick(this, tk);
      } else CN.AI.restartKick(this, tk);
    }

    // ---------- chutes e passes ----------
    kick(p, vx, vy, vz, spin, kind, recv) {
      const b = this.ball, T = this.teams[p.side];
      const wasRestart = this.state === 'restart' ? this.rs.type : null;
      if (this.state === 'restart') { this.state = 'play'; this.rs = null; }
      b.owner = null; b.vx = vx; b.vy = vy; b.vz = vz; b.spin = spin || 0; b.z = Math.max(b.z, vz > 0 ? 0.5 : 0);
      b.last = p; p.kickCd = 0.3; p.charge = null; b.shot = null; b.pass = null;
      this.kickSeq = (this.kickSeq || 0) + 1; this.kicker = p; // usado só pela animação 3D
      this.pkMode = wasRestart === 'penalty';
      if (kind === 'shot') {
        b.shot = { p, id: ++this.shotSeq, tried: new Set() };
        T.stats.sh++; p.st.sh++;
        this.sfx('kick');
      } else {
        b.pass = { p, recv: recv || null, t: this.T };
        T.stats.pa++; p.st.pa++;
        if (recv) recv.recvT = 2.5;
        this.sfx('pass');
      }
      if (!wasRestart || !['throw', 'goalkick', 'corner'].includes(wasRestart)) this.snapOffside(p);
      else this.offside = null;
      if (recv && this.humanSide === p.side && !this.lockedId && this.mode !== 'arb' && !recv.isGK) T.ctrl = recv;
    }
    snapOffside(p) {
      const T = this.teams[p.side], O = this.other(T);
      const xs = this.onPitch(O).map((o) => this.fxOf(T, o.x)).sort((a, b) => b - a);
      const line = Math.max(xs.length > 1 ? xs[1] : 0.5, this.fxOf(T, this.ball.x), 0.5);
      const ids = new Set();
      for (const q of this.onPitch(T)) if (q !== p && this.fxOf(T, q.x) > line + 0.004) ids.add(q.id);
      this.offside = { side: p.side, ids };
    }
    passPoint(p, tx, ty, lob, recv) {
      const b = this.ball, T = this.teams[p.side];
      const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy) || 1;
      const pas = this.attr(p, 'pas');
      let err = ((1 - pas / 100) * 0.2 + d / 9000) * (this.pressure(p) < 20 ? 1.5 : 1) * (lob ? 1.3 : 1) * U.rnd(-1, 1);
      if (T.active && T.active.id === 'toque') err *= 0.5;
      const ang = Math.atan2(dy, dx) + err;
      if (!lob) {
        const v = U.clamp(d * this.fric + 85, 110, 340);
        this.kick(p, Math.cos(ang) * v, Math.sin(ang) * v, 0, 0, 'pass', recv);
      } else {
        const t = U.clamp(d / 230, 0.55, 2.0);
        const hsp = (d * 0.9) / t;
        this.kick(p, Math.cos(ang) * hsp, Math.sin(ang) * hsp, (GRAV * t) / 2, 0, 'pass', recv);
      }
    }
    passTo(p, r, lob) {
      const d = U.dist(p.x, p.y, r.x, r.y);
      const t = d / (lob ? 230 : 260);
      let tx = r.x + r.vx * t * 0.8, ty = r.y + r.vy * t * 0.8;
      tx = U.clamp(tx, 5, FW - 5); ty = U.clamp(ty, 5, FH - 5);
      this.passPoint(p, tx, ty, lob, r);
    }
    shoot(p, power, aimY, finesse) {
      const b = this.ball, T = this.teams[p.side];
      const gx = this.oppGoalX(T);
      const ty = CY + U.clamp(aimY, -1, 1) * 30;
      const d = U.dist(b.x, b.y, gx, ty) || 1;
      const chu = this.attr(p, 'chu');
      const v = (finesse ? 200 + power * 120 : 240 + power * 200) * (0.82 + chu / 450);
      let err = ((1 - chu / 100) * 0.2 + d / 6000 + (power > 0.85 && !finesse ? (power - 0.85) * 0.4 : 0) + (this.pressure(p) < 18 ? 0.04 : 0) + (p.stamina < 0.3 ? 0.03 : 0)) * (finesse ? 0.7 : 1) * U.rnd(-1, 1);
      let ang = Math.atan2(ty - b.y, gx - b.x) + err;
      let spin = 0;
      if (finesse) {
        const ny = (gx - b.x) / d;
        let s = Math.sign(ty - CY) || U.pick([-1, 1]);
        const th = -s * Math.sign(ny || 1) * 0.13;
        ang -= th;
        spin = (2 * th * v) / d;
      }
      const lift = (finesse ? 25 + power * 35 : 15 + power * power * 65) * U.clamp(d / 220, 0.4, 1.3) + U.rnd(0, 10);
      this.kick(p, Math.cos(ang) * v, Math.sin(ang) * v, lift, spin, 'shot');
    }
    // ação do humano (passe/lançamento/chute) — direção do analógico ou para onde o jogador olha
    humanAction(p, kind, o) {
      let dx = o.dx, dy = o.dy;
      if (Math.hypot(dx, dy) < 0.2) { dx = p.fx; dy = p.fy; }
      [dx, dy] = U.norm(dx, dy);
      if (kind === 'shot') { this.shoot(p, o.power, o.aimY, o.finesse); return; }
      const lob = kind === 'lob';
      const r = this.pickReceiver(p, dx, dy, lob, o.power || 0);
      if (r) this.passTo(p, r, lob);
      else {
        const dist = lob ? 180 + (o.power || 0.5) * 320 : 110 + (o.power || 0) * 200;
        this.passPoint(p, U.clamp(p.x + dx * dist, 5, FW - 5), U.clamp(p.y + dy * dist, 5, FH - 5), lob, null);
      }
    }
    pickReceiver(p, dx, dy, lob, power) {
      const T = this.teams[p.side];
      let best = null, bs = -1e9;
      const want = lob ? 200 + power * 380 : 150;
      for (const r of this.onPitch(T)) {
        if (r === p || r.state !== 'ok') continue;
        const vx = r.x - p.x, vy = r.y - p.y, d = Math.hypot(vx, vy);
        if (d < 25 || d > 620) continue;
        const cos = (vx * dx + vy * dy) / d;
        if (cos < 0.72) continue;
        if (r.isGK && cos < 0.95) continue;
        const s = cos * 2 - Math.abs(d - want) / 500;
        if (s > bs) { bs = s; best = r; }
      }
      return best;
    }

    // ---------- posse de bola ----------
    receiveBook(p) {
      const b = this.ball, T = this.teams[p.side];
      if (this.offside) {
        if (this.offside.side === p.side && this.offside.ids.has(p.id)) { this.callOffside(p); return false; }
        this.offside = null;
      }
      if (b.pass && b.pass.p.side === p.side && b.pass.p !== p) {
        T.stats.paok++; b.pass.p.st.paok++; this.addEmbalo(T, 2);
        p.assistBy = b.pass.p;
      } else if (!(b.last && b.last.side === p.side)) p.assistBy = null;
      else if (b.last !== p) p.assistBy = b.last;
      return true;
    }
    gain(p) {
      const b = this.ball, T = this.teams[p.side];
      if (!this.receiveBook(p)) return;
      b.owner = p; b.last = p; b.shot = null; b.pass = null; b.spin = 0; b.z = 0; b.vz = 0;
      p.recvT = 0; p.holdT = 0; this.pkMode = false; p.st.touches++;
      if (this.humanSide === p.side && !this.lockedId && this.mode !== 'arb' && !p.isGK) T.ctrl = p;
      if (p.queued && this.T - p.queued.t < 0.55) {
        const q = p.queued; p.queued = null;
        const inp = this.input || { mx: 0, my: 0 };
        this.humanAction(p, q.kind, { dx: inp.mx, dy: inp.my, power: q.power, aimY: inp.my, finesse: q.finesse });
      }
    }
    checkPossession() {
      const b = this.ball;
      if (b.owner || b.inNet) return;
      let best = null, bd = 1e9;
      for (const T of this.teams) for (const p of T.players) {
        if (p.state !== 'ok' || p.kickCd > 0) continue;
        const gkBox = p.isGK && this.inBox(T, p.x, p.y);
        const r = gkBox ? 15 : 10, zr = gkBox ? 32 : 12;
        // chute em direção ao gol: quem resolve é a defesa do goleiro (gkSaves)
        if (gkBox && b.shot && b.shot.p.side !== p.side && Math.hypot(b.vx, b.vy) > 150) continue;
        const d = U.dist(p.x, p.y, b.x, b.y);
        if (d < r && b.z < zr && d < bd) { best = p; bd = d; }
      }
      if (!best) { this.checkHeader(); return; }
      const p = best, T = this.teams[p.side];
      const gkBox = p.isGK && this.inBox(T, p.x, p.y);
      const rel = U.len(b.vx - p.vx, b.vy - p.vy);
      const lim = (130 + this.attr(p, 'dri') * 1.7) * this.ctrlMul;
      if (!gkBox && rel > lim && Math.random() < 0.65) {
        // desvio (domínio ruim / bloqueio)
        if (b.shot && b.shot.p.side !== p.side) this.say('Bloqueio de ' + p.name + '!');
        if (!this.receiveBook(p)) return;
        if (Math.random() < 0.4) { b.vx *= 0.5; b.vy = b.vy * 0.5 + U.rnd(-130, 130); }
        else { b.vx = -b.vx * 0.25 + U.rnd(-50, 50); b.vy = b.vy * 0.35 + U.rnd(-50, 50); }
        b.vz = Math.abs(b.vz) * 0.3 + U.rnd(0, 20);
        b.last = p; b.spin = 0; b.shot = null; b.pass = null; p.kickCd = 0.25;
        return;
      }
      if (gkBox && b.shot && b.shot.p.side !== p.side) {
        this.teams[b.shot.p.side].stats.sot++; b.shot.p.st.sot++; p.st.sv++; this.addEmbalo(T, 5);
        this.say('Defesa de ' + p.name + '.');
      }
      this.gain(p);
    }
    checkHeader() {
      const b = this.ball;
      if (b.z < 12 || b.z > 32) return;
      let best = null, bd = 12;
      for (const T of this.teams) for (const p of T.players) {
        if (p.state !== 'ok' || p.kickCd > 0 || p.isGK) continue;
        const d = U.dist(p.x, p.y, b.x, b.y);
        if (d < bd) { bd = d; best = p; }
      }
      if (!best) return;
      const p = best, T = this.teams[p.side];
      if (!this.receiveBook(p)) return;
      const fx = this.fxOf(T, p.x);
      const gx = this.oppGoalX(T);
      const fis = this.attr(p, 'fis');
      p.st.touches++;
      if (fx > 0.78 && Math.abs(p.y - CY) < 200) {
        const ty = CY + U.rnd(-30, 30);
        const ang = Math.atan2(ty - p.y, gx - p.x) + (1 - fis / 100) * 0.25 * U.rnd(-1, 1);
        const v = 180 + fis * 1.4;
        b.z = 18;
        this.kick(p, Math.cos(ang) * v, Math.sin(ang) * v, -15, 0, 'shot');
        this.say('Cabeçada de ' + p.name + '!');
      } else if (fx < 0.4) {
        const a = U.rnd(-0.6, 0.6);
        this.kick(p, T.dir * Math.cos(a) * 200, Math.sin(a) * 200, 60, 0, 'pass');
      } else {
        const r = CN.AI.bestPass(this, T, p);
        if (r) this.passTo(p, r.r, false);
        else this.kick(p, T.dir * 150, U.rnd(-60, 60), 20, 0, 'pass');
      }
    }
    callOffside(p) {
      const T = this.teams[p.side];
      T.stats.off++;
      this.say('Impedimento de ' + p.name + '.', true, '#f9e79f');
      this.sfx('whistle');
      this.setRestart('free', 1 - p.side, p.x, p.y);
    }

    // ---------- desarmes e faltas ----------
    tryTackle(p, slide) {
      if (p.tackleCd > 0 || p.state !== 'ok' || p.isGK) return;
      const b = this.ball, own = b.owner, T = this.teams[p.side];
      if (slide) {
        const sp = this.weather === 'chuva' ? 170 : 140;
        p.state = 'slide'; p.stT = 0.5; p.vx = p.fx * sp; p.vy = p.fy * sp; p.tackleCd = 1.4; p.slideDone = false;
        return;
      }
      p.tackleCd = 0.7;
      if (!own || own.side === p.side || own.isGK) return;
      const d = U.dist(p.x, p.y, own.x, own.y);
      if (d > 20) return;
      const behind = (own.fx * (p.x - own.x) + own.fy * (p.y - own.y)) / (d || 1) < -0.3;
      const pWin = U.clamp(0.42 + (this.attr(p, 'def') - this.attr(own, 'dri')) / 120 - (behind ? 0.15 : 0), 0.1, 0.85);
      if (Math.random() < pWin) {
        p.st.tkl++; T.stats.tkl++; this.addEmbalo(T, 4);
        this.offside = null;
        if (Math.random() < 0.55) { b.owner = null; this.gain(p); }
        else { b.owner = null; b.last = p; b.vx = p.fx * 70 + U.rnd(-40, 40); b.vy = p.fy * 70 + U.rnd(-40, 40); own.kickCd = 0.4; }
      } else {
        const aggr = this.aggression(T);
        const foulP = (behind ? 0.6 : 0.26) * (0.6 + aggr);
        if (Math.random() < foulP) this.foul(p, own, U.rnd(0.12, 0.55) + (behind ? 0.2 : 0) + aggr * 0.2, behind, 'desarme');
      }
    }
    slideCheck(p) {
      if (p.slideDone) return;
      const b = this.ball, own = b.owner, T = this.teams[p.side];
      const db = U.dist(p.x + p.fx * 6, p.y + p.fy * 6, b.x, b.y);
      if (db < 10 && b.z < 8 && (!own || (own.side !== p.side && !own.isGK))) {
        b.owner = null; b.vx = p.fx * U.rnd(90, 160) + U.rnd(-30, 30); b.vy = p.fy * U.rnd(90, 160) + U.rnd(-30, 30);
        b.last = p; b.shot = null; b.pass = null; p.slideDone = true; this.offside = null;
        if (own) { p.st.tkl++; T.stats.tkl++; this.addEmbalo(T, 4); own.kickCd = 0.4; }
        return;
      }
      if (own && own.side !== p.side && !own.isGK) {
        const dp = U.dist(p.x, p.y, own.x, own.y);
        if (dp < 13) {
          p.slideDone = true;
          const behind = (own.fx * (p.x - own.x) + own.fy * (p.y - own.y)) / (dp || 1) < -0.3;
          this.foul(p, own, U.rnd(0.35, 0.8) + (behind ? 0.25 : 0) + this.aggression(T) * 0.15, behind, 'carrinho');
        }
      }
    }
    foul(off, vic, sev, behind, kind) {
      const b = this.ball;
      if (b.owner === vic) { b.owner = null; b.vx = vic.vx * 0.7 + U.rnd(-20, 20); b.vy = vic.vy * 0.7 + U.rnd(-20, 20); b.last = off; }
      vic.state = 'down'; vic.stT = 1.3;
      const OT = this.teams[off.side];
      const inc = { id: ++this.incSeq, truth: 'foul', sev: U.clamp(sev, 0, 1.15), x: vic.x, y: vic.y, off, vic, behind, kind, inBox: this.inBox(OT, vic.x, vic.y), dogso: this.isDogso(off, vic), min: this.clockText() };
      this.processIncident(inc);
    }
    dive(vic) {
      const b = this.ball, O = this.other(this.teams[vic.side]);
      let near = null, nd = 1e9;
      for (const o of this.onPitch(O)) { const d = U.dist(o.x, o.y, vic.x, vic.y); if (d < nd) { nd = d; near = o; } }
      if (!near) return;
      if (b.owner === vic) { b.owner = null; b.vx = vic.vx * 0.6; b.vy = vic.vy * 0.6; }
      vic.state = 'down'; vic.stT = 1.2;
      const OT = this.teams[near.side];
      const inc = { id: ++this.incSeq, truth: 'dive', sev: 0, x: vic.x, y: vic.y, off: near, vic, behind: false, kind: 'queda', inBox: this.inBox(OT, vic.x, vic.y), dogso: false, min: this.clockText() };
      this.processIncident(inc);
    }
    isDogso(off, vic) {
      const VT = this.teams[vic.side], OT = this.teams[off.side];
      const fx = this.fxOf(VT, vic.x);
      if (fx < 0.62) return false;
      if (U.dist(vic.x, vic.y, this.oppGoalX(VT), CY) > 380) return false;
      for (const d of this.onPitch(OT)) if (d !== off && !d.isGK && this.fxOf(VT, d.x) > fx - 0.01) return false;
      return true;
    }
    processIncident(inc) {
      this.incCount++;
      if (this.ref.human) this.openIncident(inc);
      else this.aiRef(inc);
    }
    // ---------- árbitro IA ----------
    aiRef(inc) {
      const r = this.ref;
      const d = U.dist(r.x, r.y, inc.x, inc.y);
      const q = U.clamp((r.visao / 100) * 1.15 - d / 900, 0.08, 0.97);
      const seen = Math.random() < q;
      const bias = r.caseiro * (inc.vic.side === 0 ? 1 : -1) * 0.25;
      let dec = 'seguir';
      if (inc.truth === 'dive') {
        if (seen) dec = Math.random() < 0.3 + r.rigor * 0.5 ? 'simulacao' : 'seguir';
        else dec = Math.random() < 0.55 + bias ? 'falta' : 'seguir';
      } else {
        let s = seen ? inc.sev + U.rnd(-0.08, 0.08) : inc.sev * U.rnd(0.3, 1.1);
        s += bias;
        const tf = 0.3 - r.rigor * 0.15, ty = 0.74 - r.rigor * 0.18, tr = 0.97 - r.rigor * 0.08;
        if (s >= tf) dec = 'falta';
        if (s >= ty) dec = 'amarelo';
        if (s >= tr || (inc.dogso && seen && s >= tf)) dec = 'vermelho';
        if (!seen && Math.random() < 0.35) dec = 'seguir';
      }
      if (dec === 'seguir') { this.applyDecision(inc, 'seguir'); return; }
      this.pendingRef = { inc, dec, t: 0.8 };
    }
    resolvePendingRef() {
      const pr = this.pendingRef; this.pendingRef = null;
      if (!pr) return;
      const { inc, dec } = pr;
      const own = this.ball.owner, VT = this.teams[inc.vic.side];
      if (dec !== 'simulacao' && dec !== 'vermelho' && !inc.inBox && own && own.side === VT.side && own !== inc.vic && this.fxOf(VT, own.x) > 0.5 && this.state === 'play') {
        this.say('Vantagem!', true, '#aed6f1');
        this.teams[inc.off.side].stats.fl++; inc.off.st.fl++;
        if (dec === 'amarelo') this.card(inc.off, 'Y');
        return;
      }
      this.applyDecision(inc, dec);
    }
    applyDecision(inc, dec) {
      const off = inc.off, vic = inc.vic, VT = this.teams[vic.side], OT = this.teams[off.side];
      switch (dec) {
        case 'seguir':
          if (inc.truth === 'foul' && inc.sev > 0.45) { this.temperature += 8; if (inc.sev > 0.6) this.say('A torcida pede falta!'); }
          break;
        case 'vantagem':
          this.say('Vantagem!', true, '#aed6f1');
          OT.stats.fl++; off.st.fl++;
          break;
        case 'falta': case 'amarelo': case 'vermelho':
          OT.stats.fl++; off.st.fl++;
          this.sfx('whistle');
          this.temperature += inc.truth === 'dive' ? 10 : -3;
          this.addEmbalo(VT, 3);
          if (dec === 'amarelo') this.card(off, 'Y');
          if (dec === 'vermelho') this.card(off, 'R');
          if (inc.inBox) { this.say('PÊNALTI!', true, '#f5b041'); this.setRestart('penalty', VT.side); }
          else { this.say('Falta de ' + off.name + '.'); this.setRestart('free', VT.side, inc.x, inc.y); }
          break;
        case 'simulacao':
          this.sfx('whistle');
          this.say('Simulação de ' + vic.name + '!', true, '#f9e79f');
          this.card(vic, 'Y');
          this.temperature += inc.truth === 'dive' ? -4 : 12;
          this.setRestart('free', OT.side, inc.x, inc.y);
          break;
      }
      this.temperature = U.clamp(this.temperature, 0, 100);
    }
    card(p, c) {
      const T = this.teams[p.side];
      if (c === 'Y') {
        p.yellow++; T.stats.ye++;
        this.cardsLog.push({ side: p.side, name: p.name, c: 'Y', min: this.clockText(), id: p.id });
        if (p.yellow >= 2) { this.say('Segundo amarelo! ' + p.name + ' expulso.', true, '#e74c3c'); this.sendOff(p); }
        else this.say('🟨 Amarelo para ' + p.name, true, '#f4d03f');
      } else {
        T.stats.re++;
        this.cardsLog.push({ side: p.side, name: p.name, c: 'R', min: this.clockText(), id: p.id });
        this.say('🟥 Vermelho direto! ' + p.name + ' expulso.', true, '#e74c3c');
        this.sendOff(p);
      }
    }
    sendOff(p) {
      const T = this.teams[p.side], b = this.ball;
      p.state = 'sent'; p.red = true;
      if (b.owner === p) b.owner = null;
      p.x = FW / 2; p.y = -30;
      if (p.isGK) {
        const cand = this.onPitch(T).filter((q) => !q.isGK).sort((a, c) => a.sx - c.sx)[0];
        if (cand) { cand.isGK = true; cand.role = 'GOL'; cand.sx = 0.03; cand.sy = 0.5; cand.a.gol = 30; }
      }
      if (T.ctrl === p) T.ctrl = null;
    }

    // ---------- árbitro humano ----------
    openIncident(inc) {
      const r = this.ref;
      const d = U.dist(r.x, r.y, inc.x, inc.y);
      let q = U.clamp(1.15 - d / 380, 0.05, 1);
      // jogadores na frente atrapalham a visão
      let block = 0;
      for (const T of this.teams) for (const p of this.onPitch(T)) {
        if (p === inc.off || p === inc.vic) continue;
        const s = U.segDist(p.x, p.y, r.x, r.y, inc.x, inc.y);
        if (s.d < 7 && s.t > 0.1 && s.t < 0.9) block++;
      }
      if (block) q *= Math.pow(0.75, Math.min(block, 3));
      inc.q = q;
      inc.hint = this.refHint(inc, q);
      this.incident = inc;
      this.state = 'incident'; this.incT = 8;
      this.sfx('crowd');
    }
    sevText(s) {
      if (s < 0.25) return 'Contato leve, quase nada.';
      if (s < 0.5) return 'Houve contato. Falta comum.';
      if (s < 0.75) return 'Entrada dura e imprudente.';
      if (s < 0.95) return 'Entrada muito forte, sem medir as consequências!';
      return 'Entrada violenta, sem chance na bola!';
    }
    refHint(inc, q) {
      const vis = q >= 0.7 ? 'Clara' : q >= 0.35 ? 'Parcial' : 'Ruim';
      const extra = inc.inBox ? ' Lance dentro da área.' : '';
      if (q < 0.35) return { vis, txt: 'Você estava longe ou encoberto. Não deu pra ver direito.' + extra };
      const noise = (1 - q) * 0.5;
      let txt;
      if (inc.truth === 'dive') {
        if (Math.random() < q * 0.9) txt = 'O jogador foi ao chão… parece que não houve toque.';
        else txt = this.sevText(U.rnd(0.2, 0.5));
      } else {
        txt = this.sevText(U.clamp(inc.sev + U.rnd(-noise, noise), 0, 1.1));
        if (inc.behind && Math.random() < q) txt += ' Por trás.';
        if (inc.dogso && Math.random() < q) txt += ' Era o último homem!';
      }
      return { vis, txt: txt + extra };
    }
    expected(inc) {
      if (inc.truth === 'dive') return 'simulacao';
      const s = inc.sev;
      if (s < 0.25) return 'leve';
      if (inc.dogso || s >= 0.95) return 'vermelho';
      if (s >= 0.72) return 'amarelo';
      return 'falta';
    }
    refDecide(dec, timeout) {
      const inc = this.incident;
      if (!inc) return;
      this.incident = null; this.state = 'play';
      const exp = this.expected(inc);
      const TABLE = {
        simulacao: { simulacao: 2, seguir: 1, vantagem: 0, falta: 0, amarelo: -1, vermelho: -1 },
        leve: { seguir: 2, vantagem: 2, falta: 1, amarelo: 0, vermelho: -1, simulacao: 0 },
        falta: { falta: 2, vantagem: 2, amarelo: 1, seguir: 0, vermelho: -1, simulacao: -1 },
        amarelo: { amarelo: 2, falta: 1, vantagem: 1, vermelho: 0, seguir: 0, simulacao: -1 },
        vermelho: { vermelho: 2, amarelo: 1, falta: 0, vantagem: 0, seguir: -1, simulacao: -1 },
      };
      if (exp === 'falta' || exp === 'amarelo') {
        // vantagem só vale se o time ainda tiver a bola
        const own = this.ball.owner;
        if (!(own && own.side === inc.vic.side && own !== inc.vic)) { TABLE.falta.vantagem = 0; TABLE.amarelo.vantagem = 0; }
      }
      const pts = TABLE[exp][dec];
      const truthTxt = inc.truth === 'dive' ? 'Replay: foi simulação, não houve contato.' : 'Replay: ' + this.sevText(inc.sev) + (inc.dogso ? ' (último homem)' : '');
      const NAMES = { seguir: 'Seguir', vantagem: 'Vantagem', falta: 'Falta', amarelo: 'Amarelo', vermelho: 'Vermelho', simulacao: 'Simulação' };
      const EXP = { simulacao: 'amarelo por simulação', leve: 'seguir o jogo', falta: 'falta', amarelo: 'falta + amarelo', vermelho: 'falta + vermelho' };
      this.decisions.push({ min: inc.min, exp, dec, pts, truth: inc.truth, sev: inc.sev, off: inc.off.name, vic: inc.vic.name, q: inc.q, timeout: !!timeout, expTxt: EXP[exp], decTxt: NAMES[dec] });
      if (pts >= 2) this.banner('✔ Boa decisão!', '#58d68d', 1.6);
      else if (pts === 1) this.banner('≈ Aceitável', '#f4d03f', 1.6);
      else { this.banner('✘ Errou! ' + truthTxt, '#ec7063', 3); this.temperature += 10; this.sfx('boo'); }
      this.feed.push({ min: inc.min, text: truthTxt, t: this.T });
      this.applyDecision(inc, dec);
    }

    // ---------- embalo / hora H / cartas ----------
    addEmbalo(T, v) {
      if (T.horaH > 0) return;
      T.embalo = Math.min(100, T.embalo + v);
      if (T.embalo >= 100 && !T.readyMsg) {
        T.readyMsg = true;
        if (T.side === this.humanSide && !this.lockedId) this.banner('⚡ HORA H disponível! (E)', '#f9e79f');
      }
    }
    activateHora(T) {
      if (T.embalo < 100 || T.horaH > 0) return false;
      T.horaH = 12; T.embalo = 0; T.readyMsg = false;
      this.say('⚡ HORA H do ' + T.club.short + '!', true, '#f5b041');
      this.sfx('hora');
      return true;
    }
    playCard(T, i) {
      const c = T.cards[i];
      if (!c || c.used || T.active) return false;
      c.used = true; T.active = { id: c.id }; T.cardT = D.CARD_TIME;
      const cd = D.CARDS[c.id];
      this.say(cd.icon + ' ' + cd.nome + ' — ' + T.club.short, true, '#d6eaf8');
      return true;
    }

    // ---------- substituições ----------
    substitute(side, outP, inPl) {
      const T = this.teams[side];
      if (T.subs >= 5 || outP.state === 'sent') return false;
      const idx = T.players.indexOf(outP);
      if (idx < 0) return false;
      const slot = [outP.role, outP.sx, outP.sy];
      const np = this.makePlayer(inPl, slot, T, idx);
      np.x = outP.x; np.y = outP.y; np.isGK = outP.isGK;
      if (np.isGK && inPl.pos !== 'GOL') np.a.gol = Math.min(np.a.gol, 30);
      if (this.ball.owner === outP) this.ball.owner = np;
      if (T.ctrl === outP) T.ctrl = np;
      T.players[idx] = np;
      T.bench = T.bench.filter((b) => b.id !== inPl.id);
      T.subs++;
      T.subLog.push({ out: outP, in: np, min: this.clockText() });
      this.say('🔁 Sai ' + outP.name + ', entra ' + np.name + ' (' + T.club.short + ')');
      return np;
    }

    // ---------- controle humano ----------
    applyHuman(inp, dt) {
      if (!inp) return;
      if (this.mode === 'arb') {
        const r = this.ref;
        r.mx = inp.mx; r.my = inp.my; r.sprint = inp.sprint;
        return;
      }
      if (this.humanSide == null) return;
      const T = this.teams[this.humanSide];
      if (inp.down.hora) this.activateHora(T);
      if (!this.lockedId) {
        if (inp.down.c1) this.playCard(T, 0);
        if (inp.down.c2) this.playCard(T, 1);
        if (inp.down.c3) this.playCard(T, 2);
      }
      let p;
      if (this.lockedId) p = T.players.find((q) => q.id === this.lockedId && q.state !== 'sent');
      else {
        if (!T.ctrl || T.ctrl.state === 'sent') T.ctrl = this.nearestTo(T, this.ball.x, this.ball.y, true);
        p = T.ctrl;
      }
      if (!p) return;
      const b = this.ball;
      if (this.state === 'goal' || this.state === 'incident') { p.mx = inp.mx; p.my = inp.my; return; }
      p.mx = inp.mx; p.my = inp.my; p.sprint = inp.sprint;
      // troca de jogador / pedir bola
      if (inp.down.swit) {
        if (this.lockedId) { p.callT = 2; this.banner('🙋 Pedindo a bola!', '#d6eaf8', 1); }
        else {
          const n = this.nearestTo(T, b.x, b.y, true, p);
          if (n) T.ctrl = n;
          p = T.ctrl; p.mx = inp.mx; p.my = inp.my; p.sprint = inp.sprint;
        }
      } else if (!this.lockedId && (!b.owner || b.owner.side !== T.side) && this.state === 'play') {
        const n = this.nearestTo(T, b.x, b.y, true);
        const dc = U.dist(p.x, p.y, b.x, b.y), dn = n ? U.dist(n.x, n.y, b.x, b.y) : 1e9;
        if (n && n !== p && dc > 200 && dn < dc * 0.6 && !(b.pass && b.pass.recv === p)) T.ctrl = n;
        p = T.ctrl; p.mx = inp.mx; p.my = inp.my; p.sprint = inp.sprint;
      }
      const isOwner = b.owner === p;
      const restartReady = this.state !== 'restart' || (this.rs && this.rs.ready && this.rs.taker === p);
      if (isOwner && Math.hypot(inp.mx, inp.my) > 0.2 && this.state === 'restart') { const [nx, ny] = U.norm(inp.mx, inp.my); p.fx = nx; p.fy = ny; }
      // passe
      if (inp.down.pass) {
        if (isOwner) { if (restartReady) p.charge = { k: 'pass', t: 0 }; }
        else if (!b.owner && U.dist(p.x, p.y, b.x, b.y) < 40) p.queued = { kind: 'pass', t: this.T, power: 0.2 };
        else if (b.owner && b.owner.side !== p.side) this.tryTackle(p, false);
      }
      if (inp.down.shoot) {
        if (isOwner) { if (restartReady) p.charge = { k: 'shot', t: 0 }; }
        else if (!b.owner && U.dist(p.x, p.y, b.x, b.y) < 40) p.queued = { kind: 'shot', t: this.T, power: 0.75, finesse: inp.sprint };
        else if (b.owner && b.owner.side !== p.side) this.tryTackle(p, true);
      }
      if (p.charge) {
        p.charge.t += dt;
        if (!isOwner) p.charge = null;
        else if (p.charge.k === 'pass' && (inp.up.pass || !inp.pass)) {
          const lob = p.charge.t > 0.28;
          const power = Math.min(1, p.charge.t / 1.0);
          p.charge = null;
          this.humanAction(p, lob ? 'lob' : 'pass', { dx: inp.mx, dy: inp.my, power });
        } else if (p.charge && p.charge.k === 'shot' && (inp.up.shoot || !inp.shoot || p.charge.t > 1.3)) {
          const power = Math.min(1, p.charge.t / 0.9);
          p.charge = null;
          this.humanAction(p, 'shot', { dx: inp.mx, dy: inp.my, power, aimY: inp.my, finesse: inp.sprint });
        }
      }
    }
    nearestTo(T, x, y, noGK, except) {
      let best = null, bd = 1e9;
      for (const p of this.onPitch(T)) {
        if ((noGK && p.isGK) || p === except) continue;
        const d = U.dist(p.x, p.y, x, y);
        if (d < bd) { bd = d; best = p; }
      }
      return best;
    }

    // ---------- loop ----------
    step(realDt) {
      if (this.state === 'fulltime' || this.state === 'halftime') return;
      realDt = Math.min(realDt, 0.05);
      let dt = realDt * this.timeScale;
      for (const bn of this.banners) bn.t += realDt;
      this.banners = this.banners.filter((bn) => bn.t < bn.dur);
      if (this.state === 'incident') {
        this.incT -= realDt;
        if (this.incT <= 0) this.refDecide('seguir', true);
        dt *= 0.08;
      }
      this.applyHuman(this.input, realDt);
      const n = Math.max(1, Math.ceil(dt / STEP - 1e-6));
      const h = dt / n;
      for (let i = 0; i < n; i++) {
        this.tick(h);
        if (this.state === 'halftime' || this.state === 'fulltime') break;
      }
    }
    tick(dt) {
      this.T += dt;
      if (this.state === 'play' || this.state === 'restart') { this.time += dt; this.checkHalf(); if (this.state === 'halftime' || this.state === 'fulltime') return; }
      this.computeLines();
      CN.AI.update(this, dt);
      this.movePlayers(dt);
      this.updateBall(dt);
      if (this.state === 'play' || this.state === 'incident') {
        this.checkPossession();
        this.gkSaves();
        this.checkBounds();
      }
      this.updateRef(dt);
      if (this.pendingRef) { this.pendingRef.t -= dt; if (this.pendingRef.t <= 0) this.resolvePendingRef(); }
      this.updateTeams(dt);
      if (this.state === 'restart') this.updateRestart(dt);
      if (this.state === 'goal') { this.goalT += dt; if (this.goalT > 3) this.setRestart('kickoff', this.kickoffNext, FW / 2, CY); }
      if (this.subPlayer && this.minute() >= this.subAt && this.state !== 'incident') this.doCareerSub();
    }
    doCareerSub() {
      const T = this.teams[this.humanSide], pl = this.subPlayer;
      this.subPlayer = null; this.timeScale = 1;
      const cands = this.onPitch(T).filter((p) => !p.isGK);
      let out = cands.filter((p) => p.role === pl.pos).sort((a, b) => a.stamina - b.stamina)[0] || cands.sort((a, b) => a.stamina - b.stamina)[0];
      if (!out) return;
      T.bench = T.bench.filter((b) => b.id !== pl.id);
      const np = this.substitute(this.humanSide, out, pl);
      if (np) this.banner('Você entrou em campo!', '#58d68d', 2.5);
    }
    checkHalf() {
      if (this.time >= this.halfLen && !this.addedMin) {
        this.addedMin = U.clamp(1 + Math.floor(this.stoppages / 5), 1, 5);
        this.addedReal = (this.addedMin / 45) * this.halfLen;
        this.banner('+' + this.addedMin + " de acréscimo", '#d5f5e3', 1.8);
      }
      if (this.addedMin && this.time >= this.halfLen + this.addedReal) {
        this.sfx('whistleEnd');
        if (this.half === 1) { this.state = 'halftime'; this.say('Fim do primeiro tempo.'); }
        else { this.state = 'fulltime'; this.say('Fim de jogo!'); }
      }
    }
    startSecondHalf() {
      this.half = 2; this.time = 0; this.addedMin = 0; this.addedReal = 0; this.stoppages = 0;
      for (const T of this.teams) for (const p of T.players) p.stamina = Math.min(1, p.stamina + 0.15);
      this.setRestart('kickoff', 1, FW / 2, CY);
      this.stoppages = 0;
      this.sfx('whistle');
    }

    movePlayers(dt) {
      const drainK = 150 / this.halfLen;
      for (const T of this.teams) {
        for (const p of T.players) {
          if (p.state === 'sent') continue;
          p.tackleCd -= dt; p.kickCd -= dt; p.recvT -= dt; p.callT -= dt; p.runT -= dt;
          if (p.state === 'slide') {
            p.stT -= dt;
            p.x += p.vx * dt; p.y += p.vy * dt;
            const f = Math.exp(-(this.weather === 'chuva' ? 1.2 : 2) * dt); p.vx *= f; p.vy *= f;
            if (this.state === 'play') this.slideCheck(p);
            if (p.stT <= 0) { p.state = 'down'; p.stT = 0.55; }
            continue;
          }
          if (p.state === 'down') {
            p.stT -= dt; p.vx *= 0.85; p.vy *= 0.85; p.x += p.vx * dt; p.y += p.vy * dt;
            if (p.stT <= 0) p.state = 'ok';
            continue;
          }
          let mx = p.mx, my = p.my;
          const ml = Math.hypot(mx, my);
          if (ml > 1) { mx /= ml; my /= ml; }
          const frozen = this.state === 'restart' && (this.rs.taker === p || this.rs.freeze && !(p.isGK && p.side !== this.rs.side));
          if (frozen) { mx = 0; my = 0; }
          const sprinting = p.sprint && ml > 0.3;
          const sp = this.maxSpeed(p, sprinting);
          const acc = Math.min(1, (this.ball.owner === p ? 5 : 7) * dt);
          p.vx += (mx * sp - p.vx) * acc; p.vy += (my * sp - p.vy) * acc;
          p.x += p.vx * dt; p.y += p.vy * dt;
          const vl = Math.hypot(p.vx, p.vy);
          if (!frozen) {
            if (this.ball.owner === p && ml > 0.2 && this.isHumanCtrl(p)) { const [nx, ny] = U.norm(mx, my); p.fx += (nx - p.fx) * Math.min(1, dt * 10); p.fy += (ny - p.fy) * Math.min(1, dt * 10); const [a, c] = U.norm(p.fx, p.fy); p.fx = a; p.fy = c; }
            else if (vl > 8) { p.fx = p.vx / vl; p.fy = p.vy / vl; }
          }
          p.x = U.clamp(p.x, -25, FW + 25); p.y = U.clamp(p.y, -20, FH + 20);
          // fôlego
          let drain = 0.0012;
          if (sprinting && vl > 40) drain += 0.011 * (1.25 - p.a.fis / 200);
          if (T.active && T.active.id === 'pressao' && this.possession() !== T.side) drain *= 1.4;
          if (T.horaH > 0) drain = 0;
          p.stamina -= drain * dt * drainK;
          if (!sprinting && vl < 50) p.stamina += 0.004 * dt * drainK;
          p.stamina = U.clamp(p.stamina, 0.05, 1);
        }
      }
      // separação entre jogadores
      const all = [];
      for (const T of this.teams) for (const p of T.players) if (p.state !== 'sent') all.push(p);
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
        const a = all[i], c = all[j];
        const dx = c.x - a.x, dy = c.y - a.y, d = Math.hypot(dx, dy);
        if (d < 11 && d > 0.01) {
          const push = (11 - d) / 2, nx = dx / d, ny = dy / d;
          const ra = this.ball.owner === a ? 0.4 : 1, rc = this.ball.owner === c ? 0.4 : 1;
          a.x -= nx * push * ra; a.y -= ny * push * ra; c.x += nx * push * rc; c.y += ny * push * rc;
        }
      }
    }
    updateBall(dt) {
      const b = this.ball;
      if (b.owner && this.state !== 'restart') {
        const o = b.owner;
        const off = 8;
        const tx = o.x + o.fx * off, ty = o.y + o.fy * off;
        const k = Math.min(1, dt * 16);
        b.x += (tx - b.x) * k; b.y += (ty - b.y) * k; b.z = 0; b.vz = 0;
        b.vx = o.vx; b.vy = o.vy;
        return;
      }
      if (b.owner) return;
      if (b.inNet) {
        b.vx *= Math.exp(-4 * dt); b.vy *= Math.exp(-4 * dt);
        b.x += b.vx * dt; b.y += b.vy * dt;
        b.x = U.clamp(b.x, -18, FW + 18); b.y = U.clamp(b.y, CY - GH + 2, CY + GH - 2);
        if (b.z > 0) { b.vz -= GRAV * dt; b.z = Math.max(0, b.z + b.vz * dt); }
        return;
      }
      const air = b.z > 0.01 || b.vz > 0;
      if (air) {
        b.vz -= GRAV * dt; b.z += b.vz * dt;
        b.vx *= Math.exp(-0.05 * dt); b.vy *= Math.exp(-0.05 * dt);
        if (b.z > 1) { b.vx += this.wind.x * dt; b.vy += this.wind.y * dt; }
        if (b.z <= 0) {
          b.z = 0;
          if (b.vz < -25) { b.vz = -b.vz * 0.5; b.vx *= 0.85; b.vy *= 0.85; b.spin *= 0.3; }
          else b.vz = 0;
        }
      } else {
        const f = Math.exp(-this.fric * dt);
        b.vx *= f; b.vy *= f;
        if (Math.hypot(b.vx, b.vy) < 3) { b.vx = 0; b.vy = 0; }
      }
      const sp = Math.hypot(b.vx, b.vy);
      if (b.spin && sp > 1) {
        const nx = -b.vy / sp, ny = b.vx / sp;
        b.vx += nx * b.spin * sp * dt; b.vy += ny * b.spin * sp * dt;
        const s2 = Math.hypot(b.vx, b.vy) || 1;
        b.vx *= sp / s2; b.vy *= sp / s2;
        if (!air) b.spin *= Math.exp(-3 * dt);
      }
      b.x += b.vx * dt; b.y += b.vy * dt;
    }
    gkSaves() {
      const b = this.ball;
      if (b.owner || !b.shot || b.z > GZ + 8) return;
      for (const T of this.teams) {
        if (!b.shot || b.owner) return;
        if (T.side === b.shot.p.side) continue;
        const gk = this.onPitch(T).find((p) => p.isGK);
        if (!gk || gk.state !== 'ok' || b.shot.tried.has(gk.id)) continue;
        const gol = this.attr(gk, 'gol');
        const reach = 11 + gol * 0.13;
        const d = U.dist(gk.x, gk.y, b.x, b.y);
        if (d < reach && b.z < GZ + 6) {
          b.shot.tried.add(gk.id);
          const sp = U.len(b.vx, b.vy);
          let pS = U.clamp(0.42 + gol / 150 - (sp - 250) / 550 - (d / reach) * 0.25, 0.05, 0.92);
          if (this.pkMode) pS *= gk.pkGuess != null && Math.sign(b.y - CY) === gk.pkGuess ? 1 : 0.35;
          if (Math.random() < pS) {
            const ST = this.teams[b.shot.p.side];
            ST.stats.sot++; b.shot.p.st.sot++; gk.st.sv++;
            this.addEmbalo(T, 5);
            this.offside = null;
            if (sp < 300 && Math.random() < 0.4 + gol / 250) {
              this.say('Defesa segura de ' + gk.name + '.');
              b.shot = null; b.pass = null; b.last = gk;
              b.owner = gk; gk.holdT = 0; this.pkMode = false;
            } else if (Math.random() < 0.4) {
              // espalma para escanteio (por cima ou pela linha de fundo)
              this.say('Espalmou para escanteio! ' + gk.name, true, '#aed6f1');
              const sgn = Math.sign(b.y - CY) || 1;
              b.vx = -T.dir * U.rnd(30, 70); b.vy = sgn * U.rnd(60, 130); b.z = GZ + 5; b.vz = U.rnd(30, 60);
              b.last = gk; b.shot = null; b.spin = 0; gk.kickCd = 0.4; this.pkMode = false;
            } else {
              this.say('Que defesa de ' + gk.name + '!', true, '#aed6f1');
              b.vx = T.dir * U.rnd(60, 140); b.vy = U.rnd(-1, 1) * 160; b.vz = U.rnd(20, 60);
              b.last = gk; b.shot = null; b.spin = 0; gk.kickCd = 0.4; this.pkMode = false;
            }
            this.sfx('save');
          }
        }
      }
    }
    checkBounds() {
      const b = this.ball;
      if (b.inNet) return;
      const outX = b.x < 0 || b.x > FW, outY = b.y < 0 || b.y > FH;
      if (!outX && !outY) return;
      if (this.state === 'incident') { b.vx = b.vy = 0; b.x = U.clamp(b.x, 1, FW - 1); b.y = U.clamp(b.y, 1, FH - 1); return; }
      if (this.pendingRef) { this.resolvePendingRef(); if (this.state !== 'play') return; }
      if (outX) {
        const side = b.x < 0 ? 0 : 1;
        const def = this.teams[side], att = this.other(def);
        const dy = Math.abs(b.y - CY);
        if (dy < GH && b.z < GZ) { b.owner = null; this.goal(att.side); return; }
        if ((dy < GH + 2.5 && b.z < GZ + 2.5) && b.shot) {
          b.x = b.x < 0 ? 0.5 : FW - 0.5; b.vx *= -0.55; b.vy += U.rnd(-40, 40);
          if (dy < GH) b.vz = -Math.abs(b.vz) * 0.5;
          if (b.shot) { this.teams[b.shot.p.side].stats.sot++; b.shot = null; }
          this.say('Na trave!', true, '#f8f9f9'); this.sfx('post');
          return;
        }
        b.owner = null;
        if (b.shot) this.say('Pra fora!');
        const lastSide = b.last ? b.last.side : att.side;
        this.sfx('whistle');
        if (lastSide === att.side) this.setRestart('goalkick', def.side, b.x, b.y);
        else { att.stats.cor++; this.addEmbalo(att, 2); this.say('Escanteio para o ' + att.club.short + '.'); this.setRestart('corner', att.side, b.x, b.y); }
        return;
      }
      b.owner = null;
      const lastSide = b.last ? b.last.side : 0;
      this.setRestart('throw', 1 - lastSide, b.x, b.y);
    }
    goal(side) {
      const T = this.teams[side], O = this.other(T), b = this.ball;
      T.score++;
      const scorer = b.shot ? b.shot.p : b.last;
      let own = false;
      if (scorer && scorer.side === side) {
        scorer.st.g++;
        if (b.shot) { T.stats.sot++; scorer.st.sot++; }
        const as = scorer.assistBy;
        if (as && as.side === side && as !== scorer) as.st.as++;
        this.goals.push({ side, name: scorer.name, min: this.clockText(), id: scorer.id, assist: as && as !== scorer ? as.name : null, assistId: as && as !== scorer ? as.id : null });
      } else {
        own = true;
        this.goals.push({ side, name: (scorer ? scorer.name : '?') + ' (contra)', min: this.clockText(), own: true });
      }
      this.addEmbalo(O, 15);
      this.state = 'goal'; this.goalT = 0; b.inNet = true; b.shot = null; b.spin = 0;
      this.kickoffNext = O.side;
      this.say('⚽ GOOOOL! ' + (scorer ? scorer.name : '') + (own ? ' (contra)' : '') + ' — ' + T.club.short, false);
      this.banner('GOOOOOL!', T.kit.shirt === '#1b1b1b' ? '#fff' : T.kit.shirt, 3);
      this.sfx('goal');
      this.pendingRef = null;
    }
    updateRef(dt) {
      const r = this.ref, b = this.ball;
      if (!r.human) {
        const tx = U.clamp(b.x + (FW / 2 - b.x) * 0.15 - (b.vx || 0) * 0.1, 20, FW - 20);
        const ty = U.clamp(b.y + (b.y < CY ? 120 : -120), 15, FH - 15);
        const dx = tx - r.x, dy = ty - r.y, d = Math.hypot(dx, dy);
        r.mx = d > 5 ? (dx / d) * Math.min(1, d / 40) : 0; r.my = d > 5 ? (dy / d) * Math.min(1, d / 40) : 0;
        r.sprint = d > 120;
      }
      const sprint = r.sprint && r.stamina > 0.1;
      const sp = (sprint ? 88 : 64);
      const ml = Math.hypot(r.mx, r.my);
      const mx = ml > 1 ? r.mx / ml : r.mx, my = ml > 1 ? r.my / ml : r.my;
      const acc = Math.min(1, 6 * dt);
      r.vx += (mx * sp - r.vx) * acc; r.vy += (my * sp - r.vy) * acc;
      r.x = U.clamp(r.x + r.vx * dt, -15, FW + 15); r.y = U.clamp(r.y + r.vy * dt, -15, FH + 15);
      if (sprint && ml > 0.3) r.stamina -= 0.006 * dt * (150 / this.halfLen); else r.stamina += 0.005 * dt * (150 / this.halfLen);
      r.stamina = U.clamp(r.stamina, 0.05, 1);
      // não atravessa jogadores
      for (const T of this.teams) for (const p of T.players) {
        if (p.state === 'sent') continue;
        const dx = r.x - p.x, dy = r.y - p.y, d = Math.hypot(dx, dy);
        if (d < 10 && d > 0.01) { r.x += (dx / d) * (10 - d); r.y += (dy / d) * (10 - d); }
      }
      // bola bate no árbitro (acontece!)
      if (!b.owner && b.z < 14 && U.dist(r.x, r.y, b.x, b.y) < 6 && Math.hypot(b.vx, b.vy) > 60 && this.state === 'play') {
        b.vx *= -0.3; b.vy *= -0.3; b.spin = 0;
        if (r.human) this.banner('Bola no árbitro! Posicione-se melhor.', '#f5b7b1', 1.6);
      }
      if (this.state === 'play') {
        const d = U.dist(r.x, r.y, b.x, b.y);
        const s = d < 35 ? 0.4 : d < 240 ? 1 : d < 360 ? 0.55 : 0.15;
        this.refPos.sum += s * dt; this.refPos.n += dt;
      }
    }
    updateTeams(dt) {
      for (const T of this.teams) {
        if (T.horaH > 0) T.horaH -= dt;
        if (T.cardT > 0) { T.cardT -= dt; if (T.cardT <= 0) { T.active = null; } }
      }
      const ps = this.possession();
      if (ps >= 0 && this.state === 'play') this.teams[ps].stats.pos += dt;
      this.temperature += (22 + this.tier * 5 - this.temperature) * 0.01 * dt;
    }

    // ---------- resultado ----------
    summary() {
      const [h, a] = this.teams;
      return {
        hg: h.score, ag: a.score, goals: this.goals, cards: this.cardsLog,
        stats: [h.stats, a.stats],
        players: this.teams.map((T) => T.players.concat(T.subLog.map((s) => s.out)).map((p) => ({ id: p.id, name: p.name, st: p.st, yellow: p.yellow, red: !!p.red, side: p.side }))),
      };
    }
  }
  CN.Match = Match;
})();
