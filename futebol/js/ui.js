// Interface (menus, pré-jogo, intervalo, pós-jogo, carreiras)
(function () {
  const CN = globalThis.CN, U = CN.U, D = CN.D, C = CN.Career;
  const $ = (s) => document.querySelector(s);
  const esc = U.esc;
  const UI = (CN.UI = { acts: {} });

  UI.opt = Object.assign({ halfLen: 150, difficulty: 'normal', sound: true, touch: 'auto', view: '3d', gfx: 'auto', league: 'br' }, C.load('opt') || {});
  UI.saveOpt = () => C.save('opt', UI.opt);
  UI.squadMax = () => 40;
  UI.applyLeague = () => { D.setLeague(UI.opt.league); UI.quickState = null; };

  UI.init = function () {
    const el = $('#ui');
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]');
      if (!b || b.disabled) return;
      const f = UI.acts[b.dataset.act];
      if (f) { CN.Sfx.init(); f(b.dataset.arg, b); }
    });
    el.addEventListener('change', (e) => {
      const b = e.target.closest('[data-chg]');
      if (!b) return;
      const f = UI.acts[b.dataset.chg];
      if (f) f(b.value, b);
    });
    $('#refPanel').addEventListener('click', (e) => {
      const b = e.target.closest('[data-dec]');
      if (b && CN.G.match) { CN.G.match.refDecide(b.dataset.dec); UI.refPanel(null); }
    });
    $('#cardBar').addEventListener('click', (e) => {
      const b = e.target.closest('[data-card]');
      const m = CN.G.match;
      if (b && m && m.humanSide != null && !m.lockedId) m.playCard(m.teams[m.humanSide], +b.dataset.card);
    });
    $('#btnPause').addEventListener('click', () => UI.togglePause());
    $('#rotateOk').addEventListener('click', () => { UI.rotOk = true; $('#hud').classList.add('rot-ok'); });
  };

  // ---------- helpers ----------
  UI.screen = function (html, acts, cls) {
    UI.acts = acts || {};
    const el = $('#ui');
    el.className = 'show ' + (cls || '');
    el.innerHTML = '<div class="panel">' + html + '</div>';
    el.scrollTop = 0;
  };
  UI.hide = function () { $('#ui').className = ''; $('#ui').innerHTML = ''; };
  const crest = (c, big) => `<span class="crest${big ? ' big' : ''}" style="background:${c.c1};color:${c.c2};border-color:${c.c2}">${esc(c.short)}</span>`;
  const bar = (v, col) => `<span class="bar"><i style="width:${Math.round(U.clamp(v, 0, 1) * 100)}%;background:${col || '#5dade2'}"></i></span>`;
  const ovrCls = (o) => (o >= 78 ? 'o4' : o >= 70 ? 'o3' : o >= 62 ? 'o2' : 'o1');
  const stars = (s) => { const n = U.clamp(Math.round((s - 55) / 4), 1, 5); return '★'.repeat(n) + '☆'.repeat(5 - n); };
  UI.toast = function (t) {
    const d = document.createElement('div'); d.className = 'toast'; d.textContent = t; document.body.appendChild(d);
    setTimeout(() => d.remove(), 2600);
  };

  // ---------- menu principal ----------
  UI.menu = function () {
    CN.G.startDemo();
    const saves = { tec: C.load('tec'), jog: C.load('jog'), arb: C.load('arb') };
    const cont = (t, label) => saves[t] ? `<button class="btn alt" data-act="cont" data-arg="${t}">▶ Continuar: ${label}</button>` : '';
    UI.screen(`
      <div class="logo"><span>⚽</span> CAPA NA HORA</div>
      <p class="sub">Futebol de várzea à elite — com Embalo, Hora H, cartas táticas e árbitro de verdade.</p>
      <div class="menu">
        <button class="btn big" data-act="quick">Partida Rápida</button>
        ${cont('tec', 'Técnico')}${cont('jog', 'Jogador')}${cont('arb', 'Árbitro')}
        <button class="btn" data-act="tecNew">🧑‍💼 Carreira de Técnico</button>
        <button class="btn" data-act="jogNew">🏃 Carreira de Jogador</button>
        <button class="btn" data-act="arbNew">🧑‍⚖️ Carreira de Árbitro</button>
        <button class="btn ghost" data-act="editor">✏️ Editor de jogadores</button>
        <div class="row2"><button class="btn ghost" data-act="help">Como jogar</button><button class="btn ghost" data-act="opts">Opções</button></div>
        <p class="small" style="text-align:center">Liga: <b>${esc(D.LEAGUE.name)}</b> · troque em Opções</p>
      </div>`, {
      editor: () => UI.editor(),
      quick: () => UI.quickSetup(),
      cont: (t) => { const s = C.load(t); CN.G.car = s; ({ tec: UI.tecHub, jog: UI.jogHub, arb: UI.arbHub })[t](); },
      tecNew: () => UI.confirmNew('tec', UI.tecNew),
      jogNew: () => UI.confirmNew('jog', UI.jogNew),
      arbNew: () => UI.confirmNew('arb', UI.arbNew),
      help: () => UI.help(),
      opts: () => UI.options(),
    }, 'menu-bg');
  };
  UI.confirmNew = function (t, fn) {
    if (!C.load(t)) return fn();
    UI.screen(`<h2>Começar de novo?</h2><p>Já existe uma carreira salva. Uma nova carreira apaga a anterior.</p>
      <div class="menu"><button class="btn" data-act="yes">Sim, nova carreira</button><button class="btn ghost" data-act="no">Voltar</button></div>`,
      { yes: () => { C.del(t); fn(); }, no: () => UI.menu() });
  };

  UI.options = function () {
    const o = UI.opt;
    const sel = (name, arr, cur) => `<select data-chg="${name}">${arr.map(([v, l]) => `<option value="${v}"${String(v) === String(cur) ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
    UI.screen(`<h2>Opções</h2>
      <label class="field">Visual ${sel('view', [['3d', '3D (estádio)'], ['2d', '2D clássico (visão de cima)']], o.view)}</label>
      <label class="field">Liga ${sel('league', Object.values(D.LEAGUES).map((L) => [L.id, L.name]), o.league)}</label>
      <label class="field">Gráficos 3D ${sel('gfx', [['auto', 'Automático'], ['alto', 'Alto (sombras nítidas)'], ['medio', 'Médio'], ['baixo', 'Baixo (celular fraco)']], o.gfx)}</label>
      <label class="field">Duração da partida ${sel('half', [[90, '3 min'], [150, '5 min'], [240, '8 min'], [360, '12 min']], o.halfLen)}</label>
      <label class="field">Dificuldade ${sel('diff', [['facil', 'Fácil'], ['normal', 'Normal'], ['dificil', 'Difícil']], o.difficulty)}</label>
      <label class="field">Som ${sel('sound', [['1', 'Ligado'], ['0', 'Desligado']], o.sound ? '1' : '0')}</label>
      <label class="field">Controles de toque ${sel('touch', [['auto', 'Automático'], ['on', 'Sempre'], ['off', 'Nunca']], o.touch)}</label>
      <div class="menu"><button class="btn" data-act="back">Voltar</button></div>`, {
      view: (v) => { o.view = v; UI.saveOpt(); },
      gfx: (v) => { o.gfx = v; UI.saveOpt(); CN.G.applyGfx(); },
      league: (v) => { o.league = v; UI.saveOpt(); UI.applyLeague(); CN.G.demo = null; },
      half: (v) => { o.halfLen = +v; UI.saveOpt(); },
      diff: (v) => { o.difficulty = v; UI.saveOpt(); },
      sound: (v) => { o.sound = v === '1'; CN.Sfx.on = o.sound; UI.saveOpt(); },
      touch: (v) => { o.touch = v; UI.saveOpt(); },
      back: () => UI.menu(),
    });
  };

  UI.help = function (back) {
    UI.screen(`<h2>Como jogar</h2>
      <div class="cols">
      <div><h3>Controles</h3>
      <table class="keys">
        <tr><td>WASD / Setas</td><td>Mover</td></tr>
        <tr><td>J (ou Z)</td><td>Toque: passe · Segurar: lançamento · Sem bola: desarme</td></tr>
        <tr><td>K (ou X)</td><td>Segurar e soltar: chute com força · Sem bola: carrinho</td></tr>
        <tr><td>L / Shift</td><td>Correr · Segurar ao soltar o chute: <b>chute colocado com efeito</b></td></tr>
        <tr><td>Espaço / Q</td><td>Trocar jogador · Na carreira de jogador: <b>pedir a bola</b></td></tr>
        <tr><td>E</td><td>Ativar <b>Hora H</b></td></tr>
        <tr><td>1 · 2 · 3</td><td>Usar carta tática · Como árbitro: decisões</td></tr>
        <tr><td>Esc / P</td><td>Pausa</td></tr>
      </table>
      <p class="small">No celular, use o analógico à esquerda e os botões à direita (de preferência na horizontal). Controle de videogame também funciona.</p>
      <p class="small">Mire o chute com a direção (cima/baixo escolhe o canto). Apertar passe ou chute com a bola chegando = <b>de primeira</b>.</p>
      </div>
      <div><h3>Mecânicas novas</h3>
      <p><b>⚡ Embalo e Hora H</b> — passes certos, desarmes, defesas e escanteios enchem a barra de Embalo. Sofrer gol dá um empurrão de raça. Barra cheia: aperte E e o time joga 12 segundos mais rápido, preciso e sem cansar.</p>
      <p><b>🃏 Cartas táticas</b> — escolha 3 antes do jogo e use uma de cada vez por 60 s: Pressão Alta, Retranca, Contra-ataque, Toque de Bola, Chuveirinho e Catimba.</p>
      <p><b>🧑‍⚖️ Árbitro em campo</b> — o juiz corre pelo campo e só marca o que vê. Cada um tem rigor, visão e às vezes é caseiro. Jogadores simulam faltas; com catimba simulam mais.</p>
      <p><b>🌡 Temperatura do jogo</b> — faltas não marcadas e erros do juiz esquentam o jogo, e as entradas ficam mais duras.</p>
      <p><b>🌦 Clima</b> — chuva deixa a bola mais rápida e o domínio difícil; vento desvia bolas pelo alto.</p>
      <p><b>🔋 Fôlego</b> — correr cansa; jogador cansado perde velocidade e precisão.</p>
      </div></div>
      <h3>Carreira de Árbitro</h3>
      <p>Você controla o juiz. Fique perto do lance (nem colado, nem longe) e fora da linha de passe. Quando houver contato, o jogo fica em câmera lenta: escolha <b>Seguir, Vantagem, Falta, Amarelo, Vermelho</b> ou <b>Simulação</b>. Quanto mais perto e com a visão livre, mais clara é a informação do lance. Acertos e posicionamento geram sua nota; boas notas levam à promoção até a Elite.</p>
      <div class="menu"><button class="btn" data-act="back">Voltar</button></div>`, { back: () => (back ? back() : UI.menu()) });
  };

  // ---------- editor de jogadores ----------
  // edita nome, número, posição, geral, idade e visual dos jogadores da liga escolhida (salvo no aparelho)
  UI.editor = function (clubId) {
    const L = D.LEAGUE, clubs = L.clubs;
    const club = clubs.find((c) => c.id === clubId) || clubs[0];
    UI.edClub = club.id;
    const rows = club.players ? club.players.map((r) => ({ r, uid: D.playerUid(club, r) })) : null;
    const posOrder = (p) => D.POS.indexOf(p);
    const list = rows ? rows.map(({ r, uid }, i) => {
      const e = D.edits[uid] || {};
      return { i, uid, num: e.num || r[0], name: e.name || r[1], pos: e.pos || r[2], ovr: e.ovr || r[3], edited: !!D.edits[uid] };
    }).sort((a, b) => posOrder(a.pos) - posOrder(b.pos) || b.ovr - a.ovr) : [];
    const n = Object.keys(D.edits).length;
    UI.screen(`<div class="hub-head"><h2>✏️ Editor de jogadores</h2><button class="btn sm ghost" data-act="back">Menu</button></div>
      <p class="small">${esc(L.name)} · as mudanças valem para partidas e carreiras novas. ${n ? n + ' jogador(es) editado(s).' : ''}</p>
      <label class="field">Clube <select data-chg="club">${clubs.map((c) => `<option value="${c.id}"${c.id === club.id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      ${rows ? `<div class="card-box"><table class="squad"><tr><th>Nº</th><th>Pos</th><th>Nome</th><th>Geral</th><th></th></tr>
      ${list.map((p) => `<tr><td>${p.num}</td><td><span class="pos">${p.pos}</span></td><td>${esc(p.name)}${p.edited ? ' <span class="small">✏️</span>' : ''}</td><td><span class="ovr ${ovrCls(p.ovr)}">${p.ovr}</span></td><td><button class="btn xs" data-act="edit" data-arg="${p.i}">Editar</button></td></tr>`).join('')}</table></div>`
        : '<p>Os clubes fictícios são sorteados a cada jogo e não têm elenco fixo. Escolha uma liga real em Opções para editar.</p>'}
      <div class="menu"><div class="row2"><button class="btn sm ghost" data-act="exp">Exportar edições</button><button class="btn sm ghost" data-act="imp">Importar edições</button></div></div>`, {
      back: () => UI.menu(),
      club: (v) => UI.editor(v),
      edit: (i) => UI.editPlayer(club, +i),
      exp: () => UI.editorIO(true),
      imp: () => UI.editorIO(false),
    });
  };
  UI.editPlayer = function (club, idx) {
    const row = club.players[idx], uid = D.playerUid(club, row);
    const Lk = CN.Look;
    const orig = { name: row[1], num: row[0], pos: row[2], ovr: row[3], age: row[4] };
    const e = Object.assign({}, orig, D.edits[uid] || {});
    e.look = Object.assign({}, Lk ? Lk.defaultFor(uid) : {}, (D.edits[uid] || {}).look || {});
    const sw = (key, pal, cur) => pal.map((c, i) => `<button class="sw${i === cur ? ' on' : ''}" style="background:${c}" data-act="${key}" data-arg="${i}" title="${key === 'hc' ? Lk.HAIRC_NAMES[i] : ''}"></button>`).join('');
    const opt = (arr, cur) => arr.map((t, i) => `<option value="${i}"${i === cur ? ' selected' : ''}>${t}</option>`).join('');
    const draw = () => {
      UI.screen(`<div class="hub-head"><h2>${esc(e.name)}</h2><button class="btn sm ghost" data-act="back">Voltar</button></div>
        <p class="small">${esc(club.name)} · original: ${esc(orig.name)}, nº ${orig.num}, ${orig.pos}, geral ${orig.ovr}</p>
        <div class="ed">
          <div class="ed-prev"><canvas id="edPrev" width="220" height="300"></canvas><p class="small">${CN.G.r3d && CN.G.r3d.ok ? 'Prévia 3D' : 'Prévia 3D indisponível neste aparelho'}</p></div>
          <div class="ed-form">
            <label class="field">Nome <input data-chg="name" value="${esc(e.name)}" maxlength="24"></label>
            <label class="field">Número <input data-chg="num" type="number" min="1" max="99" value="${e.num}"></label>
            <label class="field">Posição <select data-chg="pos">${D.POS.map((p) => `<option${p === e.pos ? ' selected' : ''} value="${p}">${D.POS_NAME[p]}</option>`).join('')}</select></label>
            <label class="field">Geral <span><input data-chg="ovr" type="range" min="40" max="95" value="${e.ovr}"> <b>${e.ovr}</b></span></label>
            <label class="field">Idade <input data-chg="age" type="number" min="15" max="45" value="${e.age}"></label>
            <div class="field"><span>Pele</span><span class="sws">${sw('skin', Lk.SKIN, e.look.skin)}</span></div>
            <label class="field">Cabelo <select data-chg="hair">${opt(Lk.STYLES, e.look.hair)}</select></label>
            <div class="field"><span>Cor do cabelo</span><span class="sws">${sw('hc', Lk.HAIRC, e.look.hairColor)}</span></div>
            <label class="field">Barba <select data-chg="beard">${opt(Lk.BEARDS, e.look.beard)}</select></label>
            <label class="field">Altura <select data-chg="h">${Lk.HEIGHTS.map(([v, t]) => `<option value="${v}"${v === e.look.h ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
          </div>
        </div>
        <div class="menu"><button class="btn big" data-act="save">Salvar</button><button class="btn ghost" data-act="reset">Voltar ao original</button></div>`, acts);
      const cv = document.querySelector('#edPrev');
      if (CN.G.r3d && CN.G.r3d.ok && CN.Preview3D) {
        try { UI.prev = new CN.Preview3D(cv, CN.G.r3d); UI.prev.show(club, e.pos === 'GOL', e.look, e.num, e.name); } catch (err) { UI.prev = null; }
      }
    };
    const refresh = () => { if (UI.prev) UI.prev.show(club, e.pos === 'GOL', e.look, e.num, e.name); };
    const acts = {
      back: () => UI.editor(club.id),
      name: (v) => { e.name = v.trim() || orig.name; },
      num: (v) => { e.num = U.clamp(Math.round(+v) || orig.num, 1, 99); refresh(); },
      pos: (v) => { e.pos = v; refresh(); },
      ovr: (v, el) => { e.ovr = +v; el.nextElementSibling.textContent = v; },
      age: (v) => { e.age = U.clamp(Math.round(+v) || orig.age, 15, 45); },
      skin: (i, b) => { e.look.skin = +i; b.parentNode.querySelectorAll('.sw').forEach((x) => x.classList.toggle('on', x === b)); refresh(); },
      hc: (i, b) => { e.look.hairColor = +i; b.parentNode.querySelectorAll('.sw').forEach((x) => x.classList.toggle('on', x === b)); refresh(); },
      hair: (v) => { e.look.hair = +v; refresh(); },
      beard: (v) => { e.look.beard = +v; refresh(); },
      h: (v) => { e.look.h = +v; refresh(); },
      save: () => {
        const out = { look: e.look };
        for (const k of ['name', 'num', 'pos', 'ovr', 'age']) if (e[k] !== orig[k]) out[k] = e[k];
        D.edits[uid] = out; D.saveEdits();
        UI.toast('Jogador salvo.'); UI.editor(club.id);
      },
      reset: () => { delete D.edits[uid]; D.saveEdits(); UI.toast('Jogador voltou ao original.'); UI.editor(club.id); },
    };
    draw();
  };
  UI.editorIO = function (exp) {
    const txt = exp ? esc(JSON.stringify(D.edits)) : '';
    UI.screen(`<h2>${exp ? 'Exportar' : 'Importar'} edições</h2>
      <p class="small">${exp ? 'Copie o texto abaixo e guarde (ou mande para outro aparelho).' : 'Cole aqui um texto exportado. As edições importadas se juntam às que você já tem.'}</p>
      <textarea id="edIO" rows="10" style="width:100%">${txt}</textarea>
      <div class="menu">${exp ? '' : '<button class="btn" data-act="ok">Importar</button>'}<button class="btn ghost" data-act="back">Voltar</button></div>`, {
      back: () => UI.editor(UI.edClub),
      ok: () => {
        try {
          const o = JSON.parse(document.querySelector('#edIO').value);
          if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('formato');
          let n = 0;
          for (const k in o) if (o[k] && typeof o[k] === 'object') { D.edits[k] = o[k]; n++; }
          D.saveEdits(); UI.toast(n + ' jogador(es) importado(s).'); UI.editor(UI.edClub);
        } catch (err) { UI.toast('Texto inválido.'); }
      },
    });
  };

  // ---------- partida rápida ----------
  UI.quickSetup = function () {
    const st = UI.quickState || (UI.quickState = { h: D.CLUBS[0].id, a: D.CLUBS[1].id, side: '0' });
    const opts = (cur) => D.CLUBS.map((c) => `<option value="${c.id}"${c.id === cur ? ' selected' : ''}>${esc(c.name)} ${stars(c.base)}</option>`).join('');
    UI.screen(`<h2>Partida Rápida</h2>
      <label class="field">Mandante <select data-chg="h">${opts(st.h)}</select></label>
      <label class="field">Visitante <select data-chg="a">${opts(st.a)}</select></label>
      <label class="field">Você <select data-chg="side">
        <option value="0"${st.side === '0' ? ' selected' : ''}>Joga com o mandante</option>
        <option value="1"${st.side === '1' ? ' selected' : ''}>Joga com o visitante</option>
        <option value="arb"${st.side === 'arb' ? ' selected' : ''}>Apita a partida (árbitro)</option>
        <option value="watch"${st.side === 'watch' ? ' selected' : ''}>Só assiste</option></select></label>
      <div class="menu"><button class="btn big" data-act="go">Avançar</button><button class="btn ghost" data-act="back">Voltar</button></div>`, {
      h: (v) => (st.h = v), a: (v) => (st.a = v), side: (v) => (st.side = v),
      back: () => UI.menu(),
      go: () => {
        if (st.h === st.a) { UI.toast('Escolha dois times diferentes.'); return; }
        const H = Object.assign({}, D.CLUBS.find((c) => c.id === st.h)); H.squad = D.makeSquad(H); H.formation = '4-4-2';
        const A = Object.assign({}, D.CLUBS.find((c) => c.id === st.a)); A.squad = D.makeSquad(A); A.formation = U.pick(['4-4-2', '4-3-3', '4-2-3-1']);
        const hs = st.side === '0' ? 0 : st.side === '1' ? 1 : null;
        const mode = st.side === 'arb' ? 'arb' : st.side === 'watch' ? 'watch' : 'quick';
        UI.preMatch({
          title: 'Amistoso', home: H, away: A, humanSide: hs, mode,
          allowCards: hs != null, allowFormation: hs != null,
          onBack: () => UI.quickSetup(),
          onStart: (cfg) => {
            const xi = [C.bestXI(H, hs === 0 ? cfg.formation : H.formation), C.bestXI(A, hs === 1 ? cfg.formation : A.formation)];
            const opts = {
              mode, halfLen: UI.opt.halfLen, difficulty: UI.opt.difficulty, weather: cfg.weather, referee: mode === 'arb' ? UI.myRef('Você', 1) : cfg.referee,
              refHuman: mode === 'arb', humanSide: hs, tier: mode === 'arb' ? 1 : 0, diveMul: mode === 'arb' ? 1.4 : 1,
              home: C.side(H, xi[0], hs === 0 ? cfg.cards : C.aiCards(), hs === 0),
              away: C.side(A, xi[1], hs === 1 ? cfg.cards : C.aiCards(), hs === 1),
            };
            UI.runMatch(opts, (m) => UI.postMatch(m, UI.quickExtra(m), () => UI.menu(), 'Menu'));
          },
        });
      },
    });
  };
  UI.quickExtra = function (m) {
    if (m.mode === 'arb') return UI.refReport(m);
    return '';
  };
  UI.myRef = function (name, tier) { return { name, rigor: 0.5, visao: 70 + tier * 5, caseiro: 0 }; };

  // ---------- pré-jogo ----------
  UI.preMatch = function (cfg) {
    const referee = cfg.referee || D.genReferee(cfg.tier || 0);
    const weather = cfg.weather || D.randomWeather();
    const sel = (cfg.selCards = cfg.selCards || ['pressao', 'toque', 'contra']);
    let formation = cfg.formation || (cfg.humanSide === 0 ? cfg.home.formation : cfg.humanSide === 1 ? cfg.away.formation : '4-4-2');
    const sh = C.strength(cfg.home), sa = C.strength(cfg.away);
    const refBox = cfg.mode === 'arb' ? `<div class="card-box"><b>🧑‍⚖️ Você apita este jogo</b><p class="small">Tensão do jogo: ${cfg.tier != null ? D.REF_TIERS[cfg.tier] : 'Estadual'}. Fique perto dos lances e tome decisões rápidas.</p></div>`
      : `<div class="card-box"><b>🧑‍⚖️ Árbitro: ${esc(referee.name)}</b><div class="small">${D.refProfile(referee)}</div>
        <div class="kv"><span>Rigor</span>${bar(referee.rigor, '#f5b041')}</div><div class="kv"><span>Visão</span>${bar(referee.visao / 100, '#5dade2')}</div><div class="kv"><span>Caseiro</span>${bar(referee.caseiro * 1.6, '#ec7063')}</div></div>`;
    const cardsHtml = cfg.allowCards ? `<h3>Cartas táticas <span class="small">(escolha 3)</span></h3><div class="cards">${Object.entries(D.CARDS).map(([id, c]) => `<button class="tcard${sel.includes(id) ? ' sel' : ''}" data-act="card" data-arg="${id}"><span class="ic">${c.icon}</span><b>${c.nome}</b><span class="small">${c.desc}</span></button>`).join('')}</div>` : '';
    const formHtml = cfg.allowFormation ? `<label class="field">Formação <select data-chg="form">${Object.keys(D.FORMATIONS).map((f) => `<option${f === formation ? ' selected' : ''}>${f}</option>`).join('')}</select></label>` : '';
    UI.screen(`<h2>${esc(cfg.title || 'Pré-jogo')}</h2>
      <div class="versus">${crest(cfg.home, 1)}<div><b>${esc(cfg.home.name)}</b><div class="small">${stars(sh)} · casa</div></div><span class="x">×</span><div><b>${esc(cfg.away.name)}</b><div class="small">${stars(sa)} · fora</div></div>${crest(cfg.away, 1)}</div>
      ${cfg.extra || ''}
      <div class="cols">${refBox}<div class="card-box"><b>${D.WEATHER[weather].icon} ${D.WEATHER[weather].nome}</b><p class="small">${D.WEATHER[weather].desc}</p></div></div>
      ${formHtml}${cardsHtml}
      <div class="menu"><button class="btn big" data-act="start">${cfg.mode === 'arb' ? 'Entrar em campo' : 'Começar partida'}</button>
      ${cfg.onSim ? '<button class="btn alt" data-act="sim">Simular resultado</button>' : ''}
      <button class="btn ghost" data-act="back">Voltar</button></div>`, {
      card: (id) => {
        const i = sel.indexOf(id);
        if (i >= 0) sel.splice(i, 1); else { sel.push(id); if (sel.length > 3) sel.shift(); }
        cfg.referee = referee; cfg.weather = weather; cfg.formation = formation;
        UI.preMatch(cfg);
      },
      form: (v) => { formation = v; cfg.formation = v; },
      start: () => {
        if (cfg.allowCards && sel.length !== 3) { UI.toast('Escolha 3 cartas.'); return; }
        cfg.onStart({ cards: sel.slice(), formation, referee, weather });
      },
      sim: () => cfg.onSim({ formation }),
      back: () => cfg.onBack(),
    });
  };

  // ---------- partida ----------
  UI.useTouch = function () {
    if (UI.opt.touch === 'on') return true;
    if (UI.opt.touch === 'off') return false;
    return window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  };
  UI.runMatch = function (opts, onEnd) {
    UI.hide();
    CN.Sfx.on = UI.opt.sound;
    const m = new CN.Match(opts);
    CN.G.setMatch(m, onEnd);
    CN.G.renderer.touch = UI.useTouch();
    const hud = $('#hud');
    hud.className = 'show' + (UI.useTouch() ? ' touch' : '') + (m.mode === 'arb' ? ' ref' : '') + (m.humanSide == null && m.mode !== 'arb' ? ' watch' : '') + (m.lockedId ? ' locked' : '') + (UI.rotOk ? ' rot-ok' : '');
    UI.renderCardBar(m);
    UI.refPanel(null);
  };
  UI.renderCardBar = function (m) {
    const bar = $('#cardBar');
    if (m.humanSide == null || m.lockedId) { bar.innerHTML = ''; return; }
    const T = m.teams[m.humanSide];
    bar.innerHTML = T.cards.map((c, i) => `<button data-card="${i}" class="${c.used ? 'used' : ''}" title="${D.CARDS[c.id].nome}">${D.CARDS[c.id].icon}<small>${i + 1}</small></button>`).join('');
    UI._cardSig = '';
  };
  UI.hudTick = function (m) {
    // rótulos dos botões de toque conforme o contexto
    if (m.humanSide != null) {
      const T = m.teams[m.humanSide];
      const p = m.lockedId ? T.players.find((q) => q.id === m.lockedId) : T.ctrl;
      const own = m.ball.owner;
      const att = own && p && own === p;
      const def = own && own.side !== m.humanSide;
      const sig = (att ? 'a' : def ? 'd' : 'n') + (m.lockedId ? 'L' : '') + (T.embalo >= 100 && T.horaH <= 0 ? 'H' : '') + T.cards.map((c) => (c.used ? 1 : 0)).join('') + (T.active ? T.active.id : '');
      if (sig !== UI._cardSig) {
        UI._cardSig = sig;
        $('[data-btn=pass]').textContent = def ? 'DESARME' : 'PASSE';
        $('[data-btn=shoot]').textContent = def ? 'CARRINHO' : 'CHUTE';
        $('[data-btn=swit]').textContent = m.lockedId ? 'PEDIR' : 'TROCAR';
        $('[data-btn=hora]').classList.toggle('ready', T.embalo >= 100 && T.horaH <= 0);
        document.querySelectorAll('#cardBar [data-card]').forEach((b, i) => { b.classList.toggle('used', T.cards[i].used); b.classList.toggle('active', !!(T.active && T.active.id === T.cards[i].id)); });
      }
    }
    if (m.state === 'incident' && m.incident && !UI._incShown) UI.refPanel(m.incident);
    if (m.state !== 'incident' && UI._incShown) UI.refPanel(null);
    if (UI._incShown) { const t = $('#refTimer'); if (t) t.style.width = Math.max(0, (m.incT / 8) * 100) + '%'; }
  };
  UI.refPanel = function (inc) {
    const el = $('#refPanel');
    if (!inc) { el.className = ''; el.innerHTML = ''; UI._incShown = false; return; }
    UI._incShown = true;
    const visCol = { Clara: '#58d68d', Parcial: '#f5b041', Ruim: '#ec7063' }[inc.hint.vis];
    el.className = 'show';
    el.innerHTML = `<div class="rp-head">🧑‍⚖️ Lance aos ${esc(inc.min)} — <b>${esc(inc.off.name)}</b> × <b>${esc(inc.vic.name)}</b></div>
      <div class="rp-vis">Visão: <b style="color:${visCol}">${inc.hint.vis}</b></div>
      <div class="rp-txt">${esc(inc.hint.txt)}</div>
      <div class="rp-time"><i id="refTimer"></i></div>
      <div class="rp-btns">
        <button data-dec="seguir">1 · Seguir</button><button data-dec="vantagem">2 · Vantagem</button><button data-dec="falta">3 · Falta</button>
        <button data-dec="amarelo" class="y">4 · Falta + 🟨</button><button data-dec="vermelho" class="r">5 · Falta + 🟥</button><button data-dec="simulacao" class="s">6 · Simulação 🟨</button>
      </div>`;
  };
  UI.refKeys = function (m, inp) {
    if (m.state !== 'incident' || !m.ref.human) return;
    const map = { d1: 'seguir', d2: 'vantagem', d3: 'falta', d4: 'amarelo', d5: 'vermelho', d6: 'simulacao' };
    for (const k in map) if (inp.down[k]) { m.refDecide(map[k]); UI.refPanel(null); return; }
  };

  UI.togglePause = function () {
    const G = CN.G;
    if (!G.match || G.match.state === 'fulltime' || G.match.state === 'halftime') return;
    if (G.paused) { G.paused = false; UI.hide(); return; }
    G.paused = true;
    const m = G.match;
    const canSub = m.humanSide != null && !m.lockedId;
    UI.screen(`<h2>Pausa</h2><p class="big-score">${esc(m.teams[0].club.short)} ${m.teams[0].score} × ${m.teams[1].score} ${esc(m.teams[1].club.short)} <span class="small">${m.clockText()}</span></p>
      <div class="menu"><button class="btn big" data-act="resume">Continuar</button>
      ${canSub ? '<button class="btn" data-act="subs">Substituições</button>' : ''}
      <button class="btn ghost" data-act="help">Controles e regras</button>
      <button class="btn alt" data-act="simrest">Simular o resto da partida</button>
      ${G.car ? '' : '<button class="btn ghost" data-act="quit">Sair para o menu</button>'}</div>`, {
      resume: () => { G.paused = false; UI.hide(); },
      subs: () => UI.subsScreen(m, () => UI.togglePause2()),
      help: () => UI.help(() => UI.togglePause2()),
      simrest: () => { G.paused = false; UI.hide(); G.simRest(); },
      quit: () => { G.paused = false; G.endMatch(true); UI.menu(); },
    }, 'overlay');
  };
  UI.togglePause2 = function () { CN.G.paused = false; UI.togglePause(); };

  UI.subsScreen = function (m, back) {
    const T = m.teams[m.humanSide];
    const st = UI._subSel || (UI._subSel = { out: null });
    const onp = T.players.filter((p) => p.state !== 'sent');
    UI.screen(`<h2>Substituições <span class="small">(${T.subs}/5)</span></h2>
      <div class="cols"><div><h3>Em campo</h3><div class="list">${onp.map((p) => `<button class="li${st.out === p.id ? ' sel' : ''}" data-act="out" data-arg="${p.id}"><span class="pos">${p.role}</span> ${esc(p.name)} <span class="small">${bar(p.stamina, p.stamina > 0.4 ? '#58d68d' : '#ec7063')}</span></button>`).join('')}</div></div>
      <div><h3>Banco</h3><div class="list">${T.bench.map((p) => `<button class="li" data-act="in" data-arg="${p.id}" ${st.out && T.subs < 5 ? '' : 'disabled'}><span class="pos">${p.pos}</span> ${esc(p.name)} <span class="ovr ${ovrCls(D.overall(p))}">${D.overall(p)}</span></button>`).join('') || '<p class="small">Sem reservas.</p>'}</div></div></div>
      <div class="menu"><button class="btn" data-act="back">Voltar</button></div>`, {
      out: (id) => { st.out = id; UI.subsScreen(m, back); },
      in: (id) => {
        const outP = T.players.find((p) => p.id === st.out), inP = T.bench.find((p) => p.id === id);
        if (outP && inP) { m.substitute(m.humanSide, outP, inP); st.out = null; }
        UI.subsScreen(m, back);
      },
      back: () => { UI._subSel = null; back(); },
    }, 'overlay');
  };

  UI.statsTable = function (m) {
    const [h, a] = m.teams;
    const tp = h.stats.pos + a.stats.pos || 1;
    const rows = [
      ['Posse de bola', Math.round((h.stats.pos / tp) * 100) + '%', Math.round((a.stats.pos / tp) * 100) + '%'],
      ['Finalizações', h.stats.sh, a.stats.sh], ['No alvo', h.stats.sot, a.stats.sot],
      ['Passes certos', h.stats.paok + '/' + h.stats.pa, a.stats.paok + '/' + a.stats.pa],
      ['Desarmes', h.stats.tkl, a.stats.tkl], ['Faltas', h.stats.fl, a.stats.fl], ['Escanteios', h.stats.cor, a.stats.cor],
      ['Impedimentos', h.stats.off, a.stats.off], ['Cartões', '🟨' + h.stats.ye + ' 🟥' + h.stats.re, '🟨' + a.stats.ye + ' 🟥' + a.stats.re],
    ];
    return `<table class="stats"><tr><th>${esc(h.club.short)}</th><th></th><th>${esc(a.club.short)}</th></tr>${rows.map((r) => `<tr><td>${r[1]}</td><td class="lbl">${r[0]}</td><td>${r[2]}</td></tr>`).join('')}</table>`;
  };
  UI.scoreHead = function (m) {
    const [h, a] = m.teams;
    const gl = (s) => m.goals.filter((g) => g.side === s).map((g) => `<div>⚽ ${esc(g.name)} ${esc(g.min)}</div>`).join('');
    const cl = (s) => m.cardsLog.filter((c) => c.side === s).map((c) => `<div>${c.c === 'Y' ? '🟨' : '🟥'} ${esc(c.name)} ${esc(c.min)}</div>`).join('');
    return `<div class="versus">${crest(h.club, 1)}<div class="big-score">${h.score} × ${a.score}</div>${crest(a.club, 1)}</div>
      <div class="cols scorers"><div>${gl(0)}${cl(0)}</div><div class="r">${gl(1)}${cl(1)}</div></div>`;
  };
  UI.halftime = function (m) {
    const canSub = m.humanSide != null && !m.lockedId;
    UI.screen(`<h2>Intervalo</h2>${UI.scoreHead(m)}${UI.statsTable(m)}
      <div class="menu"><button class="btn big" data-act="go">Segundo tempo</button>${canSub ? '<button class="btn" data-act="subs">Substituições</button>' : ''}</div>`, {
      go: () => { UI.hide(); m.startSecondHalf(); },
      subs: () => UI.subsScreen(m, () => UI.halftime(m)),
    }, 'overlay');
  };
  UI.postMatch = function (m, extra, onContinue, label) {
    $('#hud').className = '';
    UI.screen(`<h2>Fim de jogo</h2>${UI.scoreHead(m)}${extra || ''}${UI.statsTable(m)}
      <div class="menu"><button class="btn big" data-act="go">${label || 'Continuar'}</button></div>`, { go: () => onContinue() }, 'overlay');
  };
  UI.refReport = function (m) {
    const r = C.refRating(m);
    const ds = m.decisions;
    const ok = ds.filter((d) => d.pts >= 2).length;
    return `<div class="card-box"><h3>Sua arbitragem — nota <span class="ovr ${ovrCls(50 + r.nota * 4)}">${r.nota.toFixed(1)}</span></h3>
      <div class="kv"><span>Posicionamento</span>${bar(r.pos, '#5dade2')}</div>
      <div class="kv"><span>Temperatura final</span>${bar(m.temperature / 100, m.temperature > 70 ? '#e74c3c' : '#f5b041')}</div>
      <p>${ds.length ? `Acertos: <b>${ok}/${ds.length}</b>` : 'Nenhum lance para decidir.'}</p>
      ${ds.length ? `<table class="stats dec"><tr><th>Min</th><th>Lance</th><th>Você</th><th>Correto</th></tr>${ds.map((d) => `<tr class="${d.pts >= 2 ? 'ok' : d.pts === 1 ? 'meh' : 'bad'}"><td>${esc(d.min)}</td><td>${esc(d.off)} × ${esc(d.vic)}</td><td>${esc(d.decTxt)}${d.timeout ? ' (tempo)' : ''}</td><td>${esc(d.expTxt)}</td></tr>`).join('')}</table>` : ''}</div>`;
    // r usado pelas carreiras também
  };

  // ======================================================================
  // CARREIRA DE TÉCNICO
  // ======================================================================
  UI.tecNew = function () {
    const st = { name: 'Professor ' + U.pick(D.LAST), club: null };
    const draw = () => UI.screen(`<h2>Carreira de Técnico</h2>
      <label class="field">Seu nome <input data-chg="name" value="${esc(st.name)}" maxlength="24"></label>
      <h3>Escolha seu clube</h3>
      <div class="clubs">${D.CLUBS.map((c) => `<button class="club${st.club === c.id ? ' sel' : ''}" data-act="pick" data-arg="${c.id}">${crest(c)}<b>${esc(c.name)}</b><span class="small">${stars(c.base)} · ${c.base >= 72 ? 'Favorito' : c.base >= 66 ? 'Meio de tabela' : 'Azarão'}</span></button>`).join('')}</div>
      <div class="menu"><button class="btn big" data-act="go" ${st.club ? '' : 'disabled'}>Assinar contrato</button><button class="btn ghost" data-act="back">Voltar</button></div>`, {
      name: (v) => (st.name = v.trim() || st.name),
      pick: (id) => { st.club = id; draw(); },
      back: () => UI.menu(),
      go: () => {
        const w = C.newWorld();
        const car = { type: 'tec', w, clubId: st.club, coach: st.name, conf: 60, xi: null, formation: w.clubs[st.club].formation, news: [], market: null };
        car.objective = UI.tecObjective(car);
        car.news.push('Bem-vindo, ' + st.name + '! A diretoria espera terminar em ' + car.objective + 'º ou melhor.');
        CN.G.car = car; C.save('tec', car); UI.tecHub();
      },
    });
    draw();
  };
  UI.tecObjective = function (car) {
    const ranks = Object.values(car.w.clubs).map((c) => ({ id: c.id, s: C.strength(c) })).sort((a, b) => b.s - a.s);
    return Math.min(8, ranks.findIndex((r) => r.id === car.clubId) + 2);
  };
  UI.tecXI = function (car) {
    const club = car.w.clubs[car.clubId];
    const F = D.FORMATIONS[car.formation];
    const ok = car.xi && car.xi.length === F.length && car.xi.every((id) => { const p = club.squad.find((x) => x.id === id); return p && !(p.susp > 0); }) && new Set(car.xi).size === F.length;
    if (!ok) { const b = C.bestXI(club, car.formation); car.xi = b.lineup.map((p) => p.id); }
    const lineup = car.xi.map((id) => club.squad.find((x) => x.id === id));
    const bench = club.squad.filter((p) => !car.xi.includes(p.id) && !(p.susp > 0)).sort((a, b) => D.overall(b) - D.overall(a)).slice(0, 7);
    return { lineup, bench, formation: car.formation };
  };
  UI.tecHub = function (tab) {
    const car = CN.G.car, w = car.w, club = w.clubs[car.clubId];
    tab = tab || UI._tecTab || 'inicio'; UI._tecTab = tab;
    if (C.seasonOver(w)) return UI.tecSeasonEnd();
    const fx = C.fixtureOf(w, car.clubId);
    const home = fx[0] === car.clubId;
    const opp = w.clubs[home ? fx[1] : fx[0]];
    const tabs = [['inicio', 'Início'], ['elenco', 'Elenco'], ['tabela', 'Tabela'], ['mercado', 'Mercado'], ['result', 'Resultados']];
    let body = '';
    if (tab === 'inicio') {
      const pos = C.position(w, car.clubId);
      const last = w.league.results.filter((r) => r.h === car.clubId || r.a === car.clubId).slice(-5);
      body = `<div class="cols"><div class="card-box"><h3>Próximo jogo — Rodada ${w.league.round + 1}/${w.league.rounds.length}</h3>
        <div class="versus sm">${crest(home ? club : opp)}<b>${esc(home ? club.name : opp.name)}</b><span class="x">×</span><b>${esc(home ? opp.name : club.name)}</b>${crest(home ? opp : club)}</div>
        <p class="small">Adversário: ${stars(C.strength(opp))} · ${C.position(w, opp.id)}º na tabela</p>
        <div class="menu"><button class="btn big" data-act="play">Ir para o jogo</button></div></div>
        <div class="card-box"><h3>Diretoria</h3><div class="kv"><span>Confiança</span>${bar(car.conf / 100, car.conf > 40 ? '#58d68d' : '#ec7063')}</div>
        <p>Objetivo: <b>${car.objective}º</b> · Agora: <b>${pos}º</b></p><p>Caixa: <b>${U.money(club.budget)}</b></p>
        <p class="small">Folha por rodada: ${U.money(club.squad.reduce((s, p) => s + p.wage, 0))}</p>
        <p class="small">Últimos: ${last.map((r) => { const my = r.h === car.clubId ? r.hg : r.ag, ot = r.h === car.clubId ? r.ag : r.hg; return `<span class="res ${my > ot ? 'v' : my < ot ? 'd' : 'e'}">${my}-${ot}</span>`; }).join(' ') || '—'}</p></div></div>
        <div class="card-box"><h3>Notícias</h3>${car.news.slice(-5).reverse().map((n) => `<p class="small">• ${esc(n)}</p>`).join('')}</div>`;
    } else if (tab === 'elenco') body = UI.tecSquad(car);
    else if (tab === 'tabela') body = UI.tableHtml(w, car.clubId);
    else if (tab === 'mercado') body = UI.tecMarket(car);
    else body = UI.resultsHtml(w, car.clubId);
    UI.screen(`<div class="hub-head">${crest(club, 1)}<div><h2>${esc(club.name)}</h2><div class="small">${esc(car.coach)} · Temporada ${w.season}</div></div><button class="btn ghost sm" data-act="menu">Menu</button></div>
      <div class="tabs">${tabs.map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-act="tab" data-arg="${k}">${l}</button>`).join('')}</div>${body}`, Object.assign({
      tab: (t) => UI.tecHub(t), menu: () => { C.save('tec', car); UI.menu(); },
      play: () => UI.tecPlay(),
    }, UI._tecActs(car)));
  };
  UI._tecActs = function (car) {
    const w = car.w, club = w.clubs[car.clubId];
    return {
      form: (v) => { car.formation = v; car.xi = null; C.save('tec', car); UI.tecHub('elenco'); },
      auto: () => { car.xi = null; UI.tecXI(car); C.save('tec', car); UI.tecHub('elenco'); },
      slot: (v, el) => {
        const i = +el.dataset.i; const prev = car.xi[i];
        const j = car.xi.indexOf(v);
        if (j >= 0) car.xi[j] = prev;
        car.xi[i] = v; C.save('tec', car); UI.tecHub('elenco');
      },
      sell: (id) => {
        const p = club.squad.find((x) => x.id === id);
        if (!p) return;
        if (club.squad.length <= 16) { UI.toast('Elenco mínimo de 16 jogadores.'); return; }
        if (p.pos === 'GOL' && club.squad.filter((x) => x.pos === 'GOL').length <= 2) { UI.toast('Mantenha pelo menos 2 goleiros.'); return; }
        const buyers = Object.values(w.clubs).filter((c) => c.id !== club.id);
        const b = U.pick(buyers);
        const price = Math.round(p.value * 0.9);
        club.squad = club.squad.filter((x) => x.id !== id); club.budget += price;
        p.num = 0; b.squad.push(p); D.numberSquad(b.squad); b.budget -= price;
        car.xi = null; car.news.push(p.name + ' vendido ao ' + b.name + ' por ' + U.money(price) + '.');
        C.save('tec', car); UI.toast('Vendido por ' + U.money(price)); UI.tecHub('elenco');
      },
      buy: (id) => {
        const free = w.free.find((x) => x.id === id);
        const f = free ? { p: free, club: null } : C.findPlayer(w, id);
        if (!f) return;
        const p = f.p;
        const price = free ? Math.round(p.value * 0.15) : Math.round(p.value * 1.25);
        if (club.budget < price) { UI.toast('Dinheiro insuficiente.'); return; }
        if (club.squad.length >= UI.squadMax()) { UI.toast('Elenco cheio (' + UI.squadMax() + ').'); return; }
        club.budget -= price;
        if (free) w.free = w.free.filter((x) => x.id !== id);
        else {
          f.club.squad = f.club.squad.filter((x) => x.id !== id); f.club.budget += price;
          if (f.club.squad.filter((x) => x.pos === p.pos).length < D.SQUAD_SHAPE[p.pos]) { f.club.squad.push(D.genPlayer(p.pos, f.club.base - 6, U.rint(17, 20))); D.numberSquad(f.club.squad); }
        }
        p.free = false; p.num = 0; club.squad.push(p); D.numberSquad(club.squad);
        car.market.ids = car.market.ids.filter((x) => x !== id);
        car.news.push('Contratado: ' + p.name + ' (' + p.pos + ', ' + D.overall(p) + ') por ' + U.money(price) + '.');
        C.save('tec', car); UI.toast('Contratado!'); UI.tecHub('mercado');
      },
    };
  };
  UI.tecSquad = function (car) {
    const club = car.w.clubs[car.clubId];
    const xi = UI.tecXI(car);
    const F = D.FORMATIONS[car.formation];
    const sorted = club.squad.slice().sort((a, b) => D.POS.indexOf(a.pos) - D.POS.indexOf(b.pos) || D.overall(b) - D.overall(a));
    const opts = (cur) => sorted.map((p) => `<option value="${p.id}"${p.id === cur ? ' selected' : ''}${p.susp > 0 ? ' disabled' : ''}>${p.pos} ${esc(p.name)} (${D.overall(p)})${p.susp > 0 ? ' — suspenso' : ''}</option>`).join('');
    return `<div class="cols"><div class="card-box"><h3>Escalação</h3>
      <label class="field">Formação <select data-chg="form">${Object.keys(D.FORMATIONS).map((f) => `<option${f === car.formation ? ' selected' : ''}>${f}</option>`).join('')}</select></label>
      <div class="xi">${F.map((s, i) => `<label class="slot"><span class="pos">${s[0]}</span><select data-chg="slot" data-i="${i}">${opts(xi.lineup[i].id)}</select><span class="ovr ${ovrCls(D.fit(xi.lineup[i], s[0]))}">${D.fit(xi.lineup[i], s[0])}</span></label>`).join('')}</div>
      <p class="small">Força do time: ${stars(C.lineupStrength(xi.lineup, car.formation))} (${C.lineupStrength(xi.lineup, car.formation).toFixed(1)})</p>
      <button class="btn sm" data-act="auto">Escalar automaticamente</button></div>
      <div class="card-box"><h3>Elenco (${club.squad.length})</h3><table class="squad"><tr><th>Pos</th><th>Nome</th><th>Id</th><th>Geral</th><th>VEL CHU PAS DRI DEF FÍS</th><th>J/G</th><th></th></tr>
      ${sorted.map((p) => `<tr class="${car.xi.includes(p.id) ? 'tit' : ''}"><td><span class="pos">${p.pos}</span></td><td>${esc(p.name)}${p.susp > 0 ? ' 🟥' : ''}</td><td>${p.age}</td><td><span class="ovr ${ovrCls(D.overall(p))}">${D.overall(p)}</span></td><td class="mono">${['vel', 'chu', 'pas', 'dri', 'def', 'fis'].map((k) => String(p.pos === 'GOL' && k === 'def' ? p.a.gol : p.a[k]).padStart(3, ' ')).join(' ')}</td><td>${p.season.j}/${p.season.g}</td><td><button class="btn xs ghost" data-act="sell" data-arg="${p.id}" title="Vender por ${U.money(p.value * 0.9)}">Vender</button></td></tr>`).join('')}</table></div></div>`;
  };
  UI.tecMarket = function (car) {
    const w = car.w, club = w.clubs[car.clubId];
    if (!car.market || car.market.round !== w.league.round || car.market.season !== w.season) {
      const pool = [];
      for (const cid in w.clubs) if (cid !== car.clubId) for (const p of w.clubs[cid].squad) pool.push(p);
      car.market = { round: w.league.round, season: w.season, ids: U.shuffle(pool).slice(0, 12).map((p) => p.id) };
    }
    const list = car.market.ids.map((id) => C.findPlayer(w, id)).filter(Boolean);
    const row = (p, from, price) => `<tr><td><span class="pos">${p.pos}</span></td><td>${esc(p.name)}</td><td>${p.age}</td><td><span class="ovr ${ovrCls(D.overall(p))}">${D.overall(p)}</span></td><td class="small">${esc(from)}</td><td>${U.money(price)}</td><td><button class="btn xs" data-act="buy" data-arg="${p.id}" ${club.budget >= price ? '' : 'disabled'}>Comprar</button></td></tr>`;
    return `<div class="card-box"><p>Caixa: <b>${U.money(club.budget)}</b> · Elenco: ${club.squad.length}/${UI.squadMax()}</p>
      <h3>Jogadores à venda</h3><table class="squad"><tr><th>Pos</th><th>Nome</th><th>Id</th><th>Geral</th><th>Clube</th><th>Preço</th><th></th></tr>
      ${list.map((f) => row(f.p, f.club.short, Math.round(f.p.value * 1.25))).join('')}</table>
      <h3>Sem clube <span class="small">(só luvas)</span></h3><table class="squad"><tr><th>Pos</th><th>Nome</th><th>Id</th><th>Geral</th><th></th><th>Luvas</th><th></th></tr>
      ${w.free.map((p) => row(p, 'Livre', Math.round(p.value * 0.15))).join('')}</table></div>`;
  };
  UI.tableHtml = function (w, mine) {
    const t = C.table(w);
    const sc = Object.values(w.league.scorers).sort((a, b) => b.g - a.g).slice(0, 6);
    return `<div class="cols"><div class="card-box"><h3>Classificação</h3><table class="table"><tr><th>#</th><th>Clube</th><th>P</th><th>J</th><th>V</th><th>E</th><th>D</th><th>SG</th></tr>
      ${t.map((r, i) => `<tr class="${r.id === mine ? 'mine' : ''}"><td>${i + 1}</td><td>${crest(r.club)} ${esc(r.club.name)}</td><td><b>${r.pts}</b></td><td>${r.j}</td><td>${r.v}</td><td>${r.e}</td><td>${r.d}</td><td>${r.gp - r.gc}</td></tr>`).join('')}</table></div>
      <div class="card-box"><h3>Artilharia</h3>${sc.length ? sc.map((s) => `<p>${esc(s.name)} <span class="small">(${esc(w.clubs[s.club] ? w.clubs[s.club].short : '')})</span> — <b>${s.g}</b></p>`).join('') : '<p class="small">Ninguém marcou ainda.</p>'}</div></div>`;
  };
  UI.resultsHtml = function (w, mine) {
    const byRound = {};
    for (const r of w.league.results) (byRound[r.round] = byRound[r.round] || []).push(r);
    const rounds = Object.keys(byRound).sort((a, b) => b - a).slice(0, 4);
    if (!rounds.length) return '<div class="card-box"><p>Nenhum jogo disputado ainda.</p></div>';
    return rounds.map((rd) => `<div class="card-box"><h3>Rodada ${+rd + 1}</h3>${byRound[rd].map((r) => `<p class="${r.h === mine || r.a === mine ? 'mine' : ''}">${esc(w.clubs[r.h].name)} <b>${r.hg} × ${r.ag}</b> ${esc(w.clubs[r.a].name)}</p>`).join('')}</div>`).join('');
  };
  UI.tecPlay = function () {
    const car = CN.G.car, w = car.w, club = w.clubs[car.clubId];
    const fx = C.fixtureOf(w, car.clubId);
    const homeSide = fx[0] === car.clubId ? 0 : 1;
    const H = w.clubs[fx[0]], A = w.clubs[fx[1]];
    UI.preMatch({
      title: 'Rodada ' + (w.league.round + 1), home: H, away: A, humanSide: homeSide, mode: 'tec', allowCards: true, allowFormation: true,
      formation: car.formation, selCards: car.lastCards ? car.lastCards.slice() : null,
      onBack: () => UI.tecHub(),
      onSim: (cfg) => {
        if (cfg.formation !== car.formation) { car.formation = cfg.formation; car.xi = null; }
        const r = C.simMatch(w, fx[0], fx[1]);
        UI.tecAfter({ hg: r.hg, ag: r.ag, goals: r.goals, sim: true }, fx, homeSide);
      },
      onStart: (cfg) => {
        if (cfg.formation !== car.formation) { car.formation = cfg.formation; car.xi = null; }
        car.lastCards = cfg.cards;
        const mine = UI.tecXI(car);
        const oppC = homeSide === 0 ? A : H;
        const oppXI = C.bestXI(oppC);
        const opts = {
          mode: 'tec', halfLen: UI.opt.halfLen, difficulty: UI.opt.difficulty, weather: cfg.weather, referee: cfg.referee, humanSide: homeSide,
          home: homeSide === 0 ? C.side(H, mine, cfg.cards, true) : C.side(H, oppXI, C.aiCards()),
          away: homeSide === 1 ? C.side(A, mine, cfg.cards, true) : C.side(A, oppXI, C.aiCards()),
        };
        UI.runMatch(opts, (m) => {
          const s = m.summary();
          UI.postMatch(m, '', () => UI.tecAfter({ hg: s.hg, ag: s.ag, goals: s.goals, match: m }, fx, homeSide));
        });
      },
    });
  };
  // processa a rodada depois do jogo do técnico
  UI.tecAfter = function (res, fx, homeSide) {
    const car = CN.G.car, w = car.w, club = w.clubs[car.clubId];
    C.applyResult(w, fx[0], fx[1], res.hg, res.ag, res.goals);
    if (res.match) UI.creditMatch(w, res.match);
    else C.creditSim(w, fx[0], fx[1], res);
    const others = C.simRound(w, fx);
    const my = homeSide === 0 ? res.hg : res.ag, ot = homeSide === 0 ? res.ag : res.hg;
    const oppS = C.strength(w.clubs[homeSide === 0 ? fx[1] : fx[0]]), myS = C.strength(club);
    const exp = (myS - oppS) / 6;
    const delta = my > ot ? 5 - exp * 2 : my < ot ? -5 - exp * 2 : -exp * 2;
    car.conf = U.clamp(Math.round(car.conf + delta), 0, 100);
    // finanças
    const wages = club.squad.reduce((s, p) => s + p.wage, 0);
    const income = homeSide === 0 ? Math.round(90000 + (club.base - 55) * 9000 + U.rnd(0, 40000)) : Math.round(25000 + U.rnd(0, 15000));
    club.budget += income - wages;
    car.news.push(`${my > ot ? 'Vitória' : my < ot ? 'Derrota' : 'Empate'} por ${my}×${ot}. Bilheteria/cotas ${U.money(income)}, salários ${U.money(wages)}.`);
    C.endRound(w);
    C.save('tec', car);
    UI.screen(`<h2>Rodada concluída</h2><div class="card-box"><h3>Outros jogos</h3>${others.map((r) => `<p>${esc(w.clubs[r.h].name)} <b>${r.hg} × ${r.ag}</b> ${esc(w.clubs[r.a].name)}</p>`).join('')}</div>
      <p>Confiança da diretoria: <b>${car.conf}</b> (${delta >= 0 ? '+' : ''}${Math.round(delta)})</p>
      ${car.conf <= 0 ? '<p class="bad">A diretoria perdeu a paciência…</p>' : ''}
      <div class="menu"><button class="btn big" data-act="go">Continuar</button></div>`, {
      go: () => { if (car.conf <= 0) UI.tecFired(); else UI.tecHub('inicio'); },
    });
  };
  // créditos de jogadores (gols, jogos, cartões) a partir de uma partida jogada
  UI.creditMatch = function (w, m) {
    const s = m.summary();
    for (const side of [0, 1]) for (const pl of s.players[side]) {
      const f = C.findPlayer(w, pl.id);
      if (!f) continue;
      const p = f.p;
      p.season.j++; p.season.g += pl.st.g; p.season.a += pl.st.as;
      const res = side === 0 ? s.hg - s.ag : s.ag - s.hg;
      p.season.nota += C.playerRating(pl.st, pl.yellow, pl.red, res);
      if (pl.red) p.susp = 2;
    }
  };
  UI.tecFired = function () {
    const car = CN.G.car;
    C.del('tec');
    UI.screen(`<h2>Demitido!</h2><p>${esc(car.coach)} não resistiu à pressão no ${esc(car.w.clubs[car.clubId].name)}.</p>
      <div class="menu"><button class="btn big" data-act="new">Nova carreira</button><button class="btn ghost" data-act="menu">Menu</button></div>`, { new: () => UI.tecNew(), menu: () => UI.menu() });
  };
  UI.tecSeasonEnd = function () {
    const car = CN.G.car, w = car.w, club = w.clubs[car.clubId];
    const t = C.table(w), pos = C.position(w, car.clubId);
    const champ = t[0].club;
    const prize = (9 - pos) * 160000;
    const ok = pos <= car.objective;
    const delta = ok ? 20 + (car.objective - pos) * 5 : -20 - (pos - car.objective) * 5;
    UI.screen(`<h2>Fim da temporada ${w.season}</h2>
      <div class="card-box"><p>🏆 Campeão: <b>${esc(champ.name)}</b></p><p>Seu time: <b>${pos}º</b> (objetivo: ${car.objective}º)</p><p>Premiação: ${U.money(prize)}</p>
      <p>${ok ? 'A diretoria ficou satisfeita!' : 'A diretoria esperava mais.'} Confiança ${delta >= 0 ? '+' : ''}${delta}</p></div>
      ${UI.tableHtml(w, car.clubId)}
      <div class="menu"><button class="btn big" data-act="go">Próxima temporada</button></div>`, {
      go: () => {
        club.budget += prize;
        car.conf = U.clamp(car.conf + delta, 0, 100);
        if (car.conf <= 0) return UI.tecFired();
        car.news.push('Temporada ' + w.season + ': ' + pos + 'º lugar. ' + (pos === 1 ? 'CAMPEÕES!' : ''));
        C.newSeason(w);
        car.xi = null; car.objective = UI.tecObjective(car);
        car.news.push('Nova temporada! Objetivo: ' + car.objective + 'º.');
        C.save('tec', car); UI.tecHub('inicio');
      },
    });
  };

  // ======================================================================
  // CARREIRA DE JOGADOR
  // ======================================================================
  UI.jogNew = function () {
    const st = { name: U.pick(D.FIRST), pos: 'ATA', club: null };
    const weak = D.CLUBS.slice().sort((a, b) => a.base - b.base).slice(0, 4);
    const draw = () => UI.screen(`<h2>Carreira de Jogador</h2>
      <label class="field">Nome <input data-chg="name" value="${esc(st.name)}" maxlength="20"></label>
      <label class="field">Posição <select data-chg="pos">${['ATA', 'MEI', 'VOL', 'LAT', 'ZAG'].map((p) => `<option value="${p}"${p === st.pos ? ' selected' : ''}>${D.POS_NAME[p]}</option>`).join('')}</select></label>
      <h3>Propostas para começar (clubes pequenos)</h3>
      <div class="clubs">${weak.map((c) => `<button class="club${st.club === c.id ? ' sel' : ''}" data-act="pick" data-arg="${c.id}">${crest(c)}<b>${esc(c.name)}</b><span class="small">${stars(c.base)}</span></button>`).join('')}</div>
      <p class="small">Você começa com 18 anos e geral perto de 58. Jogue bem, ganhe XP, treine atributos e receba propostas de clubes maiores.</p>
      <div class="menu"><button class="btn big" data-act="go" ${st.club ? '' : 'disabled'}>Começar carreira</button><button class="btn ghost" data-act="back">Voltar</button></div>`, {
      name: (v) => (st.name = v.trim() || st.name), pos: (v) => (st.pos = v),
      pick: (id) => { st.club = id; draw(); }, back: () => UI.menu(),
      go: () => {
        const w = C.newWorld();
        const me = D.genPlayer(st.pos, 57, 18);
        for (const k of D.ATTR) me.a[k] = U.clamp(57 + (D.PROF[st.pos][k] || 0) + U.rint(-2, 2), 15, 80);
        me.name = st.name; me.me = true; me.pot = 90; me.value = D.value(me); me.wage = 1500; me.num = 0;
        const club = w.clubs[st.club];
        club.squad.push(me); D.numberSquad(club.squad);
        const car = { type: 'jog', w, meId: me.id, clubId: st.club, xp: 40, ratings: [], offers: [], history: [], money: 0, news: ['Você assinou seu primeiro contrato profissional com o ' + club.name + '!'] };
        CN.G.car = car; C.save('jog', car); UI.jogHub('inicio');
      },
    });
    draw();
  };
  UI.jogMe = function (car) { return C.findPlayer(car.w, car.meId); };
  UI.jogStatus = function (car) {
    const f = UI.jogMe(car);
    const xi = C.bestXI(f.club);
    if (xi.lineup.some((p) => p.id === car.meId)) return { s: 'titular', xi };
    if (xi.bench.some((p) => p.id === car.meId)) return { s: 'banco', xi };
    return { s: 'fora', xi };
  };
  UI.jogHub = function (tab) {
    const car = CN.G.car, w = car.w;
    tab = tab || UI._jogTab || 'inicio'; UI._jogTab = tab;
    if (C.seasonOver(w)) return UI.jogSeasonEnd();
    const f = UI.jogMe(car), me = f.p, club = f.club;
    car.clubId = club.id;
    const ovr = D.overall(me);
    const tabs = [['inicio', 'Início'], ['treino', 'Treino'], ['tabela', 'Tabela'], ['propostas', 'Propostas' + (car.offers.length ? ' (' + car.offers.length + ')' : '')], ['carreira', 'Carreira']];
    let body = '';
    if (tab === 'inicio') {
      const fx = C.fixtureOf(w, club.id), home = fx[0] === club.id, opp = w.clubs[home ? fx[1] : fx[0]];
      const st = UI.jogStatus(car);
      const avg = car.ratings.length ? car.ratings.slice(-5).reduce((s, x) => s + x, 0) / Math.min(5, car.ratings.length) : 0;
      body = `<div class="cols"><div class="card-box"><h3>Próximo jogo — Rodada ${w.league.round + 1}</h3>
        <div class="versus sm">${crest(home ? club : opp)}<b>${esc(home ? club.name : opp.name)}</b><span class="x">×</span><b>${esc(home ? opp.name : club.name)}</b>${crest(home ? opp : club)}</div>
        <p>Situação: <b>${{ titular: '✅ Titular', banco: '🪑 No banco (entra aos 60\')', fora: '❌ Fora dos relacionados' }[st.s]}</b></p>
        <div class="menu">${st.s !== 'fora' ? '<button class="btn big" data-act="play">Ir para o jogo</button>' : ''}<button class="btn alt" data-act="sim">${st.s === 'fora' ? 'Acompanhar rodada' : 'Simular jogo'}</button></div></div>
        <div class="card-box"><h3>${esc(me.name)} <span class="small">#${me.num} · ${D.POS_NAME[me.pos]} · ${me.age} anos</span></h3>
        <p>Geral: <span class="ovr ${ovrCls(ovr)}">${ovr}</span> · XP: <b>${car.xp}</b></p>
        <p>Temporada: ${me.season.j} jogos · ${me.season.g} gols · ${me.season.a} assist.</p>
        <p>Média (últ. 5): <b>${avg ? avg.toFixed(1) : '—'}</b> · Salário: ${U.money(me.wage)}/rodada</p></div></div>
        <div class="card-box"><h3>Notícias</h3>${car.news.slice(-5).reverse().map((n) => `<p class="small">• ${esc(n)}</p>`).join('')}</div>`;
    } else if (tab === 'treino') {
      body = `<div class="card-box"><h3>Treino — XP disponível: ${car.xp}</h3><p class="small">Gaste XP para melhorar atributos. Quanto mais alto, mais caro.</p>
        ${D.ATTR.filter((k) => k !== 'gol').map((k) => { const cost = C.trainCost(me.a[k]); return `<div class="kv train"><span>${D.ATTR_NAME[k]}</span>${bar(me.a[k] / 99, '#5dade2')}<b>${me.a[k]}</b><button class="btn xs" data-act="train" data-arg="${k}" ${car.xp >= cost && me.a[k] < 99 ? '' : 'disabled'}>+1 (${cost} XP)</button></div>`; }).join('')}</div>`;
    } else if (tab === 'tabela') body = UI.tableHtml(w, club.id);
    else if (tab === 'propostas') {
      body = `<div class="card-box"><h3>Propostas</h3>${car.offers.length ? car.offers.map((o, i) => { const c = w.clubs[o.club]; return `<div class="offer">${crest(c)} <b>${esc(c.name)}</b> <span class="small">${stars(C.strength(c))}</span> — ${U.money(o.wage)}/rodada <span class="small">(expira em ${o.exp} rodadas)</span>
        <button class="btn xs" data-act="accept" data-arg="${i}">Aceitar</button><button class="btn xs ghost" data-act="reject" data-arg="${i}">Recusar</button></div>`; }).join('') : '<p class="small">Nenhuma proposta. Jogue bem (média acima de 7) para chamar atenção!</p>'}</div>`;
    } else {
      body = `<div class="card-box"><h3>Histórico</h3><table class="table"><tr><th>Temp.</th><th>Clube</th><th>J</th><th>G</th><th>A</th><th>Média</th></tr>
        ${car.history.map((h) => `<tr><td>${h.season}</td><td>${esc(h.club)}</td><td>${h.j}</td><td>${h.g}</td><td>${h.a}</td><td>${h.nota}</td></tr>`).join('') || '<tr><td colspan="6" class="small">Primeira temporada em andamento.</td></tr>'}</table></div>`;
    }
    UI.screen(`<div class="hub-head">${crest(club, 1)}<div><h2>${esc(me.name)}</h2><div class="small">${esc(club.name)} · Temporada ${w.season}</div></div><button class="btn ghost sm" data-act="menu">Menu</button></div>
      <div class="tabs">${tabs.map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-act="tab" data-arg="${k}">${l}</button>`).join('')}</div>${body}`, {
      tab: (t) => UI.jogHub(t), menu: () => { C.save('jog', car); UI.menu(); },
      play: () => UI.jogPlay(false), sim: () => UI.jogPlay(true),
      train: (k) => { const cost = C.trainCost(me.a[k]); if (car.xp < cost) return; car.xp -= cost; me.a[k]++; me.value = D.value(me); C.save('jog', car); UI.jogHub('treino'); },
      accept: (i) => {
        const o = car.offers[+i]; const nc = w.clubs[o.club];
        club.squad = club.squad.filter((p) => p.id !== me.id);
        if (club.squad.filter((p) => p.pos === me.pos).length < D.SQUAD_SHAPE[me.pos]) club.squad.push(D.genPlayer(me.pos, club.base - 5, 18));
        me.num = 0; nc.squad.push(me); D.numberSquad(nc.squad); D.numberSquad(club.squad);
        me.wage = o.wage; car.clubId = nc.id; car.offers = [];
        car.news.push('Transferência! Você agora joga no ' + nc.name + '.');
        C.save('jog', car); UI.jogHub('inicio');
      },
      reject: (i) => { car.offers.splice(+i, 1); C.save('jog', car); UI.jogHub('propostas'); },
    });
  };
  UI.jogPlay = function (sim) {
    const car = CN.G.car, w = car.w;
    const f = UI.jogMe(car), me = f.p, club = f.club;
    const fx = C.fixtureOf(w, club.id);
    const side = fx[0] === club.id ? 0 : 1;
    const H = w.clubs[fx[0]], A = w.clubs[fx[1]];
    const st = UI.jogStatus(car);
    if (sim || st.s === 'fora') {
      const r = C.simMatch(w, fx[0], fx[1]);
      let rating = null;
      if (st.s !== 'fora') {
        const ovr = D.overall(me);
        rating = Math.round(U.clamp(6.2 + (ovr - 65) / 12 + U.rnd(-1, 1.2), 4, 9.5) * 10) / 10;
        if (st.s === 'banco') rating = Math.round((rating - 0.3) * 10) / 10;
        const pg = { ATA: 0.35, MEI: 0.2, VOL: 0.08, LAT: 0.06, ZAG: 0.05 }[me.pos] || 0.1;
        const myG = r.goals.filter((g) => g.side === side);
        if (myG.length && Math.random() < pg * (st.s === 'banco' ? 0.5 : 1) * 2) { const g = myG[0]; g.id = me.id; g.name = me.name; rating += 0.8; }
      }
      UI.jogAfter({ hg: r.hg, ag: r.ag, goals: r.goals, rating, sim: true, played: st.s !== 'fora' }, fx, side);
      return;
    }
    UI.preMatch({
      title: 'Rodada ' + (w.league.round + 1), home: H, away: A, humanSide: side, mode: 'jog', allowCards: false, allowFormation: false,
      extra: `<div class="card-box"><b>${st.s === 'titular' ? '✅ Você é titular.' : '🪑 Você começa no banco e entra aos 60\'.'}</b><p class="small">Você controla só o seu jogador. Use PEDIR (Espaço) para chamar o passe.</p></div>`,
      onBack: () => UI.jogHub(),
      onStart: (cfg) => {
        const xi = st.xi;
        const opp = C.bestXI(side === 0 ? A : H);
        const opts = {
          mode: 'jog', halfLen: UI.opt.halfLen, difficulty: UI.opt.difficulty, weather: cfg.weather, referee: cfg.referee, humanSide: side, lockedId: me.id,
          subAt: st.s === 'banco' ? 60 : null, subPlayer: st.s === 'banco' ? me : null,
          home: side === 0 ? C.side(H, xi, C.aiCards(), true) : C.side(H, opp, C.aiCards()),
          away: side === 1 ? C.side(A, xi, C.aiCards(), true) : C.side(A, opp, C.aiCards()),
        };
        UI.runMatch(opts, (m) => {
          const s = m.summary();
          const mine = s.players[side].find((p) => p.id === me.id);
          const res = side === 0 ? s.hg - s.ag : s.ag - s.hg;
          const rating = mine ? C.playerRating(mine.st, mine.yellow, mine.red, res) : null;
          const extra = mine ? `<div class="card-box"><h3>Sua atuação — nota <span class="ovr ${ovrCls(50 + rating * 4)}">${rating.toFixed(1)}</span></h3>
            <p>Gols ${mine.st.g} · Assist. ${mine.st.as} · Passes ${mine.st.paok}/${mine.st.pa} · Chutes ${mine.st.sh} · Desarmes ${mine.st.tkl} · Faltas ${mine.st.fl}</p></div>` : '';
          UI.postMatch(m, extra, () => UI.jogAfter({ hg: s.hg, ag: s.ag, goals: s.goals, match: m, rating, played: !!mine, st: mine && mine.st }, fx, side));
        });
      },
    });
  };
  UI.jogAfter = function (res, fx, side) {
    const car = CN.G.car, w = car.w;
    const f = UI.jogMe(car), me = f.p;
    C.applyResult(w, fx[0], fx[1], res.hg, res.ag, res.goals);
    if (res.match) UI.creditMatch(w, res.match);
    else {
      C.creditSim(w, fx[0], fx[1], res);
      if (res.played && !C.bestXI(f.club).lineup.some((p) => p.id === me.id)) { me.season.j++; me.season.nota += res.rating; }
    }
    const others = C.simRound(w, fx);
    let xpGain = 0, msg = '';
    if (res.played && res.rating != null) {
      car.ratings.push(res.rating);
      const g = res.st ? res.st.g : res.goals.filter((x) => x.id === me.id).length;
      const a = res.st ? res.st.as : 0;
      if (!res.match) { /* gols já contados no creditSim */ }
      xpGain = Math.round(res.rating * 8 + g * 25 + a * 15);
      msg = `Nota ${res.rating.toFixed(1)} · +${xpGain} XP`;
    } else { xpGain = 10; msg = 'Você não jogou. +10 XP de treino.'; }
    car.xp += xpGain;
    car.money += me.wage;
    for (const o of car.offers) o.exp--;
    car.offers = car.offers.filter((o) => o.exp > 0);
    const last = car.ratings.slice(-3);
    const avg = last.length ? last.reduce((s, x) => s + x, 0) / last.length : 0;
    if (last.length >= 2 && avg >= 6.9 && Math.random() < 0.3 + (avg - 7) * 0.2) {
      const myS = C.strength(f.club);
      const cands = Object.values(w.clubs).filter((c) => c.id !== f.club.id && C.strength(c) >= myS - 1 && !car.offers.some((o) => o.club === c.id));
      if (cands.length) {
        const c = U.pick(cands);
        car.offers.push({ club: c.id, wage: Math.round((me.wage * U.rnd(1.3, 2.2)) / 100) * 100, exp: 3 });
        car.news.push('📩 Proposta do ' + c.name + '!');
      }
    }
    C.endRound(w);
    C.save('jog', car);
    UI.screen(`<h2>Rodada concluída</h2><p class="big-score">${esc(w.clubs[fx[0]].short)} ${res.hg} × ${res.ag} ${esc(w.clubs[fx[1]].short)}</p><p>${msg}</p>
      <div class="card-box"><h3>Outros jogos</h3>${others.map((r) => `<p>${esc(w.clubs[r.h].name)} <b>${r.hg} × ${r.ag}</b> ${esc(w.clubs[r.a].name)}</p>`).join('')}</div>
      <div class="menu"><button class="btn big" data-act="go">Continuar</button></div>`, { go: () => UI.jogHub('inicio') });
  };
  UI.jogSeasonEnd = function () {
    const car = CN.G.car, w = car.w;
    const f = UI.jogMe(car), me = f.p;
    const pos = C.position(w, f.club.id);
    const champ = C.table(w)[0].club;
    const sc = Object.entries(w.league.scorers).sort((a, b) => b[1].g - a[1].g)[0];
    const nota = me.season.j ? (me.season.nota / me.season.j).toFixed(1) : '—';
    UI.screen(`<h2>Fim da temporada ${w.season}</h2><div class="card-box"><p>🏆 Campeão: <b>${esc(champ.name)}</b> · Seu clube: ${pos}º</p>
      <p>👟 Artilheiro: ${sc ? esc(sc[1].name) + ' (' + sc[1].g + ')' : '—'}${sc && sc[0] === me.id ? ' — É VOCÊ!' : ''}</p>
      <p>Você: ${me.season.j} jogos, ${me.season.g} gols, ${me.season.a} assistências, média ${nota}</p></div>
      <div class="menu"><button class="btn big" data-act="go">Próxima temporada</button></div>`, {
      go: () => {
        car.history.push({ season: w.season, club: f.club.name, j: me.season.j, g: me.season.g, a: me.season.a, nota });
        C.newSeason(w, new Set([me.id]));
        car.xp += 60;
        car.news.push('Nova temporada! Você ganhou 60 XP de pré-temporada.');
        C.save('jog', car); UI.jogHub('inicio');
      },
    });
  };

  // ======================================================================
  // CARREIRA DE ÁRBITRO
  // ======================================================================
  UI.arbNew = function () {
    const st = { name: U.pick(D.FIRST) + ' ' + U.pick(D.LAST) };
    UI.screen(`<h2>Carreira de Árbitro</h2>
      <label class="field">Seu nome <input data-chg="name" value="${esc(st.name)}" maxlength="24"></label>
      <div class="card-box"><p>Você começa apitando na <b>Várzea</b>. A cada jogo recebe uma nota pelas decisões e pelo posicionamento.</p>
      <p>Média alta nos últimos 4 jogos = promoção: ${D.REF_TIERS.join(' → ')}.</p>
      <p class="small">Divisões mais altas têm jogos mais quentes e jogadores que simulam mais.</p></div>
      <div class="menu"><button class="btn big" data-act="go">Pegar o apito</button><button class="btn ghost" data-act="help">Como apitar</button><button class="btn ghost" data-act="back">Voltar</button></div>`, {
      name: (v) => (st.name = v.trim() || st.name), back: () => UI.menu(), help: () => UI.help(() => UI.arbNew()),
      go: () => {
        const w = C.newWorld();
        const car = { type: 'arb', w, name: st.name, tier: 0, tierGames: 0, ratings: [], history: [], dec: { n: 0, ok: 0 }, news: ['Bem-vindo ao quadro de árbitros! Primeira escala na Várzea.'] };
        CN.G.car = car; C.save('arb', car); UI.arbHub('inicio');
      },
    });
  };
  UI.arbFixture = function (car) {
    const f = C.currentFixtures(car.w);
    if (car.assign == null || car.assignRound !== car.w.league.round || car.assignSeason !== car.w.season) {
      car.assign = U.rint(0, f.length - 1); car.assignRound = car.w.league.round; car.assignSeason = car.w.season;
    }
    return f[car.assign];
  };
  UI.arbHub = function (tab) {
    const car = CN.G.car, w = car.w;
    tab = tab || UI._arbTab || 'inicio'; UI._arbTab = tab;
    if (C.seasonOver(w)) { C.newSeason(w); car.news.push('Começa a temporada ' + w.season + '.'); C.save('arb', car); }
    const tabs = [['inicio', 'Início'], ['historico', 'Histórico'], ['tabela', 'Tabela']];
    const fx = UI.arbFixture(car);
    const H = w.clubs[fx[0]], A = w.clubs[fx[1]];
    const recent = car.ratings.slice(-4);
    const avg = recent.length ? recent.reduce((s, x) => s + x, 0) / recent.length : 0;
    let body = '';
    if (tab === 'inicio') {
      body = `<div class="cols"><div class="card-box"><h3>Escala — Rodada ${w.league.round + 1}</h3>
        <div class="versus sm">${crest(H)}<b>${esc(H.name)}</b><span class="x">×</span><b>${esc(A.name)}</b>${crest(A)}</div>
        <p class="small">${C.position(w, H.id)}º × ${C.position(w, A.id)}º na tabela</p>
        <div class="menu"><button class="btn big" data-act="play">Apitar o jogo</button></div></div>
        <div class="card-box"><h3>${esc(car.name)}</h3><p>Divisão: <b>${D.REF_TIERS[car.tier]}</b></p>
        <p>Jogos: ${car.ratings.length} · Média (últ. 4): <b>${avg ? avg.toFixed(1) : '—'}</b></p>
        <p>Acertos totais: ${car.dec.n ? Math.round((car.dec.ok / car.dec.n) * 100) + '%' : '—'} (${car.dec.ok}/${car.dec.n})</p>
        ${car.tier < 4 ? `<p class="small">Promoção: média ≥ 7,0 em 4 jogos nesta divisão (${Math.min(4, car.tierGames)}/4).</p>` : '<p class="small">Você está no topo. Mantenha o nível!</p>'}</div></div>
        <div class="card-box"><h3>Notícias</h3>${car.news.slice(-5).reverse().map((n) => `<p class="small">• ${esc(n)}</p>`).join('')}</div>`;
    } else if (tab === 'historico') {
      body = `<div class="card-box"><table class="table"><tr><th>Temp.</th><th>Div.</th><th>Jogo</th><th>Nota</th><th>Acertos</th></tr>
        ${car.history.slice().reverse().map((h) => `<tr><td>${h.season}</td><td>${esc(h.tier)}</td><td>${esc(h.game)}</td><td>${h.nota.toFixed(1)}</td><td>${h.ok}/${h.n}</td></tr>`).join('') || '<tr><td colspan="5" class="small">Nenhum jogo ainda.</td></tr>'}</table></div>`;
    } else body = UI.tableHtml(w, null);
    UI.screen(`<div class="hub-head"><span class="crest big" style="background:#111;color:#f4d03f;border-color:#f4d03f">ÁRB</span><div><h2>${esc(car.name)}</h2><div class="small">${D.REF_TIERS[car.tier]} · Temporada ${w.season}</div></div><button class="btn ghost sm" data-act="menu">Menu</button></div>
      <div class="tabs">${tabs.map(([k, l]) => `<button class="${k === tab ? 'on' : ''}" data-act="tab" data-arg="${k}">${l}</button>`).join('')}</div>${body}`, {
      tab: (t) => UI.arbHub(t), menu: () => { C.save('arb', car); UI.menu(); },
      play: () => UI.arbPlay(),
    });
  };
  UI.arbPlay = function () {
    const car = CN.G.car, w = car.w;
    const fx = UI.arbFixture(car);
    const H = w.clubs[fx[0]], A = w.clubs[fx[1]];
    UI.preMatch({
      title: 'Rodada ' + (w.league.round + 1) + ' — ' + D.REF_TIERS[car.tier], home: H, away: A, humanSide: null, mode: 'arb', tier: car.tier, allowCards: false, allowFormation: false,
      onBack: () => UI.arbHub(),
      onStart: (cfg) => {
        const opts = {
          mode: 'arb', halfLen: UI.opt.halfLen, weather: cfg.weather, refHuman: true, referee: UI.myRef(car.name, car.tier), tier: car.tier, diveMul: 1.2 + car.tier * 0.3,
          humanSide: null, home: C.side(H, C.bestXI(H), C.aiCards()), away: C.side(A, C.bestXI(A), C.aiCards()),
        };
        UI.runMatch(opts, (m) => UI.postMatch(m, UI.refReport(m), () => UI.arbAfter(m, fx)));
      },
    });
  };
  UI.arbAfter = function (m, fx) {
    const car = CN.G.car, w = car.w;
    const s = m.summary();
    const r = C.refRating(m);
    C.applyResult(w, fx[0], fx[1], s.hg, s.ag, s.goals);
    UI.creditMatch(w, m);
    const others = C.simRound(w, fx);
    const ok = m.decisions.filter((d) => d.pts >= 2).length;
    car.ratings.push(r.nota); car.tierGames++;
    car.dec.n += m.decisions.length; car.dec.ok += ok;
    car.history.push({ season: w.season, tier: D.REF_TIERS[car.tier], game: w.clubs[fx[0]].short + ' ' + s.hg + '×' + s.ag + ' ' + w.clubs[fx[1]].short, nota: r.nota, ok, n: m.decisions.length });
    let msg = '';
    const recent = car.ratings.slice(-4);
    const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
    if (car.tier < 4 && car.tierGames >= 4 && avg >= 7) { car.tier++; car.tierGames = 0; msg = '🎉 PROMOVIDO para ' + D.REF_TIERS[car.tier] + '!'; }
    else if (car.tier > 0 && car.ratings.length >= 3 && car.ratings.slice(-3).reduce((a, b) => a + b, 0) / 3 < 4.5) { car.tier--; car.tierGames = 0; msg = '⬇️ Rebaixado para ' + D.REF_TIERS[car.tier] + '. A comissão não gostou.'; }
    if (msg) car.news.push(msg);
    car.news.push('Nota ' + r.nota.toFixed(1) + ' em ' + w.clubs[fx[0]].name + ' × ' + w.clubs[fx[1]].name + '.');
    car.assign = null;
    C.endRound(w);
    C.save('arb', car);
    UI.screen(`<h2>Relatório da comissão</h2><p class="big-score">Nota ${r.nota.toFixed(1)}</p>${msg ? `<p class="hl">${esc(msg)}</p>` : ''}
      <div class="card-box"><h3>Outros jogos</h3>${others.map((x) => `<p>${esc(w.clubs[x.h].name)} <b>${x.hg} × ${x.ag}</b> ${esc(w.clubs[x.a].name)}</p>`).join('')}</div>
      <div class="menu"><button class="btn big" data-act="go">Continuar</button></div>`, { go: () => UI.arbHub('inicio') });
  };
})();
