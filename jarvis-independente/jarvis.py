#!/usr/bin/env python3
"""Jarvis independente: assistente pessoal que roda só no seu computador.

Não usa nenhuma API paga nem precisa de chave. Só a biblioteca padrão do Python.

  python jarvis.py                  inicia o Jarvis e abre a janela
  python jarvis.py --sem-janela     inicia sem abrir o navegador (útil no início do sistema)
  python jarvis.py --iniciar-com-sistema     liga o Jarvis junto com o computador
  python jarvis.py --nao-iniciar-com-sistema desliga isso
"""
import datetime as dt
import glob
import json
import os
import platform
import re
import secrets
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORT = 8765
BLENDER_PORT = 9877
HERE = Path(__file__).resolve().parent
WEB = HERE / "web"
PONTES = HERE / "pontes"
DATA_DIR = Path.home() / "Jarvis"
DATA_FILE = DATA_DIR / "dados.json"
CONFIG_FILE = DATA_DIR / "config.json"
SYSTEM = platform.system()  # Windows, Darwin, Linux

lock = threading.RLock()


# ---------------------------------------------------------------- arquivos
def read_json(path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, path)


config = read_json(CONFIG_FILE, {})
if not config.get("token"):
    config["token"] = secrets.token_urlsafe(24)
    write_json(CONFIG_FILE, config)
TOKEN = config["token"]

store = read_json(DATA_FILE, {"rev": 0, "state": None})
store.setdefault("rev", 0)
store.setdefault("state", None)
store.setdefault("avisados", [])  # lembretes já avisados pelo sistema

last_page_seen = 0.0  # última vez que a janela do Jarvis conversou com o servidor


def settings():
    s = store.get("state") or {}
    return s.get("settings") or {}


def save_store():
    store["avisados"] = store["avisados"][-500:]
    write_json(DATA_FILE, store)


# ---------------------------------------------------------------- avisos do sistema
def _run_quiet(args, env=None):
    kw = {"stdout": subprocess.DEVNULL, "stderr": subprocess.DEVNULL}
    if SYSTEM == "Windows":
        kw["creationflags"] = 0x08000000  # CREATE_NO_WINDOW
    try:
        subprocess.Popen(args, env=env, **kw)
        return True
    except OSError:
        return False


WIN_TOAST = r"""
[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null
$x = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)
$t = $x.GetElementsByTagName('text')
$t.Item(0).AppendChild($x.CreateTextNode($env:JARVIS_TITULO)) > $null
$t.Item(1).AppendChild($x.CreateTextNode($env:JARVIS_TEXTO)) > $null
$n = [Windows.UI.Notifications.ToastNotification]::new($x)
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\WindowsPowerShell\v1.0\powershell.exe').Show($n)
"""

WIN_SPEAK = r"""
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
try { $v = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like 'pt*' } | Select-Object -First 1; if ($v) { $s.SelectVoice($v.VoiceInfo.Name) } } catch {}
$s.Speak($env:JARVIS_TEXTO)
"""


def notify(title, text):
    """Notificação nativa do sistema (aparece mesmo com o navegador fechado)."""
    env = dict(os.environ, JARVIS_TITULO=title, JARVIS_TEXTO=text)
    if SYSTEM == "Windows":
        _run_quiet(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", WIN_TOAST], env)
    elif SYSTEM == "Darwin":
        _run_quiet(["osascript", "-e", "on run argv", "-e",
                    'display notification (item 2 of argv) with title (item 1 of argv) sound name "Glass"',
                    "-e", "end run", title, text])
    else:
        _run_quiet(["notify-send", "-u", "critical", "-a", "Jarvis", title, text])


def speak_os(text):
    """Fala pelo próprio sistema, para quando a janela do Jarvis está fechada."""
    env = dict(os.environ, JARVIS_TEXTO=text)
    if SYSTEM == "Windows":
        _run_quiet(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", WIN_SPEAK], env)
    elif SYSTEM == "Darwin":
        _run_quiet(["say", text])
    elif shutil.which("spd-say"):
        _run_quiet(["spd-say", "-l", "pt", text])
    elif shutil.which("espeak-ng"):
        _run_quiet(["espeak-ng", "-v", "pt-br", text])


# ---------------------------------------------------------------- Google Agenda (iCal secreto)
ical_cache = {"url": None, "at": 0, "events": [], "error": None}


def _unfold(text):
    return re.sub(r"\r?\n[ \t]", "", text).splitlines()


def _parse_dt(value, params):
    """Devolve (datetime local ingênuo ou aware, só_data)."""
    value = value.strip()
    if params.get("VALUE") == "DATE" or re.fullmatch(r"\d{8}", value):
        return dt.datetime.strptime(value[:8], "%Y%m%d"), True
    if value.endswith("Z"):
        d = dt.datetime.strptime(value[:15], "%Y%m%dT%H%M%S").replace(tzinfo=dt.timezone.utc)
        return d, False
    d = dt.datetime.strptime(value[:15], "%Y%m%dT%H%M%S")
    tzid = params.get("TZID")
    if tzid:
        try:
            from zoneinfo import ZoneInfo
            d = d.replace(tzinfo=ZoneInfo(tzid))
        except Exception:
            pass  # sem base de fusos (comum no Windows): usa o horário local
    return d, False


def _ms(d):
    if d.tzinfo is None:
        return int(time.mktime(d.timetuple()) * 1000)
    return int(d.timestamp() * 1000)


WEEKDAYS = {"MO": 0, "TU": 1, "WE": 2, "TH": 3, "FR": 4, "SA": 5, "SU": 6}


def _add_months(d, n):
    m = d.month - 1 + n
    y = d.year + m // 12
    m = m % 12 + 1
    days = [31, 29 if y % 4 == 0 and (y % 100 or y % 400 == 0) else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]
    if d.day > days:
        return None
    return d.replace(year=y, month=m)


def _occurrences(start, rule, win_start, win_end):
    """Expande uma regra de repetição (RRULE) simples dentro de uma janela de tempo."""
    if not rule:
        return [start]
    r = dict(p.split("=", 1) for p in rule.split(";") if "=" in p)
    freq = r.get("FREQ", "")
    interval = max(1, int(r.get("INTERVAL", "1") or 1))
    count = int(r["COUNT"]) if r.get("COUNT", "").isdigit() else None
    until = None
    if r.get("UNTIL"):
        until, _ = _parse_dt(r["UNTIL"], {})
        if until.tzinfo is None and start.tzinfo is not None:
            until = until.replace(tzinfo=start.tzinfo)
        if until.tzinfo is not None and start.tzinfo is None:
            until = until.astimezone().replace(tzinfo=None)
    byday = [WEEKDAYS[x[-2:]] for x in r.get("BYDAY", "").split(",") if x[-2:] in WEEKDAYS]
    out, n, i = [], 0, 0
    if count is None and freq in ("DAILY", "WEEKLY"):
        # pula direto para perto da janela (eventos que se repetem há anos)
        step_ms = (1 if freq == "DAILY" else 7) * interval * 86400000
        i = max(0, int((win_start - _ms(start)) // step_ms) - 1)
    limit = i + 5000
    while i < limit:
        if freq == "DAILY":
            cands = [start + dt.timedelta(days=i * interval)]
        elif freq == "WEEKLY":
            week0 = start - dt.timedelta(days=start.weekday())
            base = week0 + dt.timedelta(weeks=i * interval)
            days = sorted(byday) if byday else [start.weekday()]
            cands = [base + dt.timedelta(days=w) for w in days]
        elif freq == "MONTHLY":
            c = _add_months(start, i * interval)
            cands = [c] if c else []
        elif freq == "YEARLY":
            c = _add_months(start, 12 * i * interval)
            cands = [c] if c else []
        else:
            return [start]
        i += 1
        for c in cands:
            if c < start:
                continue
            if until is not None and c > until:
                return out
            n += 1
            if count is not None and n > count:
                return out
            cm = _ms(c)
            if cm > win_end:
                return out
            if cm >= win_start:
                out.append(c)
    return out


def parse_ics(text, win_start, win_end):
    events, overrides, cur = [], set(), None
    for line in _unfold(text):
        if line == "BEGIN:VEVENT":
            cur = {"exdates": set()}
            continue
        if line == "END:VEVENT":
            if cur:
                events.append(cur)
            cur = None
            continue
        if cur is None or ":" not in line:
            continue
        head, value = line.split(":", 1)
        name, *ps = head.split(";")
        params = dict(p.split("=", 1) for p in ps if "=" in p)
        name = name.upper()
        try:
            if name in ("DTSTART", "DTEND"):
                cur[name] = _parse_dt(value, params)
            elif name == "RRULE":
                cur["RRULE"] = value
            elif name == "DURATION":
                m = re.fullmatch(r"P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?", value.strip())
                if m:
                    w, d_, h, mi, se = (int(x or 0) for x in m.groups())
                    cur["DURATION"] = dt.timedelta(weeks=w, days=d_, hours=h, minutes=mi, seconds=se)
            elif name == "EXDATE":
                for v in value.split(","):
                    cur["exdates"].add(_ms(_parse_dt(v, params)[0]))
            elif name == "RECURRENCE-ID":
                cur["RECURRENCE-ID"] = _ms(_parse_dt(value, params)[0])
            elif name in ("SUMMARY", "LOCATION", "UID", "STATUS"):
                cur[name] = value.replace("\\n", " ").replace("\\,", ",").replace("\\;", ";").replace("\\\\", "\\")
        except ValueError:
            continue
    for e in events:
        if "RECURRENCE-ID" in e:
            overrides.add((e.get("UID"), e["RECURRENCE-ID"]))
    out = []
    for e in events:
        if "DTSTART" not in e or e.get("STATUS", "").upper() == "CANCELLED":
            continue
        start, all_day = e["DTSTART"]
        end = e.get("DTEND", (None, all_day))[0]
        dur = (end - start) if end else e.get("DURATION") or (dt.timedelta(days=1) if all_day else dt.timedelta(hours=1))
        occ = [start] if "RECURRENCE-ID" in e else _occurrences(start, e.get("RRULE"), win_start, win_end)
        for o in occ:
            om = _ms(o)
            if om in e["exdates"]:
                continue
            if "RECURRENCE-ID" not in e and e.get("RRULE") and (e.get("UID"), om) in overrides:
                continue
            em = _ms(o + dur)
            if em <= win_start or om > win_end:
                continue
            out.append({"id": f'{e.get("UID", "")}@{om}', "title": e.get("SUMMARY") or "(sem título)",
                        "start": om, "end": em, "allDay": all_day, "location": e.get("LOCATION", "")})
    out.sort(key=lambda x: x["start"])
    return out


def agenda(force=False):
    url = (settings().get("icalUrl") or "").strip()
    if not url:
        return {"configured": False, "events": []}
    with lock:
        fresh = ical_cache["url"] == url and time.time() - ical_cache["at"] < 300
        if fresh and not force:
            return {"configured": True, "events": ical_cache["events"], "error": ical_cache["error"]}
    try:
        if url.startswith("webcal://"):
            url_http = "https://" + url[len("webcal://"):]
        else:
            url_http = url
        req = urllib.request.Request(url_http, headers={"User-Agent": "Jarvis/1.0"})
        with urllib.request.urlopen(req, timeout=20) as r:
            text = r.read().decode("utf-8", "replace")
        if "BEGIN:VCALENDAR" not in text:
            raise ValueError("o endereço não devolveu uma agenda iCal")
        now = int(time.time() * 1000)
        events = parse_ics(text, now - 86400000, now + 32 * 86400000)
        err = None
    except Exception as ex:  # rede fora, endereço errado...
        events = ical_cache["events"] if ical_cache["url"] == url else []
        err = str(ex)
    with lock:
        ical_cache.update(url=url, at=time.time(), events=events, error=err)
    return {"configured": True, "events": events, "error": err}


def calendar_link(title, start_ms, end_ms, all_day):
    """Link que abre o Google Agenda com o evento já preenchido (é só clicar em Salvar)."""
    if all_day:
        s = dt.datetime.fromtimestamp(start_ms / 1000).date()
        e = s + dt.timedelta(days=1)
        dates = f"{s:%Y%m%d}/{e:%Y%m%d}"
    else:
        s = dt.datetime.fromtimestamp(start_ms / 1000, dt.timezone.utc)
        e = dt.datetime.fromtimestamp(end_ms / 1000, dt.timezone.utc)
        dates = f"{s:%Y%m%dT%H%M%SZ}/{e:%Y%m%dT%H%M%SZ}"
    q = urllib.parse.urlencode({"action": "TEMPLATE", "text": title, "dates": dates})
    return "https://calendar.google.com/calendar/render?" + q


# ---------------------------------------------------------------- lembretes em segundo plano
def reminder_loop():
    while True:
        try:
            check_reminders()
        except Exception as ex:
            print("Erro nos lembretes:", ex, file=sys.stderr)
        time.sleep(15)


def check_reminders():
    now = int(time.time() * 1000)
    page_open = time.time() - last_page_seen < 20
    st = settings()
    with lock:
        state = store.get("state") or {}
        sent = set(store["avisados"])
        fire = []
        for t in state.get("tasks", []):
            if t.get("done") or not t.get("due") or t.get("notified"):
                continue
            key = f'{t["id"]}:{t["due"]}'
            if t["due"] <= now and key not in sent and now - t["due"] < 12 * 3600 * 1000:
                fire.append(("Lembrete", t["title"], key))
    ev = agenda() if st.get("icalUrl") else {"events": []}
    minutes = int(st.get("agendaMinutes", 10) or 10)
    for e in ev.get("events", []):
        if e["allDay"]:
            continue
        key = "ev:" + e["id"]
        if 0 <= e["start"] - now <= minutes * 60000 and key not in sent:
            hora = dt.datetime.fromtimestamp(e["start"] / 1000).strftime("%H:%M")
            fire.append((f"Agenda às {hora}", e["title"], key))
    if not fire:
        return
    nome = st.get("name") or ""
    for title, text, key in fire:
        notify(f"Jarvis · {title}", text)
        if not page_open and st.get("voice", True):
            speak_os(f"{nome + ', ' if nome else ''}{title.lower()}: {text}")
    with lock:
        store["avisados"].extend(k for _, _, k in fire)
        save_store()


# ---------------------------------------------------------------- programas
def find_blender():
    custom = settings().get("blenderPath")
    if custom and Path(custom).exists():
        return custom
    if SYSTEM == "Windows":
        found = []
        for pattern in [r"C:\Program Files\Blender Foundation\*\blender.exe",
                        r"C:\Program Files (x86)\Steam\steamapps\common\Blender\blender.exe",
                        os.path.expandvars(r"%LOCALAPPDATA%\Programs\Blender Foundation\*\blender.exe")]:
            found += glob.glob(pattern)
        if found:
            return sorted(found, key=lambda p: [int(x) for x in re.findall(r"\d+", p)] or [0])[-1]
    elif SYSTEM == "Darwin":
        p = "/Applications/Blender.app/Contents/MacOS/Blender"
        if Path(p).exists():
            return p
    for p in ["blender", "/snap/bin/blender"]:
        w = shutil.which(p)
        if w:
            return w
    return None


def roblox_plugins_dir():
    if SYSTEM == "Windows":
        return Path(os.path.expandvars(r"%LOCALAPPDATA%\Roblox\Plugins"))
    if SYSTEM == "Darwin":
        return Path.home() / "Documents" / "Roblox" / "Plugins"
    return None


def open_roblox():
    if SYSTEM == "Windows":
        exes = glob.glob(os.path.expandvars(r"%LOCALAPPDATA%\Roblox\Versions\*\RobloxStudioBeta.exe"))
        if exes:
            exe = max(exes, key=os.path.getmtime)
            return _run_quiet([exe]), None
        try:
            os.startfile("roblox-studio:")
            return True, None
        except OSError:
            return False, "Não achei o Roblox Studio instalado."
    if SYSTEM == "Darwin":
        ok = subprocess.call(["open", "-a", "RobloxStudio"], stderr=subprocess.DEVNULL) == 0
        return ok, None if ok else "Não achei o Roblox Studio em Aplicativos."
    return False, "O Roblox Studio só existe para Windows e Mac."


def open_blender():
    exe = find_blender()
    if not exe:
        return False, "Não achei o Blender. Instale em blender.org ou coloque o caminho nos Ajustes."
    bridge = str(PONTES / "blender_jarvis.py")
    return _run_quiet([exe, "--python", bridge]), None


APPS = {
    "Windows": {"calculadora": ["calc"], "bloco de notas": ["notepad"], "explorador": ["explorer"],
                "vscode": ["code"], "terminal": ["cmd", "/c", "start", "cmd"], "paint": ["mspaint"]},
    "Darwin": {"calculadora": ["open", "-a", "Calculator"], "bloco de notas": ["open", "-a", "TextEdit"],
               "explorador": ["open", str(Path.home())], "vscode": ["open", "-a", "Visual Studio Code"],
               "terminal": ["open", "-a", "Terminal"]},
    "Linux": {"calculadora": ["gnome-calculator"], "bloco de notas": ["gedit"], "explorador": ["xdg-open", str(Path.home())],
              "vscode": ["code"], "terminal": ["x-terminal-emulator"]},
}


def open_app(name):
    if name == "blender":
        return open_blender()
    if name == "roblox":
        return open_roblox()
    cmd = APPS.get(SYSTEM, APPS["Linux"]).get(name)
    if not cmd:
        return False, f"Não sei abrir {name}."
    if SYSTEM == "Windows" and cmd[0] == "code":
        cmd = ["cmd", "/c", "code"]
    return _run_quiet(cmd), None


# ---------------------------------------------------------------- ponte do Blender
def blender_send(cmd, args):
    try:
        with socket.create_connection(("127.0.0.1", BLENDER_PORT), timeout=3) as s:
            s.settimeout(120)
            s.sendall((json.dumps({"cmd": cmd, "args": args}) + "\n").encode())
            buf = b""
            while not buf.endswith(b"\n"):
                chunk = s.recv(65536)
                if not chunk:
                    break
                buf += chunk
        return json.loads(buf or b"{}")
    except (ConnectionRefusedError, socket.timeout, OSError):
        return {"ok": False, "offline": True,
                "error": "O Blender não está conectado. Diga 'abre o Blender' para eu abrir já ligado a mim."}


# ---------------------------------------------------------------- ponte do Roblox Studio
roblox = {"queue": [], "results": {}, "last_poll": 0.0, "next": 1}


def roblox_install_plugin():
    folder = roblox_plugins_dir()
    if not folder:
        return False, "O Roblox Studio só existe para Windows e Mac."
    src = (PONTES / "JarvisRoblox.lua").read_text(encoding="utf-8")
    src = src.replace("__JARVIS_TOKEN__", TOKEN).replace("__JARVIS_PORT__", str(PORT))
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "JarvisRoblox.lua").write_text(src, encoding="utf-8")
    return True, str(folder / "JarvisRoblox.lua")


# ---------------------------------------------------------------- servidor web
class Handler(BaseHTTPRequestHandler):
    server_version = "Jarvis"

    def log_message(self, *a):
        pass

    def _host_ok(self):
        host = (self.headers.get("Host") or "").split(":")[0]
        return host in ("localhost", "127.0.0.1")

    def _auth(self):
        return self._host_ok() and secrets.compare_digest(self.headers.get("X-Jarvis-Token", ""), TOKEN)

    def _send(self, code, body, ctype="application/json; charset=utf-8"):
        if not isinstance(body, (bytes, str)):
            body = json.dumps(body, ensure_ascii=False)
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > 5_000_000:
            raise ValueError("grande demais")
        return json.loads(self.rfile.read(n) or b"{}")

    def do_GET(self):
        global last_page_seen
        if not self._host_ok():
            return self._send(403, {"error": "host"})
        path = urllib.parse.urlparse(self.path).path
        if path == "/api/ping":
            return self._send(200, {"jarvis": True})
        if path in ("/", "/index.html"):
            html = (WEB / "index.html").read_text(encoding="utf-8").replace("__JARVIS_TOKEN__", TOKEN)
            return self._send(200, html, "text/html; charset=utf-8")
        if path.startswith("/api/"):
            if not self._auth():
                return self._send(401, {"error": "token"})
            if path == "/api/state":
                last_page_seen = time.time()
                with lock:
                    return self._send(200, {"rev": store["rev"], "state": store["state"],
                                            "robloxOnline": time.time() - roblox["last_poll"] < 5})
            if path == "/api/agenda":
                q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
                return self._send(200, agenda(force="force" in q))
            if path == "/api/roblox/poll":
                roblox["last_poll"] = time.time()
                with lock:
                    cmds, roblox["queue"] = roblox["queue"], []
                return self._send(200, {"commands": cmds})
            if path == "/api/info":
                return self._send(200, {"system": SYSTEM, "blender": find_blender(), "dataDir": str(DATA_DIR),
                                        "robloxPlugins": str(roblox_plugins_dir() or ""),
                                        "autostart": autostart_file().exists()})
            return self._send(404, {"error": "não existe"})
        f = (WEB / path.lstrip("/")).resolve()
        if f.is_file() and f.is_relative_to(WEB.resolve()):
            ctype = {".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml",
                     ".ico": "image/x-icon", ".json": "application/json"}.get(f.suffix, "application/octet-stream")
            return self._send(200, f.read_bytes(), ctype)
        return self._send(404, "não existe", "text/plain; charset=utf-8")

    def do_POST(self):
        global last_page_seen
        if not self._auth():
            return self._send(401, {"error": "token"})
        try:
            body = self._body()
        except ValueError:
            return self._send(400, {"error": "json"})
        path = urllib.parse.urlparse(self.path).path

        if path == "/api/state":
            last_page_seen = time.time()
            with lock:
                if body.get("rev") != store["rev"]:
                    return self._send(409, {"rev": store["rev"], "state": store["state"]})
                store["state"] = body.get("state")
                store["rev"] += 1
                save_store()
                return self._send(200, {"rev": store["rev"]})

        if path == "/api/open":
            ok, err = open_app(body.get("app", ""))
            return self._send(200, {"ok": ok, "error": err})

        if path == "/api/url":
            url = str(body.get("url", ""))
            if not url.startswith(("https://", "http://")):
                return self._send(400, {"ok": False})
            webbrowser.open(url)
            return self._send(200, {"ok": True})

        if path == "/api/calendar/new":
            url = calendar_link(body.get("title", "Evento"), body["start"], body.get("end") or body["start"] + 3600000,
                                bool(body.get("allDay")))
            webbrowser.open(url)
            return self._send(200, {"ok": True, "url": url})

        if path == "/api/agenda/refresh":
            return self._send(200, agenda(force=True))

        if path == "/api/blender":
            return self._send(200, blender_send(body.get("cmd", ""), body.get("args") or {}))

        if path == "/api/roblox/send":
            if time.time() - roblox["last_poll"] > 5:
                return self._send(200, {"ok": False, "online": False})
            with lock:
                cid = roblox["next"]
                roblox["next"] += 1
                roblox["queue"].append({"id": cid, "actions": body.get("actions", [])})
            return self._send(200, {"ok": True, "id": cid, "online": True})

        if path == "/api/roblox/result":
            with lock:
                roblox["results"][body.get("id")] = body
            return self._send(200, {"ok": True})

        if path == "/api/roblox/wait":
            cid, deadline = body.get("id"), time.time() + 8
            while time.time() < deadline:
                with lock:
                    if cid in roblox["results"]:
                        return self._send(200, roblox["results"].pop(cid))
                time.sleep(0.2)
            return self._send(200, {"ok": False, "timeout": True})

        if path == "/api/roblox/install":
            try:
                ok, info = roblox_install_plugin()
            except OSError as ex:
                ok, info = False, str(ex)
            return self._send(200, {"ok": ok, "path": info if ok else None, "error": None if ok else info})

        if path == "/api/autostart":
            try:
                autostart(bool(body.get("enable")))
                return self._send(200, {"ok": True, "enabled": autostart_file().exists()})
            except OSError as ex:
                return self._send(200, {"ok": False, "error": str(ex)})

        if path == "/api/quit":
            self._send(200, {"ok": True})
            threading.Timer(0.5, lambda: os._exit(0)).start()
            return None

        if path == "/api/notify-test":
            notify("Jarvis · Teste", "Os avisos do sistema estão funcionando.")
            return self._send(200, {"ok": True})

        return self._send(404, {"error": "não existe"})


# ---------------------------------------------------------------- janela e início automático
def open_window():
    url = f"http://localhost:{PORT}/"
    candidates = []
    if SYSTEM == "Windows":
        for base in [os.environ.get("ProgramFiles(x86)", ""), os.environ.get("ProgramFiles", ""),
                     os.environ.get("LOCALAPPDATA", "")]:
            candidates += [Path(base) / "Microsoft/Edge/Application/msedge.exe",
                           Path(base) / "Google/Chrome/Application/chrome.exe"]
    elif SYSTEM == "Darwin":
        candidates += [Path("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
                       Path("/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge")]
    else:
        candidates += [Path(p) for p in filter(None, [shutil.which("google-chrome"), shutil.which("chromium"),
                                                      shutil.which("chromium-browser")])]
    for c in candidates:
        if c.exists() and _run_quiet([str(c), f"--app={url}", "--window-size=1200,820"]):
            return
    webbrowser.open(url)


def autostart_file():
    if SYSTEM == "Windows":
        return Path(os.environ.get("APPDATA", Path.home())) / "Microsoft/Windows/Start Menu/Programs/Startup/Jarvis.vbs"
    if SYSTEM == "Darwin":
        return Path.home() / "Library/LaunchAgents/com.jarvis.assistente.plist"
    return Path.home() / ".config/autostart/jarvis.desktop"


def autostart(enable):
    script = Path(__file__).resolve()
    f = autostart_file()
    if SYSTEM == "Windows":
        if enable:
            pyw = Path(sys.executable).with_name("pythonw.exe")
            exe = pyw if pyw.exists() else Path(sys.executable)
            f.write_text(f'CreateObject("WScript.Shell").Run """{exe}"" ""{script}"" --sem-janela", 0, False\r\n',
                         encoding="utf-8")
        elif f.exists():
            f.unlink()
        return f
    if SYSTEM == "Darwin":
        if enable:
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_text(f"""<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>com.jarvis.assistente</string>
<key>ProgramArguments</key><array><string>{sys.executable}</string><string>{script}</string><string>--sem-janela</string></array>
<key>RunAtLoad</key><true/>
</dict></plist>
""", encoding="utf-8")
        elif f.exists():
            f.unlink()
        return f
    if enable:
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(f"[Desktop Entry]\nType=Application\nName=Jarvis\nExec=\"{sys.executable}\" \"{script}\" --sem-janela\n",
                     encoding="utf-8")
    elif f.exists():
        f.unlink()
    return f


def main():
    args = sys.argv[1:]
    if "--iniciar-com-sistema" in args:
        print("Pronto: o Jarvis vai ligar junto com o computador.", autostart(True))
        return
    if "--nao-iniciar-com-sistema" in args:
        autostart(False)
        print("Pronto: o Jarvis não liga mais sozinho.")
        return
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError:
        # Já está rodando: só abre a janela.
        try:
            with urllib.request.urlopen(f"http://127.0.0.1:{PORT}/api/ping", timeout=2):
                if "--sem-janela" not in args:
                    open_window()
                return
        except OSError:
            print(f"A porta {PORT} está ocupada por outro programa.", file=sys.stderr)
            sys.exit(1)
    server.daemon_threads = True
    threading.Thread(target=reminder_loop, daemon=True).start()
    print(f"Jarvis rodando em http://localhost:{PORT}  (feche esta janela para desligar)")
    if "--sem-janela" not in args:
        threading.Timer(0.6, open_window).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
