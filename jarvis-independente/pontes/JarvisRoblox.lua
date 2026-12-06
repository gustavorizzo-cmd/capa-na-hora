--[[
	Plugin do Jarvis para o Roblox Studio.

	O Jarvis instala este arquivo na pasta de plugins do Studio (diga "instala o plugin do Roblox").
	Ele conversa só com o Jarvis no seu computador (localhost) e só executa uma lista fixa de
	ações: criar peças, criar scripts com os modelos prontos do Jarvis, apagar o que o Jarvis criou
	e desfazer. Na primeira vez o Studio pergunta se o plugin pode acessar "localhost": clique em Permitir.
]]

local HttpService = game:GetService("HttpService")
local RunService = game:GetService("RunService")
local ChangeHistoryService = game:GetService("ChangeHistoryService")
local Selection = game:GetService("Selection")

if not RunService:IsEdit() then
	return -- só trabalha no modo de edição, não durante o teste do jogo
end

local BASE = "http://localhost:__JARVIS_PORT__/api/roblox"
local TOKEN = "__JARVIS_TOKEN__"
local HEADERS = { ["X-Jarvis-Token"] = TOKEN, ["Content-Type"] = "application/json" }

local toolbar = plugin:CreateToolbar("Jarvis")
local button = toolbar:CreateButton("Jarvis", "Liga ou desliga a conexão com o Jarvis", "rbxasset://textures/ui/GuiImagePlaceholder.png")
local enabled = plugin:GetSetting("JarvisLigado")
if enabled == nil then enabled = true end
button:SetActive(enabled)
button.Click:Connect(function()
	enabled = not enabled
	plugin:SetSetting("JarvisLigado", enabled)
	button:SetActive(enabled)
	print(enabled and "Jarvis: conectado." or "Jarvis: desconectado.")
end)

local SHAPES = {
	Block = Enum.PartType.Block, Ball = Enum.PartType.Ball, Cylinder = Enum.PartType.Cylinder,
	Wedge = Enum.PartType.Wedge, CornerWedge = Enum.PartType.CornerWedge,
}

local function v3(t, default)
	if type(t) ~= "table" then return default end
	return Vector3.new(t[1] or 0, t[2] or 0, t[3] or 0)
end

local function origin()
	local cam = workspace.CurrentCamera
	local p = cam.CFrame.Position + cam.CFrame.LookVector * 30
	-- apoia no chão se houver
	local hit = workspace:Raycast(p + Vector3.new(0, 50, 0), Vector3.new(0, -500, 0))
	local y = hit and hit.Position.Y or 0
	return Vector3.new(math.floor(p.X + 0.5), y, math.floor(p.Z + 0.5))
end

local function resolve(path, created, model)
	if path == nil or path == "" or path == "$model" then return model or workspace end
	if path == "$last" then return created[#created] or model or workspace end
	if string.sub(path, 1, 1) == "$" then
		local name = string.sub(path, 2)
		for i = #created, 1, -1 do
			if created[i].Name == name then return created[i] end
		end
	end
	local node = game
	for part in string.gmatch(path, "[^%.]+") do
		local child = node:FindFirstChild(part)
		if not child then
			local ok, svc = pcall(function() return game:GetService(part) end)
			child = ok and svc or nil
		end
		if not child then return nil end
		node = child
	end
	return node
end

local function makePart(a, base, created, model)
	local p = Instance.new(a.className == "WedgePart" and "WedgePart" or "Part")
	if p:IsA("Part") and a.shape and SHAPES[a.shape] then p.Shape = SHAPES[a.shape] end
	p.Name = a.name or "Parte"
	p.Size = v3(a.size, Vector3.new(4, 1, 4))
	p.Anchored = a.anchored ~= false
	p.CanCollide = a.canCollide ~= false
	if a.transparency then p.Transparency = a.transparency end
	if a.color then p.Color = Color3.new(a.color[1], a.color[2], a.color[3]) end
	if a.material and Enum.Material[a.material] then p.Material = Enum.Material[a.material] end
	local pos = base + v3(a.position, Vector3.new(0, 0, 0)) + Vector3.new(0, p.Size.Y / 2, 0)
	p.CFrame = CFrame.new(pos) * CFrame.Angles(0, math.rad(a.rotY or 0), 0)
	p.TopSurface = Enum.SurfaceType.Smooth
	p.BottomSurface = Enum.SurfaceType.Smooth
	p:SetAttribute("Jarvis", true)
	for k, v in pairs(a.attributes or {}) do p:SetAttribute(k, v) end
	p.Parent = resolve(a.parent, created, model) or model or workspace
	return p
end

local function makeScript(a, created, model)
	local cls = a.className == "LocalScript" and "LocalScript" or (a.className == "ModuleScript" and "ModuleScript" or "Script")
	local parent = resolve(a.parent, created, model)
	if not parent then error("Não achei onde colocar o script: " .. tostring(a.parent)) end
	if a.unique then
		local existing = parent:FindFirstChild(a.name or cls)
		if existing and existing:IsA("LuaSourceContainer") then
			existing.Source = a.source or ""
			return existing
		end
	end
	local s = Instance.new(cls)
	s.Name = a.name or cls
	s.Source = a.source or ""
	s:SetAttribute("Jarvis", true)
	s.Parent = parent
	return s
end

local ALLOWED = { ClickDetector = true, PointLight = true, ProximityPrompt = true }

local function makeInstance(a, base, created, model)
	if not ALLOWED[a.className] then error("Tipo não permitido: " .. tostring(a.className)) end
	local obj = Instance.new(a.className)
	obj.Name = a.name or a.className
	for k, v in pairs(a.props or {}) do
		if type(v) == "table" and #v == 3 then
			if string.find(k, "Color") then v = Color3.new(v[1], v[2], v[3]) else v = Vector3.new(v[1], v[2], v[3]) end
		end
		obj[k] = v
	end
	if a.position and obj:IsA("BasePart") then
		obj.CFrame = CFrame.new(base + v3(a.position) + Vector3.new(0, obj.Size.Y / 2, 0))
	end
	obj:SetAttribute("Jarvis", true)
	obj.Parent = resolve(a.parent, created, model) or model or workspace
	return obj
end

local function runBatch(batch)
	local created, model, changed = {}, nil, false
	local base = origin()
	local summary = {}
	for _, a in ipairs(batch.actions or {}) do
		if a.type == "model" then
			model = Instance.new("Model")
			model.Name = a.name or "Jarvis"
			model:SetAttribute("Jarvis", true)
			model.Parent = workspace
		elseif a.type == "part" then
			local count = math.clamp(a.count or 1, 1, 50)
			for i = 1, count do
				local offset = Vector3.new((i - 1) * ((a.size and a.size[1] or 4) + 2), 0, 0)
				local p = makePart(a, base + offset, created, model)
				table.insert(created, p)
			end
		elseif a.type == "script" then
			table.insert(created, makeScript(a, created, model))
		elseif a.type == "instance" then
			table.insert(created, makeInstance(a, base, created, model))
		elseif a.type == "lighting" then
			local L = game:GetService("Lighting")
			if type(a.props) == "table" and type(a.props.ClockTime) == "number" then L.ClockTime = a.props.ClockTime end
			changed = true
		elseif a.type == "deleteJarvis" then
			local n = 0
			for _, d in ipairs(workspace:GetDescendants()) do
				if d.Parent and d:GetAttribute("Jarvis") and (d.Parent == workspace or not d.Parent:GetAttribute("Jarvis")) then
					d:Destroy(); n += 1
				end
			end
			for _, svcName in ipairs({ "ServerScriptService", "StarterPlayer", "StarterGui", "ReplicatedStorage" }) do
				for _, d in ipairs(game:GetService(svcName):GetDescendants()) do
					if d.Parent and d:GetAttribute("Jarvis") then d:Destroy(); n += 1 end
				end
			end
			table.insert(summary, ("apaguei %d itens"):format(n))
			changed = n > 0
		elseif a.type == "undo" then
			ChangeHistoryService:Undo()
			table.insert(summary, "desfeito")
		elseif a.type == "count" then
			local n = 0
			for _, d in ipairs(workspace:GetDescendants()) do if d:IsA("BasePart") then n += 1 end end
			table.insert(summary, ("%d peças no mapa"):format(n))
		end
	end
	if model and model.PrimaryPart == nil then
		for _, c in ipairs(model:GetChildren()) do
			if c:IsA("BasePart") then model.PrimaryPart = c break end
		end
	end
	if #created > 0 then
		Selection:Set({ model or created[#created] })
	end
	if changed or #created > 0 then
		ChangeHistoryService:SetWaypoint("Jarvis")
	end
	return { created = #created, summary = table.concat(summary, ", ") }
end

local function post(path, body)
	pcall(function()
		HttpService:RequestAsync({ Url = BASE .. path, Method = "POST", Headers = HEADERS, Body = HttpService:JSONEncode(body) })
	end)
end

local warned = false
task.spawn(function()
	while true do
		if enabled then
			local ok, res = pcall(function()
				return HttpService:RequestAsync({ Url = BASE .. "/poll", Method = "GET", Headers = { ["X-Jarvis-Token"] = TOKEN } })
			end)
			if ok and res.Success then
				warned = false
				local data = HttpService:JSONDecode(res.Body)
				for _, batch in ipairs(data.commands or {}) do
					local okRun, result = pcall(runBatch, batch)
					if okRun then
						post("/result", { id = batch.id, ok = true, created = result.created, summary = result.summary })
					else
						warn("Jarvis: " .. tostring(result))
						post("/result", { id = batch.id, ok = false, error = tostring(result) })
					end
				end
			elseif not warned then
				warned = true
				print("Jarvis: esperando o Jarvis ligar no computador...")
			end
		end
		task.wait(1)
	end
end)

print("Jarvis: plugin carregado.")
