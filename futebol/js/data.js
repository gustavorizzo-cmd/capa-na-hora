// Dados do jogo: campo, clubes, nomes, posições, formações, cartas táticas, árbitros
(function () {
  const CN = globalThis.CN, U = CN.U;
  const D = (CN.D = {});

  // Campo (1 unidade = 10 cm). Campo de 105 x 68 m.
  D.FW = 1050; D.FH = 680;
  D.GOAL_HALF = 36.6; D.GOAL_H = 24.4;
  D.BOX_D = 165; D.BOX_HALF = 201.5;
  D.SMALL_D = 55; D.SMALL_HALF = 91.6;
  D.PEN_SPOT = 110; D.CIRCLE = 91.5;

  D.FIRST = ['João', 'Pedro', 'Lucas', 'Mateus', 'Gabriel', 'Rafael', 'Bruno', 'Thiago', 'Diego', 'Caio', 'Vinícius', 'Felipe', 'André', 'Rodrigo', 'Leandro', 'Marcos', 'Igor', 'Danilo', 'Renan', 'Wesley', 'Ítalo', 'Murilo', 'Otávio', 'Henrique', 'Davi', 'Samuel', 'Kaique', 'Breno', 'Luan', 'Everton', 'Fabrício', 'Gustavo', 'Alan', 'Robson', 'Cristian', 'Nícolas', 'Yuri', 'Elias', 'Paulo', 'Heitor', 'Enzo', 'Arthur', 'Miguel', 'Ruan', 'Alisson', 'Jefferson', 'Wellington', 'Douglas'];
  D.LAST = ['Silva', 'Souza', 'Costa', 'Oliveira', 'Pereira', 'Lima', 'Carvalho', 'Ferreira', 'Rocha', 'Almeida', 'Nascimento', 'Araújo', 'Barbosa', 'Ribeiro', 'Gomes', 'Martins', 'Teixeira', 'Moura', 'Cardoso', 'Batista', 'Freitas', 'Campos', 'Monteiro', 'Pinto', 'Dias', 'Ramos', 'Vieira', 'Nunes', 'Mendes', 'Cunha', 'Tavares', 'Prado', 'Bezerra', 'Macedo', 'Siqueira', 'Brandão', 'Coelho', 'Fontes'];
  D.NICK = ['Juninho', 'Tiquinho', 'Paulinho', 'Neguinho', 'Bolinha', 'Dudu', 'Careca', 'Zé Roberto', 'Toninho', 'Pirulito', 'Cafu-Cafu', 'Tchê', 'Biro', 'Lelê', 'Fumaça', 'Canhota', 'Foguete', 'Xodó'];

  D.genName = () => {
    const r = Math.random();
    if (r < 0.12) return U.pick(D.NICK);
    if (r < 0.45) return U.pick(D.FIRST);
    if (r < 0.7) return U.pick(D.LAST);
    return U.pick(D.FIRST) + ' ' + U.pick(D.LAST);
  };

  D.POS = ['GOL', 'ZAG', 'LAT', 'VOL', 'MEI', 'ATA'];
  D.POS_NAME = { GOL: 'Goleiro', ZAG: 'Zagueiro', LAT: 'Lateral', VOL: 'Volante', MEI: 'Meia', ATA: 'Atacante' };
  D.ATTR = ['vel', 'chu', 'pas', 'dri', 'def', 'fis', 'gol'];
  D.ATTR_NAME = { vel: 'Velocidade', chu: 'Chute', pas: 'Passe', dri: 'Drible', def: 'Defesa', fis: 'Físico', gol: 'Goleiro' };

  const PROF = {
    GOL: { vel: -15, chu: -25, pas: -10, dri: -25, def: -20, fis: 0, gol: 10 },
    ZAG: { vel: -4, chu: -12, pas: -4, dri: -10, def: 9, fis: 7, gol: -55 },
    LAT: { vel: 7, chu: -6, pas: 2, dri: 0, def: 3, fis: 0, gol: -55 },
    VOL: { vel: -2, chu: -4, pas: 5, dri: -3, def: 6, fis: 5, gol: -55 },
    MEI: { vel: 2, chu: 3, pas: 8, dri: 7, def: -10, fis: -3, gol: -55 },
    ATA: { vel: 6, chu: 9, pas: -2, dri: 5, def: -18, fis: 2, gol: -55 },
  };
  const W = {
    GOL: { gol: 0.8, fis: 0.1, pas: 0.1 },
    ZAG: { def: 0.45, fis: 0.25, vel: 0.1, pas: 0.1, dri: 0.1 },
    LAT: { vel: 0.3, def: 0.3, pas: 0.2, dri: 0.1, fis: 0.1 },
    VOL: { def: 0.35, pas: 0.3, fis: 0.2, vel: 0.05, dri: 0.1 },
    MEI: { pas: 0.35, dri: 0.3, chu: 0.15, vel: 0.1, fis: 0.1 },
    ATA: { chu: 0.4, vel: 0.25, dri: 0.2, fis: 0.1, pas: 0.05 },
  };
  D.PROF = PROF;
  D.overall = (p, pos) => {
    pos = pos || p.pos;
    const w = W[pos];
    let s = 0;
    for (const k in w) s += p.a[k] * w[k];
    return Math.round(s);
  };
  // quão bem o jogador rende numa função diferente da sua
  D.fit = (p, role) => {
    if (p.pos === role) return D.overall(p, role);
    const near = { ZAG: ['VOL', 'LAT'], LAT: ['ZAG', 'MEI'], VOL: ['ZAG', 'MEI'], MEI: ['VOL', 'ATA', 'LAT'], ATA: ['MEI'], GOL: [] };
    if (role === 'GOL' || p.pos === 'GOL') return D.overall(p, role) - 25;
    return D.overall(p, role) - (near[p.pos].includes(role) ? 4 : 9);
  };
  D.value = (p) => {
    const o = D.overall(p);
    const ageF = p.age <= 21 ? 1.4 : p.age <= 26 ? 1.2 : p.age <= 30 ? 1 : p.age <= 33 ? 0.6 : 0.3;
    return Math.max(20000, Math.round((Math.pow(Math.max(o - 40, 1), 2.2) * 420 * ageF) / 1000) * 1000);
  };
  D.genPlayer = (pos, level, age) => {
    const a = {};
    for (const k of D.ATTR) a[k] = U.clamp(Math.round(level + (PROF[pos][k] || 0) + U.rnd(-7, 7)), 12, 95);
    age = age || U.rint(18, 34);
    const p = { id: U.id(), name: D.genName(), pos, age, a, num: 0 };
    const ovr = D.overall(p);
    p.pot = Math.min(95, ovr + Math.max(0, 26 - age) * U.rnd(0.6, 1.8));
    p.value = D.value(p);
    p.wage = Math.round(p.value * 0.004 / 100) * 100 + 800;
    p.season = { j: 0, g: 0, a: 0, nota: 0 };
    return p;
  };

  // Clubes fictícios
  D.CLUBS = [
    { id: 'cap', name: 'Atlético Capivara', short: 'CAP', c1: '#c0392b', c2: '#ffffff', base: 73, city: 'Capivari' },
    { id: 'tub', name: 'Tubarões do Litoral', short: 'TUB', c1: '#1f4e9c', c2: '#ffffff', base: 75, city: 'Praia Funda' },
    { id: 'fer', name: 'Ferroviário do Norte', short: 'FER', c1: '#1b1b1b', c2: '#e74c3c', base: 71, city: 'Trilhos' },
    { id: 'pac', name: 'Real Paçoca', short: 'PAÇ', c1: '#8e5a2b', c2: '#f5deb3', base: 69, city: 'Amendoim' },
    { id: 'man', name: 'Sociedade Mandacaru', short: 'MAN', c1: '#e67e22', c2: '#1b1b1b', base: 67, city: 'Sertãozinho' },
    { id: 'var', name: 'Unidos da Várzea', short: 'VÁR', c1: '#f1c40f', c2: '#145a32', base: 65, city: 'Beira-Rio' },
    { id: 'ven', name: 'EC Ventania', short: 'VEN', c1: '#85c1e9', c2: '#1b2631', base: 63, city: 'Serra Alta' },
    { id: 'jab', name: 'GR Jabuti', short: 'JAB', c1: '#7d3c98', c2: '#f4d03f', base: 61, city: 'Lagoa Mansa' },
  ];

  // ligas: a fictícia e as que vêm de arquivos de dados (ex.: js/data_br2026.js)
  D.LEAGUES = D.LEAGUES || {};
  D.LEAGUES.capa = { id: 'capa', name: 'Liga Capa na Hora (clubes fictícios)', short: 'Liga fictícia', clubs: D.CLUBS };
  D.setLeague = (id) => { const L = D.LEAGUES[id] || D.LEAGUES.capa; D.LEAGUE = L; D.CLUBS = L.clubs; return L; };
  D.LEAGUE = D.LEAGUES.capa;

  // edições feitas no Editor de jogadores (nome, número, posição, geral, idade e visual)
  D.EDIT_KEY = 'cnh_edit_v1';
  D.edits = {};
  try { if (typeof localStorage !== 'undefined') D.edits = JSON.parse(localStorage.getItem(D.EDIT_KEY) || '{}') || {}; } catch (e) { D.edits = {}; }
  D.saveEdits = () => { try { localStorage.setItem(D.EDIT_KEY, JSON.stringify(D.edits)); return true; } catch (e) { return false; } };
  D.playerUid = (club, row) => club.id + ':' + row[0] + ':' + row[1];
  // ajusta os atributos para o geral bater com o valor pedido
  D.fitOverall = (p, target) => {
    for (let k = 0; k < 8; k++) {
      const d = target - D.overall(p);
      if (!d) break;
      for (const a of D.ATTR) p.a[a] = U.clamp(p.a[a] + d, 12, 97);
    }
  };
  // jogador real a partir da linha do arquivo de dados: [número, nome, posição, geral, idade, país]
  D.realPlayer = (club, row) => {
    const uid = D.playerUid(club, row);
    const e = D.edits[uid] || {};
    const pos = e.pos || row[2], ovr = e.ovr || row[3], age = e.age || row[4];
    const p = D.genPlayer(pos, ovr, age);
    D.fitOverall(p, ovr);
    p.name = e.name || row[1]; p.num = e.num || row[0]; p.nat = row[5] || ''; p.uid = uid; p.real = true;
    if (e.look) p.look = Object.assign({}, e.look);
    const o = D.overall(p);
    p.pot = Math.round(Math.min(95, o + Math.max(0, 25 - p.age) * 1.3));
    p.value = D.value(p);
    p.wage = Math.round(p.value * 0.004 / 100) * 100 + 800;
    return p;
  };

  D.SQUAD_SHAPE = { GOL: 2, ZAG: 4, LAT: 3, VOL: 3, MEI: 3, ATA: 3 };
  D.makeSquad = (club) => {
    if (club.players) return club.players.map((row) => D.realPlayer(club, row));
    const sq = [];
    for (const pos in D.SQUAD_SHAPE) {
      for (let i = 0; i < D.SQUAD_SHAPE[pos]; i++) {
        const lvl = club.base + (i === 0 ? 3 : i === 1 ? 0 : -5) + U.rnd(-3, 3);
        sq.push(D.genPlayer(pos, lvl));
      }
    }
    D.numberSquad(sq);
    return sq;
  };
  D.numberSquad = (sq) => {
    const used = new Set(sq.filter((p) => p.num).map((p) => p.num));
    const pref = { GOL: [1, 12], ZAG: [3, 4, 13, 14], LAT: [2, 6, 16], VOL: [5, 8, 15], MEI: [10, 7, 18], ATA: [9, 11, 19] };
    for (const p of sq) {
      if (p.num) continue;
      let n = (pref[p.pos] || []).find((x) => !used.has(x));
      if (!n) { n = 20; while (used.has(n)) n++; }
      p.num = n; used.add(n);
    }
  };

  // Formações: [função, x (0 = gol próprio, 1 = gol adversário), y (0..1)]
  D.FORMATIONS = {
    '4-4-2': [['GOL', 0.03, 0.5], ['LAT', 0.22, 0.13], ['ZAG', 0.18, 0.37], ['ZAG', 0.18, 0.63], ['LAT', 0.22, 0.87], ['MEI', 0.45, 0.15], ['VOL', 0.4, 0.38], ['VOL', 0.4, 0.62], ['MEI', 0.45, 0.85], ['ATA', 0.68, 0.38], ['ATA', 0.68, 0.62]],
    '4-3-3': [['GOL', 0.03, 0.5], ['LAT', 0.22, 0.13], ['ZAG', 0.18, 0.37], ['ZAG', 0.18, 0.63], ['LAT', 0.22, 0.87], ['VOL', 0.36, 0.5], ['MEI', 0.46, 0.3], ['MEI', 0.46, 0.7], ['ATA', 0.66, 0.18], ['ATA', 0.7, 0.5], ['ATA', 0.66, 0.82]],
    '3-5-2': [['GOL', 0.03, 0.5], ['ZAG', 0.18, 0.25], ['ZAG', 0.16, 0.5], ['ZAG', 0.18, 0.75], ['LAT', 0.42, 0.1], ['VOL', 0.36, 0.38], ['VOL', 0.36, 0.62], ['LAT', 0.42, 0.9], ['MEI', 0.5, 0.5], ['ATA', 0.68, 0.38], ['ATA', 0.68, 0.62]],
    '4-2-3-1': [['GOL', 0.03, 0.5], ['LAT', 0.22, 0.13], ['ZAG', 0.18, 0.37], ['ZAG', 0.18, 0.63], ['LAT', 0.22, 0.87], ['VOL', 0.34, 0.38], ['VOL', 0.34, 0.62], ['MEI', 0.5, 0.18], ['MEI', 0.5, 0.5], ['MEI', 0.5, 0.82], ['ATA', 0.7, 0.5]],
    '5-3-2': [['GOL', 0.03, 0.5], ['LAT', 0.26, 0.1], ['ZAG', 0.17, 0.3], ['ZAG', 0.15, 0.5], ['ZAG', 0.17, 0.7], ['LAT', 0.26, 0.9], ['VOL', 0.38, 0.5], ['MEI', 0.45, 0.28], ['MEI', 0.45, 0.72], ['ATA', 0.68, 0.38], ['ATA', 0.68, 0.62]],
  };

  // Cartas táticas (mecânica nova): usadas durante a partida, uma de cada vez
  D.CARDS = {
    pressao: { nome: 'Pressão Alta', icon: '🔥', desc: 'Linhas adiantadas e 2 jogadores na pressão. Cansa mais.' },
    retranca: { nome: 'Retranca', icon: '🧱', desc: 'Time compacto e recuado. Difícil de furar.' },
    contra: { nome: 'Contra-ataque', icon: '⚡', desc: 'Atacantes esperam na frente e o time busca a bola longa.' },
    toque: { nome: 'Toque de Bola', icon: '🎯', desc: 'Passes bem mais precisos e paciência na troca.' },
    chuveirinho: { nome: 'Chuveirinho', icon: '🌧️', desc: 'Cruzamentos na área e cabeceios mais fortes.' },
    catimba: { nome: 'Catimba', icon: '🎭', desc: 'Cava faltas e esfria o jogo. Árbitro rigoroso pode punir!' },
  };
  D.CARD_TIME = 60; // segundos reais

  D.WEATHER = {
    sol: { nome: 'Sol', icon: '☀️', desc: 'Condições normais.' },
    chuva: { nome: 'Chuva', icon: '🌧️', desc: 'Bola corre mais e escapa no domínio. Carrinhos deslizam longe.' },
    vento: { nome: 'Vento', icon: '💨', desc: 'Bolas pelo alto são desviadas pelo vento.' },
  };
  D.randomWeather = () => { const r = Math.random(); return r < 0.6 ? 'sol' : r < 0.82 ? 'chuva' : 'vento'; };

  // Árbitros com personalidade (mecânica nova)
  D.genReferee = (tier) => {
    tier = tier || 0;
    const rigor = U.rnd(0.1, 0.95);
    const visao = Math.round(U.clamp(U.rnd(45, 85) + tier * 3, 40, 97));
    const caseiro = Math.random() < 0.35 ? U.rnd(0.2, 0.6) : U.rnd(0, 0.12);
    return { name: U.pick(D.FIRST) + ' ' + U.pick(D.LAST), rigor, visao, caseiro };
  };
  D.refProfile = (r) => {
    const t = [];
    t.push(r.rigor > 0.7 ? 'Rigoroso' : r.rigor < 0.35 ? 'Deixa o jogo correr' : 'Equilibrado');
    t.push(r.visao > 78 ? 'boa visão' : r.visao < 58 ? 'visão fraca' : 'visão média');
    if (r.caseiro > 0.2) t.push('caseiro');
    return t.join(', ');
  };

  D.REF_TIERS = ['Várzea', 'Estadual', 'Série B', 'Série A', 'Elite Internacional'];
})();
