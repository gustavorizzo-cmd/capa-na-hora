'use strict';
/* =========================================================
   Comandos prontos do Jarvis para Blender e Roblox Studio.
   Sem inteligência artificial: o Jarvis reconhece frases comuns
   e transforma em ações fixas.
   ========================================================= */

const CORES = [
  [/azul (?:claro|bebe)|ciano|turquesa/, [0.3, 0.75, 1]],
  [/azul (?:escuro|marinho)/, [0.05, 0.1, 0.45]],
  [/verde (?:claro|limao)/, [0.55, 0.95, 0.3]],
  [/verde (?:escuro|musgo)/, [0.05, 0.35, 0.1]],
  [/vermelh/, [0.9, 0.08, 0.08]],
  [/\bazul/, [0.1, 0.35, 0.95]],
  [/\bverde/, [0.1, 0.75, 0.2]],
  [/amarel/, [1, 0.85, 0.05]],
  [/laranja/, [1, 0.45, 0.05]],
  [/\brox[oa]|lilas|violeta/, [0.5, 0.15, 0.8]],
  [/\brosa\b|pink/, [1, 0.4, 0.7]],
  [/branc/, [0.97, 0.97, 0.97]],
  [/\bpret[oa]/, [0.03, 0.03, 0.03]],
  [/cinz/, [0.5, 0.5, 0.52]],
  [/marrom|madeira/, [0.45, 0.27, 0.1]],
  [/dourad|\bouro\b/, [1, 0.75, 0.15]],
  [/prat[ae]|prateado/, [0.8, 0.82, 0.86]],
  [/bege/, [0.9, 0.82, 0.65]],
  [/vinho|bordo/, [0.45, 0.05, 0.12]],
];
function corDe(q) {
  for (const [re, c] of CORES) if (re.test(q)) return c;
  return null;
}

const NUMEROS = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, doze: 12, quinze: 15, vinte: 20 };
function quantidade(q) {
  const m = /\b(\d{1,2}|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez|doze|quinze|vinte)\s+(?:\w+\s+)?(?:cubos|caixas|esferas|bolas|cilindros|cones|planos|macacos|roscas|donuts|aneis|pedras|blocos|partes|pecas|cunhas|rampas|moedas|plataformas|trampolins|pulas?)/.exec(q);
  if (!m) return 1;
  return /^\d+$/.test(m[1]) ? Math.min(+m[1], 50) : NUMEROS[m[1]] || 1;
}
function escala(q) {
  if (/gigante|enorme|imens/.test(q)) return 4;
  if (/grande|grandao/.test(q)) return 2;
  if (/minusc|pequenin|bem pequen/.test(q)) return 0.3;
  if (/pequen|menor/.test(q)) return 0.5;
  const m = /tamanho (\d+(?:[.,]\d+)?)/.exec(q);
  if (m) return parseFloat(m[1].replace(',', '.')) / 2;
  return 1;
}

/* ---------------------------------------------------------------- Blender */
const B_OBJETOS = [
  [/\b(?:cubos?|caixas?|quadrados?|dados?)\b/, 'cube', 'cubo'],
  [/\b(?:esferas?|bolas?|globos?)\b/, 'sphere', 'esfera'],
  [/\b(?:cilindros?|tubos?|canos?|colunas?)\b/, 'cylinder', 'cilindro'],
  [/\b(?:cones?|piramides?)\b/, 'cone', 'cone'],
  [/\b(?:planos?|chao|piso)\b/, 'plane', 'plano'],
  [/\b(?:macacos?|suzanne|macaquinhos?)\b/, 'monkey', 'macaco'],
  [/\b(?:roscas?|donuts?|toros?|torus|aneis|anel)\b/, 'torus', 'rosca'],
  [/\b(?:pedras?|rochas?)\b/, 'ico', 'pedra'],
  [/\b(?:luz|luzes|lampadas?)\b/, 'light', 'luz'],
  [/\b(?:cameras?)\b/, 'camera', 'câmera'],
];
const B_CENAS = [
  [/boneco de neve/, 'snowman', 'um boneco de neve'],
  [/sistema solar|planetas/, 'solar', 'um sistema solar'],
  [/arvore/, 'tree', 'uma árvore'],
  [/\bcasa(?:inha)?\b/, 'house', 'uma casinha'],
  [/\bmesa\b/, 'table', 'uma mesa'],
  [/foguete/, 'rocket', 'um foguete'],
];
const B_ALVO = /(?:o|a|os|as)?\s*((?:cubo|esfera|cilindro|cone|plano|macaco|rosca|pedra|texto|luz|camera|ultimo|ultima|isso|selecionad[oa])(?:\s+\d+)?)/;

function nomeBlender(alvo) {
  return alvo.replace(/^camera/, 'câmera');
}

/* Devolve { cmd, args, ok: frase de sucesso } ou null */
function blenderIntent(q, original) {
  let m;
  if (/^(?:limpa|limpar|apaga tudo|apagar tudo|cena nova|nova cena|zera|reseta)/.test(q)) {
    return { cmd: 'clear', args: {}, ok: () => 'Limpei a cena do Blender.' };
  }
  if (/renderiz|render\b|tira (?:uma )?foto|gera (?:a )?imagem/.test(q)) {
    return { cmd: 'render', args: { quick: !/alta qualidade|caprichad/.test(q) }, ok: r => `Renderizei. A imagem ficou em ${r.path}.`, wait: 'Renderizando, isso pode levar alguns segundos…' };
  }
  if (/^(?:salva|salvar|grava|guarda)/.test(q)) {
    return { cmd: 'save', args: {}, ok: r => `Salvei o arquivo em ${r.path}.` };
  }
  if (/o que (?:tem|ha) na cena|quais objetos|lista (?:os )?objetos/.test(q)) {
    return { cmd: 'info', args: {}, ok: r => r.objects.length ? `Na cena tem ${r.objects.length} objeto${r.objects.length > 1 ? 's' : ''}: ${r.objects.slice(0, 15).join(', ')}${r.objects.length > 15 ? '…' : ''}.` : 'A cena está vazia.' };
  }
  // Mudar cor: "pinta o cubo de azul", "muda a cor da esfera para vermelho", "deixa o cubo verde"
  if ((m = /^(?:pinta|pintar|pinte|colore|muda a cor d[oa]s?|mudar a cor d[oa]s?|troca a cor d[oa]s?|deixa)\s+(.+)$/.exec(q))) {
    const cor = corDe(m[1]);
    const alvo = B_ALVO.exec(m[1]);
    if (cor) {
      const args = { target: alvo ? alvo[1] : 'ultimo', color: cor };
      if (/metal/.test(q)) args.metallic = 1;
      if (/brilh|neon|luminos/.test(q)) args.emission = 3;
      return { cmd: 'color', args, ok: r => `Pintei: ${r.object}.` };
    }
  }
  if ((m = /^(?:aumenta|aumentar|aumente|cresce|amplia)\s*(.*)$/.exec(q))) {
    const alvo = B_ALVO.exec(m[1]);
    return { cmd: 'scale', args: { target: alvo ? alvo[1] : 'ultimo', factor: /muito|bastante|dobr/.test(q) ? 2 : 1.5 }, ok: r => `Aumentei: ${r.object}.` };
  }
  if ((m = /^(?:diminui|diminuir|diminua|encolhe|reduz)\s*(.*)$/.exec(q))) {
    const alvo = B_ALVO.exec(m[1]);
    return { cmd: 'scale', args: { target: alvo ? alvo[1] : 'ultimo', factor: /muito|bastante|metade/.test(q) ? 0.5 : 0.67 }, ok: r => `Diminuí: ${r.object}.` };
  }
  if ((m = /^(?:gira|girar|gire|roda|rodar|vira|virar)\s*(.*)$/.exec(q))) {
    const alvo = B_ALVO.exec(m[1]);
    const g = /(\d+)\s*graus/.exec(q);
    return { cmd: 'rotate', args: { target: alvo ? alvo[1] : 'ultimo', degrees: g ? +g[1] : 45 }, ok: r => `Girei: ${r.object}.` };
  }
  if ((m = /^(?:move|mover|mova|leva|levar|sobe|subir|levanta|desce|descer|abaixa|empurra)\s*(.*)$/.exec(q))) {
    const alvo = B_ALVO.exec(m[1]);
    const d = /(\d+)/.exec(m[1].replace(B_ALVO, '')) ? +/(\d+)/.exec(m[1].replace(B_ALVO, ''))[1] : 2;
    let delta = [d, 0, 0];
    if (/^(?:sobe|subir|levanta)/.test(q) || /pra cima|para cima/.test(q)) delta = [0, 0, d];
    else if (/^(?:desce|descer|abaixa)/.test(q) || /pra baixo|para baixo/.test(q)) delta = [0, 0, -d];
    else if (/esquerda/.test(q)) delta = [-d, 0, 0];
    else if (/frente/.test(q)) delta = [0, -d, 0];
    else if (/tras/.test(q)) delta = [0, d, 0];
    return { cmd: 'move', args: { target: alvo ? alvo[1] : 'ultimo', delta }, ok: r => `Movi: ${r.object}.` };
  }
  if ((m = /^(?:apaga|apagar|apague|remove|remover|deleta|deletar|exclui|excluir|tira)\s+(.+)$/.exec(q))) {
    const alvo = B_ALVO.exec(m[1]);
    if (alvo) return { cmd: 'delete', args: { target: alvo[1] }, ok: r => `Apaguei: ${r.object}.` };
  }
  // Cenas prontas
  for (const [re, name, label] of B_CENAS) {
    if (re.test(q)) return { cmd: 'scene', args: { name }, ok: () => `Pronto, fiz ${label} no Blender.` };
  }
  // Texto 3D: escreve "Olá"
  if ((m = /(?:escreve|escrever|texto)\s+(?:o texto\s+)?(.+)$/.exec(q))) {
    // Usa o que está entre aspas; sem aspas, tira do fim "em 3d", "em azul", "grande"...
    const quoted = /["“”']([^"“”']+)["“”']/.exec(original);
    let txt;
    if (quoted) txt = quoted[1];
    else {
      const tail = m[1].replace(/(?:\s+(?:em|de|na cor|com a cor|bem)?\s*(?:3d|tres d|grande|gigante|enorme|pequen[oa]|metalico|brilhante|neon|vermelh[oa]|azul(?: claro| escuro)?|verde(?: claro| escuro)?|amarel[oa]|laranja|rox[oa]|rosa|branc[oa]|pret[oa]|cinza|dourad[oa]|prateado|prata))+$/, '');
      const start = fold(original).lastIndexOf(tail);
      txt = start >= 0 ? original.slice(start, start + tail.length) : tail;
    }
    const args = { kind: 'text', text: txt.trim() || 'Jarvis', size: 1.5 * escala(q.replace(/em 3d/, '')) };
    const cor = corDe(quoted ? q.replace(fold(quoted[1]), '') : q.slice(q.indexOf(m[1]) + fold(txt).length));
    if (cor) args.color = cor;
    return { cmd: 'add', args, ok: () => `Escrevi "${args.text}" em 3D.` };
  }
  // Objetos simples
  for (const [re, kind, label] of B_OBJETOS) {
    if (re.test(q)) {
      const count = quantidade(q);
      const args = { kind, count, size: 2 * escala(q) };
      const cor = corDe(q);
      if (cor) args.color = cor;
      if (/metal/.test(q)) args.metallic = 1;
      if (/brilh|neon|luminos/.test(q)) args.emission = 3;
      if (kind === 'light' && /\bsol\b/.test(q)) args.lightType = 'SUN';
      return { cmd: 'add', args, ok: r => (r.created.length > 1 ? `Criei ${r.created.length} objetos no Blender: ${r.created.join(', ')}.` : `Criei ${label === 'luz' ? 'uma luz' : label === 'câmera' ? 'uma câmera' : (['esfera', 'rosca', 'pedra'].includes(label) ? 'uma ' : 'um ') + label} no Blender.`) };
    }
  }
  return null;
}

/* ---------------------------------------------------------------- Roblox */
const LUAU = {
  placar: `-- Placar (leaderstats): mostra as moedas de cada jogador
local Players = game:GetService("Players")

Players.PlayerAdded:Connect(function(player)
	local stats = player:FindFirstChild("leaderstats") or Instance.new("Folder")
	stats.Name = "leaderstats"
	stats.Parent = player
	if not stats:FindFirstChild("Moedas") then
		local coins = Instance.new("IntValue")
		coins.Name = "Moedas"
		coins.Parent = stats
	end
end)
`,
  moedas: `-- Moedas: quem encosta ganha +1 no placar; a moeda volta depois de 5 segundos
local model = script.Parent
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")

local function setup(coin)
	if not coin:IsA("BasePart") then return end
	local taken = false
	coin.Touched:Connect(function(hit)
		local player = Players:GetPlayerFromCharacter(hit.Parent)
		if not player or taken then return end
		taken = true
		local stats = player:FindFirstChild("leaderstats")
		local coins = stats and stats:FindFirstChild("Moedas")
		if coins then coins.Value += 1 end
		coin.Transparency = 1
		coin.CanTouch = false
		task.wait(5)
		coin.Transparency = 0
		coin.CanTouch = true
		taken = false
	end)
end

for _, c in ipairs(model:GetChildren()) do setup(c) end

RunService.Heartbeat:Connect(function(dt)
	for _, c in ipairs(model:GetChildren()) do
		if c:IsA("BasePart") then c.CFrame = c.CFrame * CFrame.Angles(0, dt * 2, 0) end
	end
end)
`,
  lava: `-- Lava: quem encosta perde toda a vida
local part = script.Parent

part.Touched:Connect(function(hit)
	local humanoid = hit.Parent:FindFirstChildOfClass("Humanoid")
	if humanoid then humanoid.Health = 0 end
end)
`,
  trampolim: `-- Trampolim: joga o jogador para cima
local pad = script.Parent
local busy = {}

pad.Touched:Connect(function(hit)
	local char = hit.Parent
	local root = char:FindFirstChild("HumanoidRootPart")
	if root and not busy[char] then
		busy[char] = true
		local v = root.AssemblyLinearVelocity
		root.AssemblyLinearVelocity = Vector3.new(v.X, 120, v.Z)
		task.wait(0.5)
		busy[char] = nil
	end
end)
`,
  velocidade: `-- Acelerador: deixa o jogador mais rápido por 5 segundos
local pad = script.Parent

pad.Touched:Connect(function(hit)
	local humanoid = hit.Parent:FindFirstChildOfClass("Humanoid")
	if humanoid and humanoid.WalkSpeed < 50 then
		humanoid.WalkSpeed = 50
		task.delay(5, function()
			if humanoid.Parent then humanoid.WalkSpeed = 16 end
		end)
	end
end)
`,
  some: `-- Plataforma que some quando alguém pisa e volta depois de 3 segundos
local p = script.Parent
local busy = false

p.Touched:Connect(function(hit)
	if busy or not hit.Parent:FindFirstChildOfClass("Humanoid") then return end
	busy = true
	for i = 1, 10 do
		p.Transparency = i / 10
		task.wait(0.1)
	end
	p.CanCollide = false
	task.wait(3)
	p.Transparency = 0
	p.CanCollide = true
	busy = false
end)
`,
  porta: `-- Porta: clique para abrir e fechar
local door = script.Parent
local TweenService = game:GetService("TweenService")
local click = door:FindFirstChildOfClass("ClickDetector") or Instance.new("ClickDetector", door)
local closed = door.CFrame
local opened = closed * CFrame.new(door.Size.X, 0, 0)
local isOpen = false

click.MouseClick:Connect(function()
	isOpen = not isOpen
	TweenService:Create(door, TweenInfo.new(0.6), { CFrame = isOpen and opened or closed }):Play()
end)
`,
  checkpoint: `-- Checkpoints: o jogador renasce no último checkpoint em que encostou
local Players = game:GetService("Players")
local last = {}

local function watch(part)
	if not part:IsA("BasePart") or not part:GetAttribute("Checkpoint") then return end
	part.Touched:Connect(function(hit)
		local player = Players:GetPlayerFromCharacter(hit.Parent)
		if player and last[player] ~= part then
			last[player] = part
		end
	end)
end

for _, d in ipairs(workspace:GetDescendants()) do watch(d) end
workspace.DescendantAdded:Connect(watch)

Players.PlayerAdded:Connect(function(player)
	player.CharacterAdded:Connect(function(char)
		local cp = last[player]
		if cp and cp.Parent then
			local root = char:WaitForChild("HumanoidRootPart")
			task.wait()
			root.CFrame = cp.CFrame + Vector3.new(0, 4, 0)
		end
	end)
end)

Players.PlayerRemoving:Connect(function(player)
	last[player] = nil
end)
`,
  teleporte: `-- Teleporte: encostar em um leva para o outro
local model = script.Parent
local a = model:WaitForChild("Teleporte A")
local b = model:WaitForChild("Teleporte B")
local cooldown = {}

local function link(from, to)
	from.Touched:Connect(function(hit)
		local char = hit.Parent
		local root = char:FindFirstChild("HumanoidRootPart")
		if root and not cooldown[char] then
			cooldown[char] = true
			root.CFrame = to.CFrame + Vector3.new(0, 4, 0)
			task.wait(1)
			cooldown[char] = nil
		end
	end)
end

link(a, b)
link(b, a)
`,
  diaNoite: `-- Ciclo de dia e noite (um dia inteiro dura 4 minutos)
local Lighting = game:GetService("Lighting")

while true do
	Lighting.ClockTime = (Lighting.ClockTime + 0.01) % 24
	task.wait(0.1)
end
`,
  puloDuplo: `-- Pulo duplo: aperte pular de novo no ar
local UserInputService = game:GetService("UserInputService")
local humanoid = script.Parent:WaitForChild("Humanoid")
local jumps = 0

humanoid.StateChanged:Connect(function(_, new)
	if new == Enum.HumanoidStateType.Landed then jumps = 0 end
end)

UserInputService.JumpRequest:Connect(function()
	if humanoid:GetState() == Enum.HumanoidStateType.Freefall and jumps < 1 then
		jumps += 1
		humanoid:ChangeState(Enum.HumanoidStateType.Jumping)
	end
end)
`,
  correr: `-- Correr: segure Shift para correr
local UserInputService = game:GetService("UserInputService")
local humanoid = script.Parent:WaitForChild("Humanoid")

UserInputService.InputBegan:Connect(function(input, busy)
	if not busy and input.KeyCode == Enum.KeyCode.LeftShift then humanoid.WalkSpeed = 28 end
end)
UserInputService.InputEnded:Connect(function(input)
	if input.KeyCode == Enum.KeyCode.LeftShift then humanoid.WalkSpeed = 16 end
end)
`,
};

const R_MATERIAIS = [
  [/neon|brilh/, 'Neon'], [/madeira/, 'Wood'], [/metal/, 'Metal'], [/vidro/, 'Glass'], [/grama/, 'Grass'],
  [/pedra/, 'Slate'], [/tijolo/, 'Brick'], [/areia/, 'Sand'], [/gelo/, 'Ice'], [/concreto|cimento/, 'Concrete'],
  [/marmore/, 'Marble'], [/plastico liso|liso/, 'SmoothPlastic'],
];
const COR_MATERIAL = {
  Grass: [0.3, 0.6, 0.2], Wood: [0.55, 0.35, 0.15], Brick: [0.65, 0.25, 0.18], Sand: [0.9, 0.8, 0.55], Ice: [0.7, 0.9, 1],
  Slate: [0.4, 0.42, 0.45], Concrete: [0.6, 0.6, 0.6], Marble: [0.92, 0.92, 0.9], Glass: [0.7, 0.9, 1], Neon: [0.2, 0.9, 1], Metal: [0.7, 0.72, 0.75],
};
function materialDe(q) {
  for (const [re, m] of R_MATERIAIS) if (re.test(q)) return m;
  return null;
}
const R_FORMAS = [
  [/\b(?:bolas?|esferas?)\b/, 'Ball', 'Bola'],
  [/\b(?:cilindros?|tubos?|colunas?)\b/, 'Cylinder', 'Cilindro'],
  [/\b(?:cunhas?|rampas?)\b/, 'Wedge', 'Rampa'],
  [/\b(?:blocos?|partes?|pecas?|cubos?|caixas?|paredes?|plataformas?|chao|piso)\b/, 'Block', 'Bloco'],
];

function obbyActions() {
  const acts = [{ type: 'model', name: 'Obby do Jarvis' }];
  acts.push({ type: 'script', parent: 'ServerScriptService', name: 'Checkpoints', unique: true, source: LUAU.checkpoint });
  acts.push({ type: 'part', name: 'Início', size: [8, 1, 8], position: [0, 0, 0], color: [0.2, 0.8, 0.3], material: 'SmoothPlastic', attributes: { Checkpoint: true } });
  let x = 0, y = 0;
  const cores = [[1, 0.3, 0.3], [1, 0.7, 0.2], [1, 0.95, 0.3], [0.3, 0.85, 0.4], [0.3, 0.6, 1], [0.7, 0.4, 1]];
  for (let i = 0; i < 10; i++) {
    x += 9 + (i % 3);
    y += 1.5;
    const z = i % 2 ? 3 : -3;
    acts.push({ type: 'part', name: `Plataforma ${i + 1}`, size: [5, 1, 5], position: [x, y, z], color: cores[i % cores.length], material: 'SmoothPlastic' });
    if (i === 4) {
      acts.push({ type: 'part', name: 'Checkpoint', size: [5, 1, 5], position: [x, y + 1, z], color: [0.2, 0.8, 0.3], material: 'Neon', attributes: { Checkpoint: true } });
    }
    if (i === 7) acts.push({ type: 'script', parent: `$Plataforma ${i + 1}`, name: 'Some', source: LUAU.some });
  }
  acts.push({ type: 'part', name: 'Lava', size: [x + 10, 1, 16], position: [x / 2, -4, 0], color: [1, 0.25, 0.05], material: 'Neon' });
  acts.push({ type: 'script', parent: '$last', name: 'Lava', source: LUAU.lava });
  acts.push({ type: 'part', name: 'Chegada', size: [10, 1, 10], position: [x + 12, y + 1.5, 0], color: [1, 0.85, 0.1], material: 'Neon' });
  return acts;
}

/* Devolve { actions, ok: frase } ou null */
function robloxIntent(q) {
  const cor = corDe(q);
  const mat = materialDe(q);
  const colorOr = d => cor || d;

  if (/^(?:desfaz|desfazer|volta|voltar|ctrl ?z)/.test(q)) return { actions: [{ type: 'undo' }], ok: 'Desfiz a última ação no Studio.' };
  if (/(?:apaga|limpa|remove|tira)\s+(?:tudo|o que (?:voce|o jarvis) (?:criou|fez)|as coisas do jarvis)/.test(q)) return { actions: [{ type: 'deleteJarvis' }], ok: 'Apaguei tudo o que eu tinha criado no Studio.' };
  if (/quantas pecas|quantas partes/.test(q)) return { actions: [{ type: 'count' }], ok: null };

  if (/obby|parkour|percurso|pista de obstaculo/.test(q)) return { actions: obbyActions(), ok: 'Montei um obby com 10 plataformas, checkpoints, uma plataforma que some e lava embaixo. Aperte Play para testar.' };
  if (/placar|leaderstats|pontuacao/.test(q) && !/moeda/.test(q)) {
    return { actions: [{ type: 'script', parent: 'ServerScriptService', name: 'Placar', unique: true, source: LUAU.placar }], ok: 'Coloquei o script de placar no ServerScriptService. Cada jogador começa com 0 moedas.' };
  }
  if (/moedas?/.test(q)) {
    const n = Math.max(quantidade(q), /\bmoeda\b/.test(q) && !/moedas/.test(q) ? 1 : 5);
    const acts = [{ type: 'script', parent: 'ServerScriptService', name: 'Placar', unique: true, source: LUAU.placar }, { type: 'model', name: 'Moedas' }];
    for (let i = 0; i < n; i++) acts.push({ type: 'part', name: 'Moeda', shape: 'Cylinder', size: [0.4, 3, 3], position: [i * 6, 2, 0], color: [1, 0.78, 0.1], material: 'Neon', canCollide: false });
    acts.push({ type: 'script', parent: '$model', name: 'Moedas', source: LUAU.moedas });
    return { actions: acts, ok: `Criei ${n} moeda${n > 1 ? 's' : ''} que giram e dão pontos, e o placar para contar.` };
  }
  if (/\blava\b|parte que mata|bloco que mata|chao que mata|kill ?brick|armadilha/.test(q)) {
    return { actions: [{ type: 'part', name: 'Lava', size: [12, 1, 12], color: colorOr([1, 0.25, 0.05]), material: 'Neon' }, { type: 'script', parent: '$last', name: 'Lava', source: LUAU.lava }], ok: 'Criei uma lava: quem encostar, morre.' };
  }
  if (/trampolim|pula ?pula|jump ?pad|pulo alto|plataforma de pulo/.test(q)) {
    return { actions: [{ type: 'part', name: 'Trampolim', size: [6, 1, 6], color: colorOr([0.2, 0.9, 1]), material: 'Neon' }, { type: 'script', parent: '$last', name: 'Trampolim', source: LUAU.trampolim }], ok: 'Criei um trampolim que joga o jogador lá para cima.' };
  }
  if (/acelerador|velocidade|speed|turbo/.test(q) && !/correr|shift/.test(q)) {
    return { actions: [{ type: 'part', name: 'Acelerador', size: [6, 1, 10], color: colorOr([1, 0.9, 0.1]), material: 'Neon' }, { type: 'script', parent: '$last', name: 'Acelerador', source: LUAU.velocidade }], ok: 'Criei um acelerador: quem pisa fica rápido por 5 segundos.' };
  }
  if (/(?:plataforma|bloco|chao) que (?:some|desaparece|cai)/.test(q)) {
    return { actions: [{ type: 'part', name: 'Plataforma que some', size: [6, 1, 6], color: colorOr([0.6, 0.6, 1]) }, { type: 'script', parent: '$last', name: 'Some', source: LUAU.some }], ok: 'Criei uma plataforma que some quando alguém pisa.' };
  }
  if (/\bporta\b/.test(q)) {
    return { actions: [{ type: 'part', name: 'Porta', size: [6, 9, 1], color: colorOr([0.45, 0.27, 0.1]), material: mat || 'Wood' }, { type: 'instance', className: 'ClickDetector', parent: '$last', name: 'Clique' }, { type: 'script', parent: '$Porta', name: 'Porta', source: LUAU.porta }], ok: 'Criei uma porta: clique nela no jogo para abrir e fechar.' };
  }
  if (/checkpoint|ponto de (?:salvamento|renascer)|spawn/.test(q)) {
    return { actions: [{ type: 'script', parent: 'ServerScriptService', name: 'Checkpoints', unique: true, source: LUAU.checkpoint }, { type: 'part', name: 'Checkpoint', size: [6, 1, 6], color: colorOr([0.2, 0.8, 0.3]), material: 'Neon', attributes: { Checkpoint: true } }], ok: 'Criei um checkpoint: o jogador renasce nele depois de encostar.' };
  }
  if (/teleport/.test(q)) {
    return { actions: [{ type: 'model', name: 'Teleporte' }, { type: 'part', name: 'Teleporte A', size: [6, 1, 6], position: [0, 0, 0], color: [0.6, 0.2, 1], material: 'Neon' }, { type: 'part', name: 'Teleporte B', size: [6, 1, 6], position: [40, 0, 0], color: [0.6, 0.2, 1], material: 'Neon' }, { type: 'script', parent: '$model', name: 'Teleporte', source: LUAU.teleporte }], ok: 'Criei dois teleportes ligados: encostar em um leva para o outro.' };
  }
  if (/dia e (?:a )?noite|ciclo do dia/.test(q)) {
    return { actions: [{ type: 'script', parent: 'ServerScriptService', name: 'DiaENoite', unique: true, source: LUAU.diaNoite }], ok: 'Coloquei o ciclo de dia e noite: um dia dura 4 minutos no jogo.' };
  }
  if (/(?:deixa|fica|coloca|poe)\s+(?:de\s+)?noite|modo noite/.test(q)) return { actions: [{ type: 'lighting', props: { ClockTime: 0 } }], ok: 'Agora é noite no mapa.' };
  if (/(?:deixa|fica|coloca|poe)\s+(?:de\s+)?dia|modo dia/.test(q)) return { actions: [{ type: 'lighting', props: { ClockTime: 14 } }], ok: 'Agora é dia no mapa.' };
  if (/pulo duplo|double jump/.test(q)) {
    return { actions: [{ type: 'script', className: 'LocalScript', parent: 'StarterPlayer.StarterCharacterScripts', name: 'PuloDuplo', unique: true, source: LUAU.puloDuplo }], ok: 'Pronto: os jogadores agora têm pulo duplo.' };
  }
  if (/correr|corrida|sprint|shift/.test(q)) {
    return { actions: [{ type: 'script', className: 'LocalScript', parent: 'StarterPlayer.StarterCharacterScripts', name: 'Correr', unique: true, source: LUAU.correr }], ok: 'Pronto: segurando Shift o jogador corre.' };
  }
  // Peças simples
  for (const [re, shape, nome] of R_FORMAS) {
    if (re.test(q) && /^(?:cria|criar|crie|coloca|colocar|coloque|poe|bota|adiciona|adicionar|faz|fazer|faca|gera|insere|uma?\s|\d|dois|duas|tres|quatro|cinco|seis|sete|oito|nove|dez)/.test(q)) {
      const n = quantidade(q);
      const s = escala(q);
      let size = shape === 'Ball' ? [4, 4, 4] : shape === 'Cylinder' ? [4, 4, 4] : shape === 'Wedge' ? [6, 4, 8] : [6, 2, 6];
      if (/parede/.test(q)) size = [16, 10, 1];
      if (/chao|piso/.test(q)) size = [40, 1, 40];
      size = size.map(v => Math.round(v * s * 10) / 10);
      const a = { type: 'part', name: /parede/.test(q) ? 'Parede' : /chao|piso/.test(q) ? 'Chão' : nome, shape, count: n, size, color: cor || COR_MATERIAL[mat] || [0.64, 0.64, 0.64] };
      if (mat) a.material = mat;
      if (mat === 'Glass') a.transparency = 0.5;
      if (/solt[ao]|cai|fisica/.test(q)) a.anchored = false;
      return { actions: [a], ok: `Criei ${n > 1 ? n + ' peças' : 'a peça'} no Studio, na frente da câmera.` };
    }
  }
  return null;
}

/* Lista de comandos para a ajuda */
const AJUDA_BLENDER = ['cria um cubo vermelho', '3 esferas azuis grandes', 'faz um boneco de neve', 'faz uma casa / árvore / foguete / sistema solar / mesa', 'escreve "Olá" em 3D', 'pinta o cubo de verde', 'aumenta a esfera', 'gira o macaco 90 graus', 'apaga o cone', 'limpa a cena', 'renderiza', 'salva'];
const AJUDA_ROBLOX = ['cria um obby', 'coloca 10 moedas', 'cria uma lava', 'cria um trampolim', 'cria um acelerador', 'plataforma que some', 'cria uma porta', 'cria um checkpoint', 'cria um teleporte', 'dia e noite', 'pulo duplo', 'correr com shift', 'cria 5 blocos azuis de neon', 'deixa de noite', 'desfaz', 'apaga tudo que você criou'];
