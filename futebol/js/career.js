// Carreira: mundo (clubes + liga), simulação, evolução, salvamento
(function () {
  const CN = globalThis.CN, U = CN.U, D = CN.D;
  const C = (CN.Career = {});

  // ---------- mundo ----------
  C.newWorld = function () {
    const clubs = {};
    for (const cl of D.CLUBS) {
      clubs[cl.id] = Object.assign({}, cl, { squad: D.makeSquad(cl), formation: U.pick(['4-4-2', '4-3-3', '4-2-3-1', '3-5-2']), budget: Math.round(((cl.base - 55) * 140000 + 600000) / 1000) * 1000 });
      delete clubs[cl.id].players; // o elenco já está em squad
    }
    const w = { clubs, season: 1, league: null, free: [] };
    w.league = C.newLeague(Object.keys(clubs));
    C.refreshFree(w);
    return w;
  };
  C.newLeague = function (ids) {
    const rounds = C.roundRobin(ids);
    const table = {};
    for (const id of ids) table[id] = { j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, pts: 0 };
    return { rounds, round: 0, table, results: [], scorers: {} };
  };
  C.roundRobin = function (ids) {
    const a = U.shuffle(ids.slice());
    const n = a.length, half = [];
    for (let r = 0; r < n - 1; r++) {
      const games = [];
      for (let i = 0; i < n / 2; i++) {
        const h = a[i], aw = a[n - 1 - i];
        games.push(r % 2 ? [aw, h] : [h, aw]);
      }
      half.push(games);
      a.splice(1, 0, a.pop());
    }
    return half.concat(half.map((g) => g.map(([h, aw]) => [aw, h])));
  };
  C.refreshFree = function (w) {
    w.free = [];
    for (let i = 0; i < 8; i++) {
      const p = D.genPlayer(U.pick(['ZAG', 'LAT', 'VOL', 'MEI', 'ATA', 'GOL']), U.rnd(55, 70), U.rint(19, 33));
      p.free = true;
      w.free.push(p);
    }
  };
  C.findPlayer = function (w, id) {
    for (const cid in w.clubs) { const p = w.clubs[cid].squad.find((x) => x.id === id); if (p) return { p, club: w.clubs[cid] }; }
    return null;
  };

  // escalação automática: melhor jogador para cada função
  C.bestXI = function (club, formation, exclude) {
    formation = formation || club.formation;
    const F = D.FORMATIONS[formation];
    const avail = club.squad.filter((p) => !p.injured && !(exclude && exclude.has(p.id)) && !(p.susp > 0));
    const used = new Set(), lineup = [];
    const order = F.map((s, i) => i).sort((i, j) => (F[i][0] === 'GOL' ? -1 : F[j][0] === 'GOL' ? 1 : 0));
    const res = new Array(F.length);
    for (const i of order) {
      const role = F[i][0];
      const best = avail.filter((p) => !used.has(p.id)).sort((a, b) => D.fit(b, role) - D.fit(a, role))[0];
      if (best) { used.add(best.id); res[i] = best; }
    }
    for (let i = 0; i < res.length; i++) if (!res[i]) res[i] = D.genPlayer(F[i][0], 45);
    const bench = avail.filter((p) => !used.has(p.id)).sort((a, b) => D.overall(b) - D.overall(a)).slice(0, 7);
    return { lineup: res, bench, formation };
  };
  C.strength = function (club) {
    const x = C.bestXI(club);
    return x.lineup.reduce((s, p, i) => s + D.fit(p, D.FORMATIONS[x.formation][i][0]), 0) / x.lineup.length;
  };
  C.lineupStrength = function (lineup, formation) {
    return lineup.reduce((s, p, i) => s + D.fit(p, D.FORMATIONS[formation][i][0]), 0) / lineup.length;
  };

  // ---------- simulação rápida ----------
  C.simMatch = function (w, hid, aid) {
    const h = w.clubs[hid], a = w.clubs[aid];
    const sh = C.strength(h), sa = C.strength(a);
    const lh = 1.35 * Math.pow(sh / sa, 4) * 1.08, la = 1.15 * Math.pow(sa / sh, 4);
    const hg = U.poisson(lh), ag = U.poisson(la);
    const goals = [];
    for (let i = 0; i < hg; i++) goals.push(C.pickScorer(h, 0));
    for (let i = 0; i < ag; i++) goals.push(C.pickScorer(a, 1));
    return { hg, ag, goals };
  };
  C.pickScorer = function (club, side) {
    const xi = C.bestXI(club).lineup;
    const wts = xi.map((p) => ({ ATA: 6, MEI: 3, VOL: 1.2, LAT: 1, ZAG: 0.8, GOL: 0 }[p.pos] || 1) * (p.a.chu / 60));
    const tot = wts.reduce((s, x) => s + x, 0);
    let r = Math.random() * tot;
    for (let i = 0; i < xi.length; i++) { r -= wts[i]; if (r <= 0) return { id: xi[i].id, name: xi[i].name, side }; }
    return { id: xi[0].id, name: xi[0].name, side };
  };
  C.applyResult = function (w, hid, aid, hg, ag, goals) {
    const L = w.league, th = L.table[hid], ta = L.table[aid];
    th.j++; ta.j++; th.gp += hg; th.gc += ag; ta.gp += ag; ta.gc += hg;
    if (hg > ag) { th.v++; th.pts += 3; ta.d++; } else if (hg < ag) { ta.v++; ta.pts += 3; th.d++; } else { th.e++; ta.e++; th.pts++; ta.pts++; }
    L.results.push({ round: L.round, h: hid, a: aid, hg, ag });
    for (const g of goals || []) {
      if (!g.id || g.own) continue;
      const s = (L.scorers[g.id] = L.scorers[g.id] || { name: g.name, club: g.side === 0 ? hid : aid, g: 0 });
      s.g++;
    }
  };
  C.table = function (w) {
    const L = w.league;
    return Object.keys(L.table).map((id) => Object.assign({ id, club: w.clubs[id] }, L.table[id]))
      .sort((a, b) => b.pts - a.pts || (b.gp - b.gc) - (a.gp - a.gc) || b.gp - a.gp);
  };
  C.position = function (w, id) { return C.table(w).findIndex((r) => r.id === id) + 1; };
  C.currentFixtures = function (w) { return w.league.rounds[w.league.round] || null; };
  C.fixtureOf = function (w, cid) {
    const f = C.currentFixtures(w);
    if (!f) return null;
    return f.find(([h, a]) => h === cid || a === cid) || null;
  };
  // simula todos os jogos da rodada, menos o indicado
  C.simRound = function (w, skip) {
    const f = C.currentFixtures(w);
    const out = [];
    for (const [h, a] of f) {
      if (skip && skip[0] === h && skip[1] === a) continue;
      const r = C.simMatch(w, h, a);
      C.applyResult(w, h, a, r.hg, r.ag, r.goals);
      C.creditSim(w, h, a, r);
      out.push({ h, a, hg: r.hg, ag: r.ag });
    }
    return out;
  };
  C.creditSim = function (w, h, a, r) {
    for (const g of r.goals) { const f = C.findPlayer(w, g.id); if (f) f.p.season.g++; }
    for (const cid of [h, a]) for (const p of C.bestXI(w.clubs[cid]).lineup) if (p.season) { p.season.j++; p.season.nota += U.rnd(5.5, 7.5); }
  };
  C.endRound = function (w) {
    w.league.round++;
    for (const cid in w.clubs) for (const p of w.clubs[cid].squad) { if (p.susp > 0) p.susp--; }
  };
  C.seasonOver = function (w) { return w.league.round >= w.league.rounds.length; };
  // fim de temporada: evolução, aposentadoria, nova liga
  C.newSeason = function (w, protectIds) {
    protectIds = protectIds || new Set();
    for (const cid in w.clubs) {
      const club = w.clubs[cid];
      const keep = [];
      for (const p of club.squad) {
        C.develop(p);
        if (p.age > 36 && !protectIds.has(p.id)) continue;
        keep.push(p);
      }
      club.squad = keep;
      for (const pos in D.SQUAD_SHAPE) {
        while (club.squad.filter((p) => p.pos === pos).length < D.SQUAD_SHAPE[pos]) {
          const y = D.genPlayer(pos, club.base - U.rnd(4, 10), U.rint(17, 19));
          club.squad.push(y);
        }
      }
      D.numberSquad(club.squad);
      for (const p of club.squad) p.season = { j: 0, g: 0, a: 0, nota: 0 };
    }
    w.season++;
    w.league = C.newLeague(Object.keys(w.clubs));
    C.refreshFree(w);
  };
  C.develop = function (p, noAge) {
    if (!noAge) p.age++;
    const ovr = D.overall(p);
    const keys = D.ATTR.filter((k) => k !== (p.pos === 'GOL' ? 'xx' : 'gol'));
    if (p.age <= 23 && ovr < p.pot) for (let i = 0; i < 3; i++) { const k = U.pick(keys); p.a[k] = Math.min(95, p.a[k] + U.rint(1, 3)); }
    else if (p.age >= 31) for (const k of ['vel', 'fis']) p.a[k] = Math.max(20, p.a[k] - U.rint(1, 3));
    p.value = D.value(p);
  };

  // monta as opções de partida para o motor
  C.side = function (club, lineupObj, cards, human) {
    return { club: { id: club.id, name: club.name, short: club.short, c1: club.c1, c2: club.c2, style: club.style, shorts: club.shorts }, lineup: lineupObj.lineup, bench: lineupObj.bench, formation: lineupObj.formation, cards, human: !!human };
  };
  C.aiCards = function () { return U.shuffle(Object.keys(D.CARDS)).slice(0, 3); };

  // ---------- salvamento ----------
  C.KEY = { tec: 'cnh_tec_v1', jog: 'cnh_jog_v1', arb: 'cnh_arb_v1', opt: 'cnh_opt_v1' };
  C.save = function (type, data) { try { localStorage.setItem(C.KEY[type], JSON.stringify(data)); return true; } catch (e) { return false; } };
  C.load = function (type) { try { const s = localStorage.getItem(C.KEY[type]); return s ? JSON.parse(s) : null; } catch (e) { return null; } };
  C.del = function (type) { try { localStorage.removeItem(C.KEY[type]); } catch (e) {} };

  // ---------- notas ----------
  C.playerRating = function (st, yellow, red, result) {
    let r = 6 + st.g * 1.1 + st.as * 0.7 + st.paok * 0.04 - Math.max(0, st.pa - st.paok) * 0.08 + st.tkl * 0.25 + st.sot * 0.15 + st.sv * 0.3 - st.fl * 0.15 - yellow * 0.3 - (red ? 1.5 : 0);
    r += result > 0 ? 0.3 : result < 0 ? -0.3 : 0;
    return Math.round(U.clamp(r, 3, 10) * 10) / 10;
  };
  C.refRating = function (m) {
    const ds = m.decisions;
    const pos = m.refPos.n ? m.refPos.sum / m.refPos.n : 0.5;
    let r;
    if (!ds.length) r = 6 + pos * 1.5;
    else {
      const sum = ds.reduce((s, d) => s + d.pts, 0);
      const ratio = sum / (2 * ds.length);
      r = 3.8 + ratio * 4.6 + pos * 1.6;
    }
    if (m.temperature > 75) r -= 0.6;
    return { nota: Math.round(U.clamp(r, 1, 10) * 10) / 10, pos };
  };
  // custo de treino de um atributo (carreira de jogador)
  C.trainCost = function (v) { return 15 + Math.max(0, v - 50) * 3; };
})();
