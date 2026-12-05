// IA dos jogadores e dos times
(function () {
  const CN = globalThis.CN, U = CN.U, D = CN.D;
  const FW = D.FW, FH = D.FH, CY = FH / 2;
  const AI = (CN.AI = {});

  AI.update = function (m, dt) {
    const b = m.ball;
    for (const T of m.teams) {
      const act = m.onPitch(T);
      const poss = m.possession();
      const att = poss === T.side;
      const bfx = m.fxOf(T, b.x), bfy = U.clamp(b.y / FH, 0, 1);
      const own = b.owner;
      let ranked = null;
      if (m.state === 'play' && (!own || own.side !== T.side)) {
        ranked = act.filter((p) => !p.isGK && p.state === 'ok' && !m.isHumanCtrl(p)).map((p) => ({ p, t: AI.timeTo(m, p) })).sort((a, c) => a.t - c.t);
        // se o humano está mais perto, a IA não precisa mandar outro
        const hp = act.find((p) => m.isHumanCtrl(p));
        if (hp && ranked.length && AI.timeTo(m, hp) < ranked[0].t && !m.lockedId) ranked.shift();
      }
      const chaser = ranked && ranked[0] ? ranked[0].p : null;
      const second = ranked && ranked[1] ? ranked[1].p : null;
      const press2 = T.active && T.active.id === 'pressao';
      for (const p of act) {
        p.think -= dt;
        if (m.isHumanCtrl(p)) continue;
        p.sprint = false;
        if (p.state !== 'ok') { p.mx = p.my = 0; continue; }
        if (m.state === 'goal' || m.state === 'halftime' || m.state === 'fulltime') {
          const s = m.slotWorld(T, p, 0.5, 0.5, false, true);
          AI.moveTo(m, p, s.x, s.y, 0); continue;
        }
        if (m.state === 'restart') { AI.restartPos(m, T, p, bfx, bfy); continue; }
        if (p.isGK) { AI.gk(m, T, p, dt); continue; }
        if (own === p) { AI.withBall(m, T, p, dt); continue; }
        let tx, ty, urg = 0;
        if (p.recvT > 0 && !own && b.pass && b.pass.recv === p) { [tx, ty] = AI.intercept(m, p); urg = 1; }
        else if (!own && p === chaser) { [tx, ty] = AI.intercept(m, p); urg = 1; }
        else if (own && own.side !== T.side && (p === chaser || (press2 && p === second))) {
          const g = m.ownGoalX(T);
          const [nx, ny] = U.norm(g - own.x, CY - own.y);
          tx = own.x + nx * 7; ty = own.y + ny * 7; urg = 1;
          const d = U.dist(p.x, p.y, own.x, own.y);
          if (p.think <= 0) {
            p.think = U.rnd(0.25, 0.45);
            const aggr = m.aggression(T);
            if (!own.isGK) {
              if (d < 17 && Math.random() < 0.36 + aggr * 0.25) m.tryTackle(p, false);
              else if (d > 16 && d < 32 && Math.random() < 0.03 + aggr * 0.06) { p.fx = (own.x - p.x) / d; p.fy = (own.y - p.y) / d; m.tryTackle(p, true); }
            }
          }
        } else if (!own && p === second && !att) {
          const g = m.ownGoalX(T);
          tx = b.x + (g - b.x) * 0.25; ty = b.y + (CY - b.y) * 0.25;
        } else {
          const s = m.slotWorld(T, p, bfx, bfy, att);
          tx = s.x; ty = s.y;
          if (att && own && own.side === T.side) [tx, ty] = AI.support(m, T, p, tx, ty, own);
          else if (!att) [tx, ty] = AI.mark(m, T, p, tx, ty);
        }
        AI.moveTo(m, p, tx, ty, urg);
      }
      if (!T.human || m.mode === 'jog') AI.teamDecisions(m, T, dt);
    }
  };

  AI.ballAt = function (m, t) {
    const b = m.ball, k = m.fric;
    const f = (1 - Math.exp(-k * t)) / k;
    return [b.x + b.vx * f, b.y + b.vy * f];
  };
  AI.intercept = function (m, p) {
    const b = m.ball;
    if (b.owner) return [b.owner.x, b.owner.y];
    const sp = m.maxSpeed(p, true);
    for (let t = 0; t <= 2.6; t += 0.1) {
      const [x, y] = AI.ballAt(m, t);
      if (U.dist(p.x, p.y, x, y) <= sp * t + 6) return [U.clamp(x, -5, FW + 5), U.clamp(y, -5, FH + 5)];
    }
    const [x, y] = AI.ballAt(m, 2.6);
    return [U.clamp(x, -5, FW + 5), U.clamp(y, -5, FH + 5)];
  };
  AI.timeTo = function (m, p) {
    const [x, y] = AI.intercept(m, p);
    return U.dist(p.x, p.y, x, y) / m.maxSpeed(p, true) + (p.state !== 'ok' ? 1 : 0);
  };
  AI.moveTo = function (m, p, tx, ty, urg) {
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (d < 3) { p.mx = 0; p.my = 0; return; }
    const k = Math.min(1, d / 25);
    p.mx = (dx / d) * k; p.my = (dy / d) * k;
    p.sprint = (urg && d > 20) || d > 150;
    if (p.stamina < 0.25 && urg < 2) p.sprint = false;
  };

  // movimentação de apoio no ataque
  AI.support = function (m, T, p, tx, ty, own) {
    const fxp = m.fxOf(T, p.x);
    if (p.role === 'ATA' || (p.role === 'MEI' && Math.random() < 0.002)) {
      if (p.runT <= 0 && Math.random() < 0.006) { p.runT = U.rnd(1.5, 3); p.runOff = U.rnd(-0.035, 0.03); }
      if (p.runT > 0) {
        const line = m.lines[T.side] + (p.runOff || -0.012);
        tx = m.xOf(T, Math.max(line, fxp));
        ty = U.lerp(ty, CY, 0.35);
      }
    }
    if ((p.role === 'LAT') && Math.abs(own.y - p.y) < 250 && m.fxOf(T, own.x) > 0.45) {
      tx = m.xOf(T, Math.min(m.lines[T.side] - 0.02, m.fxOf(T, own.x) + 0.1));
    }
    // fugir da marcação
    let nd = 1e9, no = null;
    for (const o of m.onPitch(m.other(T))) { const d = U.dist(o.x, o.y, tx, ty); if (d < nd) { nd = d; no = o; } }
    if (no && nd < 28) ty += (ty > no.y ? 1 : -1) * (28 - nd);
    return [tx, U.clamp(ty, 10, FH - 10)];
  };
  // marcação: chega perto do atacante mais próximo da sua zona
  AI.mark = function (m, T, p, tx, ty) {
    if (p.role === 'ATA') return [tx, ty];
    const O = m.other(T);
    let best = null, bd = p.role === 'MEI' ? 70 : 110;
    for (const o of m.onPitch(O)) {
      if (o.isGK) continue;
      const d = U.dist(o.x, o.y, tx, ty);
      if (d < bd) { bd = d; best = o; }
    }
    if (!best) return [tx, ty];
    const g = m.ownGoalX(T);
    const mx = best.x + (g - best.x) * 0.12, my = best.y + (CY - best.y) * 0.12;
    return [U.lerp(tx, mx, 0.6), U.lerp(ty, my, 0.6)];
  };

  AI.spaceAhead = function (m, T, p) {
    let md = 150;
    for (const o of m.onPitch(m.other(T))) {
      const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy);
      if (d < md && (dx * T.dir) / (d || 1) > 0.45) md = d;
    }
    return md;
  };
  AI.bestPass = function (m, T, p) {
    const O = m.onPitch(m.other(T));
    const card = T.active && T.active.id;
    const pfx = m.fxOf(T, p.x);
    let best = null;
    for (const r of m.onPitch(T)) {
      if (r === p || r.state !== 'ok') continue;
      const d = U.dist(p.x, p.y, r.x, r.y);
      if (d < 40 || d > 480) continue;
      if (r.isGK && pfx > 0.3) continue;
      const rfx = m.fxOf(T, r.x);
      if (rfx > m.lines[T.side] + 0.004 && rfx > 0.5 && Math.random() < 0.35 + m.attr(p, 'pas') / 300) continue; // impedido (nem sempre percebe)
      let lane = 200;
      for (const o of O) {
        const s = U.segDist(o.x, o.y, p.x, p.y, r.x, r.y);
        if (s.t > 0.05 && s.d < lane) lane = s.d;
      }
      let open = 120;
      for (const o of O) { const dd = U.dist(o.x, o.y, r.x, r.y); if (dd < open) open = dd; }
      const gain = rfx - pfx;
      let score = gain * 2.2 + (open / 120) * 0.8 + (Math.min(lane, 60) / 60) * 0.6 - d / 900;
      if (card === 'toque' && d < 220) score += 0.25;
      if (card === 'contra' && gain > 0.2) score += 0.6;
      if (r.callT > 0) score += 1.5;
      if (r.isGK) score -= 0.8;
      let lob = false;
      if (lane < 14) { if (d > 150) { lob = true; score -= 0.35; } else continue; }
      if (!best || score > best.score) best = { r, score, lob };
    }
    return best;
  };
  AI.dribbleDir = function (m, T, p) {
    const gx = m.oppGoalX(T);
    const [fx, fy] = U.norm(gx - p.x, (CY - p.y) * 0.6);
    let ax = fx, ay = fy;
    for (const o of m.onPitch(m.other(T))) {
      const ox = o.x - p.x, oy = o.y - p.y, d = Math.hypot(ox, oy);
      if (d > 70 || d < 0.1) continue;
      if ((ox * fx + oy * fy) / d < 0) continue;
      const w = ((70 - d) / 70) * 1.4;
      // desvia para o lado oposto ao do marcador
      const side = ox * -fy + oy * fx > 0 ? -1 : 1;
      ax += -fy * side * w; ay += fx * side * w;
    }
    if (p.y < 40) ay += 1;
    if (p.y > FH - 40) ay -= 1;
    return U.norm(ax, ay);
  };

  AI.withBall = function (m, T, p, dt) {
    const gx = m.oppGoalX(T);
    const pr = m.pressure(p);
    const dG = U.dist(p.x, p.y, gx, CY);
    const fx = m.fxOf(T, p.x);
    const card = T.active && T.active.id;
    if (p.think <= 0 || (pr < 15 && p.think < 0.15)) {
      p.think = U.rnd(0.28, 0.5);
      // simulação (catimba)
      if (pr < 16 && fx > 0.45 && (p.role === 'ATA' || p.role === 'MEI')) {
        const rate = (card === 'catimba' ? 0.14 : 0.022) * (m.o.diveMul || 1);
        if (Math.random() < rate) { m.dive(p); return; }
      }
      const angle = Math.abs(p.y - CY) / Math.max(dG, 1);
      let ps = dG < 110 ? 0.9 : dG < 190 ? 0.45 : dG < 270 ? (p.a.chu > 75 ? 0.14 : 0.06) : 0;
      if (angle > 0.7) ps *= 0.25;
      if (Math.random() < ps) { AI.shoot(m, T, p, dG); return; }
      // chutão: zagueiro pressionado no campo de defesa
      if (fx < 0.3 && pr < 22 && (p.role === 'ZAG' || p.role === 'LAT' || p.role === 'VOL') && Math.random() < 0.45) {
        const a = U.rnd(-0.9, 0.9), v = U.rnd(250, 330);
        m.kick(p, T.dir * Math.cos(a) * v, Math.sin(a) * v, U.rnd(70, 110), 0, 'pass');
        return;
      }
      if (fx > 0.8 && Math.abs(p.y - CY) > 150 && Math.random() < (card === 'chuveirinho' ? 0.8 : 0.45)) { AI.cross(m, T, p); return; }
      const best = AI.bestPass(m, T, p);
      const ahead = AI.spaceAhead(m, T, p);
      const dribScore = 0.25 + (ahead / 150) * 0.7 - (pr < 20 ? 0.5 : 0) + (m.attr(p, 'dri') - 60) / 100 - (card === 'toque' ? 0.2 : 0);
      if (best && (best.score > dribScore || pr < 14)) { m.passTo(p, best.r, best.lob); return; }
      p.dribDir = AI.dribbleDir(m, T, p);
      p.dribFast = ahead > 60 && p.stamina > 0.35;
      if (card === 'catimba' && T.score > m.other(T).score && m.half === 2) p.dribFast = false;
    }
    const dd = p.dribDir || [T.dir, 0];
    p.mx = dd[0]; p.my = dd[1]; p.sprint = !!p.dribFast;
  };
  AI.shoot = function (m, T, p, dG) {
    const gk = m.onPitch(m.other(T)).find((q) => q.isGK);
    let aimY = (gk && gk.y < CY ? 0.8 : -0.8) + U.rnd(-0.25, 0.2);
    if (!gk) aimY = U.rnd(-0.5, 0.5);
    const finesse = dG < 200 && Math.random() < 0.3;
    m.shoot(p, U.rnd(0.6, 0.92), aimY, finesse);
  };
  AI.cross = function (m, T, p) {
    let target = null, bd = 1e9;
    for (const r of m.onPitch(T)) {
      if (r === p || r.isGK) continue;
      const fx = m.fxOf(T, r.x);
      if (fx > 0.76 && Math.abs(r.y - CY) < 130) { const d = Math.abs(r.y - CY); if (d < bd) { bd = d; target = r; } }
    }
    if (target) m.passPoint(p, target.x + target.vx * 0.6, target.y, true, target);
    else m.passPoint(p, m.xOf(T, 1 - D.PEN_SPOT / FW), CY + U.rnd(-50, 50), true, null);
  };

  AI.gk = function (m, T, p, dt) {
    const b = m.ball, g = m.ownGoalX(T);
    p.dive = false;
    if (b.owner === p) {
      p.holdT += dt; p.mx = p.my = 0;
      if (p.holdT > 1.3) AI.gkDistribute(m, T, p);
      return;
    }
    let tx = null, ty = null, urg = 0;
    const toward = !b.owner && (T.dir > 0 ? b.vx < -60 : b.vx > 60);
    if (toward && U.dist(b.x, b.y, g, CY) < 420) {
      const t = (p.x - b.x) / (b.vx || 1);
      if (t > -0.05 && t < 1.6) {
        let py = b.y + b.vy * Math.max(t, 0);
        if (m.pkMode && p.pkGuess != null) py = CY + p.pkGuess * 28;
        tx = p.x; ty = U.clamp(py, CY - 45, CY + 45); urg = 2; p.dive = Math.abs(ty - p.y) > 6;
      }
    }
    if (tx == null && !b.owner && m.inBox(T, b.x, b.y) && b.z < 30) {
      const my = U.dist(p.x, p.y, b.x, b.y);
      let opp = 1e9;
      for (const o of m.onPitch(m.other(T))) opp = Math.min(opp, U.dist(o.x, o.y, b.x, b.y));
      if (my < opp + 15) { [tx, ty] = AI.intercept(m, p); urg = 1; }
    }
    if (tx == null) {
      const vx = b.x - g, vy = b.y - CY, d = Math.hypot(vx, vy) || 1;
      const r = U.clamp(d * 0.1, 6, 38);
      tx = g + (vx / d) * r; ty = U.clamp(CY + (vy / d) * r, CY - 50, CY + 50);
      tx = T.dir > 0 ? Math.max(tx, g + 4) : Math.min(tx, g - 4);
    }
    AI.moveTo(m, p, tx, ty, urg);
  };
  AI.gkDistribute = function (m, T, p) {
    const O = m.onPitch(m.other(T));
    let best = null, bs = -1e9;
    for (const r of m.onPitch(T)) {
      if (r === p) continue;
      let open = 200;
      for (const o of O) open = Math.min(open, U.dist(o.x, o.y, r.x, r.y));
      const d = U.dist(p.x, p.y, r.x, r.y);
      const s = open - d * 0.08 + (open > 60 ? 40 : 0);
      if (s > bs) { bs = s; best = r; }
    }
    if (best && bs > 50 && U.dist(p.x, p.y, best.x, best.y) < 320) m.passTo(p, best, false);
    else {
      const fw = m.onPitch(T).filter((r) => r.role === 'ATA' || r.role === 'MEI');
      const r = fw.length ? U.pick(fw) : best;
      if (r) m.passTo(p, r, true);
      else m.kick(p, T.dir * 220, U.rnd(-40, 40), 110, 0, 'pass');
    }
  };

  // posicionamento durante bola parada
  AI.restartPos = function (m, T, p, bfx, bfy) {
    const rs = m.rs;
    if (!rs || rs.freeze) { p.mx = p.my = 0; if (rs && p.isGK && p.side !== rs.side) { const g = m.ownGoalX(T); AI.moveTo(m, p, g + T.dir * 4, CY, 0); } return; }
    if (rs.type === 'kickoff') { p.mx = p.my = 0; return; }
    if (p.isGK) { const s = m.slotWorld(T, p, bfx, bfy, false); AI.moveTo(m, p, s.x, s.y, 0); return; }
    const attTeam = rs.side === T.side;
    let s = m.slotWorld(T, p, bfx, bfy, attTeam);
    let tx = s.x, ty = s.y;
    if (rs.type === 'corner' || (rs.type === 'free' && U.dist(rs.x, rs.y, attTeam ? m.oppGoalX(T) : m.ownGoalX(T), CY) < 330)) {
      const seed = (p.num * 37) % 100 / 100;
      if (attTeam && (p.role === 'ATA' || p.role === 'ZAG' || p.role === 'MEI')) {
        tx = m.xOf(T, 1 - (0.05 + seed * 0.1)); ty = CY + (seed - 0.5) * 200;
      } else if (!attTeam && p.role !== 'ATA') {
        tx = m.xOf(T, 0.04 + seed * 0.09); ty = CY + (seed - 0.5) * 220;
      }
    }
    if (!attTeam) {
      const minD = rs.type === 'throw' ? 25 : 92;
      const d = U.dist(tx, ty, rs.x, rs.y);
      if (d < minD) { const [nx, ny] = U.norm(tx - rs.x, ty - rs.y); tx = rs.x + nx * minD; ty = rs.y + ny * minD; }
      const dn = U.dist(p.x, p.y, rs.x, rs.y);
      if (dn < minD - 5) { const [nx, ny] = U.norm(p.x - rs.x, p.y - rs.y); tx = rs.x + nx * (minD + 5); ty = rs.y + ny * (minD + 5); }
    }
    AI.moveTo(m, p, U.clamp(tx, 5, FW - 5), U.clamp(ty, 5, FH - 5), 0);
  };
  AI.restartKick = function (m, tk) {
    const T = m.teams[tk.side], rs = m.rs;
    const type = rs.type;
    if (type === 'penalty') { m.shoot(tk, U.rnd(0.65, 0.88), U.pick([-0.85, 0.85, -0.6, 0.6, 0.1]), false); return; }
    if (type === 'corner') { AI.cross(m, T, tk); return; }
    if (type === 'kickoff') {
      const r = m.onPitch(T).filter((q) => q !== tk && !q.isGK).sort((a, c) => U.dist(a.x, a.y, tk.x, tk.y) - U.dist(c.x, c.y, tk.x, tk.y))[0];
      if (r) m.passTo(tk, r, false); else m.kick(tk, -T.dir * 100, 0, 0, 0, 'pass');
      return;
    }
    if (type === 'goalkick') { AI.gkDistribute(m, T, tk); return; }
    if (type === 'free') {
      const dG = U.dist(rs.x, rs.y, m.oppGoalX(T), CY);
      if (dG < 290 && Math.abs(rs.y - CY) < 220 && Math.random() < 0.6) { m.shoot(tk, U.rnd(0.6, 0.85), U.pick([-0.8, 0.8]), Math.random() < 0.7); return; }
    }
    const best = AI.bestPass(m, T, tk);
    if (best) m.passTo(tk, best.r, best.lob && type !== 'throw');
    else {
      const r = m.nearestTo(T, tk.x, tk.y, true, tk);
      if (r) m.passTo(tk, r, type === 'throw'); else m.kick(tk, T.dir * 150, 0, 30, 0, 'pass');
    }
  };

  // decisões do técnico IA: cartas táticas e Hora H
  AI.teamDecisions = function (m, T, dt) {
    if (m.state !== 'play') return;
    T.aiThink -= dt;
    if (T.embalo >= 100 && T.horaH <= 0 && m.possession() === T.side && m.fxOf(T, m.ball.x) > 0.45) m.activateHora(T);
    if (T.aiThink > 0) return;
    T.aiThink = U.rnd(8, 14);
    if (T.active) return;
    const avail = T.cards.map((c, i) => ({ c, i })).filter((x) => !x.c.used);
    if (!avail.length) return;
    const diff = T.score - m.other(T).score;
    const min = m.minute();
    let want = null;
    if (diff < 0 && min > 55) want = ['pressao', 'chuveirinho', 'contra', 'toque'];
    else if (diff > 0 && min > 65) want = ['retranca', 'catimba', 'toque'];
    else if (Math.random() < 0.18) want = avail.map((x) => x.c.id);
    if (!want) return;
    const pick = avail.find((x) => want.includes(x.c.id));
    if (pick) m.playCard(T, pick.i);
  };
})();
