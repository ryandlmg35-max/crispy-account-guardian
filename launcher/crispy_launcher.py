# language: Python 3.12, file: launcher/crispy_launcher.py, target: Windows 10/11 x64
# Crispy.exe (app global): painel com login + dois cheats (CS2 e R6). A conta/key libera um dos
# cards; o app registra crispy://, valida ticket/sessão no site e abre o cheat do jogo liberado.
from __future__ import annotations

import ctypes
import datetime
import hashlib
import json
import os
import queue
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile

try:
    import winreg
except ImportError:  # pragma: no cover - so existe no Windows
    winreg = None  # type: ignore

DEFAULT_SITE_URL = "https://crispy-account-guardian.lovable.app"
PROTOCOL = "crispy"
APP_VERSION = "1.0"

LOCAL_APP_DATA = os.environ.get("LOCALAPPDATA", os.path.expanduser("~"))
ROOT_DIR = os.path.join(LOCAL_APP_DATA, "Crispy")

CS2_DIR = os.path.join(ROOT_DIR, "CS2")
CS2_EXE = os.path.join(CS2_DIR, "Crispy.exe")
CS2_STATE_PATH = os.path.join(CS2_DIR, "state.json")

BASE_DIR = os.path.join(ROOT_DIR, "R6")
BIN_DIR = os.path.join(BASE_DIR, "bin")
PKG_DIR = os.path.join(BASE_DIR, "packages")
GAME_DIR = os.path.join(BASE_DIR, "game")
LOG_DIR = os.path.join(BASE_DIR, "logs")
LOG_PATH = os.path.join(LOG_DIR, "launcher.log")
STATE_PATH = os.path.join(BASE_DIR, "state.json")
BYPASS_EXE = os.path.join(BIN_DIR, "CrispyR6Bypass.exe")
PACKAGE_ZIP = os.path.join(PKG_DIR, "rcsr6.zip")

MB_OK = 0x0
MB_ICONERROR = 0x10
MB_ICONINFORMATION = 0x40

COLORS = {
    "bg": "#070b16",
    "panel": "#0e1526",
    "panel_edge": "#1d2942",
    "field": "#0a101d",
    "text": "#e8f1ff",
    "muted": "#8ea0c4",
    "primary": "#4da3ff",
    "danger": "#ff6b6b",
}

GAMES = [
    {
        "id": "cs2",
        "product": "crispy",
        "name": "Counter-Strike 2",
        "short": "CS2",
        "kicker": "Aimbot + visual",
        "tagline": "Aimbot, visual e utilidades para Counter-Strike 2.",
        "features": ["Aimbot e visual (ESP)", "100% externo, sem injeção", "Atualizações pelo painel"],
        "accent": "#4da3ff",
        "accent_text": "#9fc9ff",
        "cover": "#10213d",
        "locked": "Key CRISPY necessária",
        "cta": "Iniciar CS2",
    },
    {
        "id": "r6",
        "product": "r6",
        "name": "Rainbow Six Siege",
        "short": "R6",
        "kicker": "Aimbot + macro",
        "tagline": "Aimbot e macro de recoil para Rainbow Six Siege.",
        "features": ["Aimbot configurável", "Macro de recoil por operador", "HUD e teclas ajustáveis"],
        "accent": "#ff9f43",
        "accent_text": "#ffb366",
        "cover": "#3a2412",
        "locked": "Key R6 necessária",
        "cta": "Iniciar R6",
    },
]


class SessionExpired(Exception):
    pass


def log(message: str) -> None:
    try:
        os.makedirs(LOG_DIR, exist_ok=True)
        with open(LOG_PATH, "a", encoding="utf-8") as handle:
            handle.write("[%s] %s\n" % (time.strftime("%Y-%m-%d %H:%M:%S"), message))
    except Exception:
        pass


def message_box(text: str, title: str = "Crispy", flags: int = MB_OK) -> None:
    try:
        ctypes.windll.user32.MessageBoxW(None, text, title, flags)
    except Exception:
        pass


def current_executable() -> str:
    if getattr(sys, "frozen", False):
        return os.path.abspath(sys.executable)
    return os.path.abspath(__file__)


def register_protocol() -> None:
    if winreg is None:
        return
    exe = current_executable()
    base = rf"Software\Classes\{PROTOCOL}"
    try:
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, base) as key:
            winreg.SetValueEx(key, "", 0, winreg.REG_SZ, "URL:Crispy Protocol")
            winreg.SetValueEx(key, "URL Protocol", 0, winreg.REG_SZ, "")
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, base + r"\DefaultIcon") as key:
            winreg.SetValueEx(key, "", 0, winreg.REG_SZ, f"{exe},0")
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, base + r"\shell\open\command") as key:
            winreg.SetValueEx(key, "", 0, winreg.REG_SZ, f'"{exe}" "%1"')
        log("protocol registered -> %s" % exe)
    except Exception as exc:
        log("register_protocol failed: %r" % exc)


def unregister_protocol() -> None:
    if winreg is None:
        return
    try:
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, rf"Software\Classes\{PROTOCOL}\shell\open\command")
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, rf"Software\Classes\{PROTOCOL}\shell\open")
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, rf"Software\Classes\{PROTOCOL}\shell")
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, rf"Software\Classes\{PROTOCOL}\DefaultIcon")
        winreg.DeleteKey(winreg.HKEY_CURRENT_USER, rf"Software\Classes\{PROTOCOL}")
        log("protocol unregistered")
    except Exception as exc:
        log("unregister_protocol failed: %r" % exc)


def parse_launch_args(argv: list[str]) -> tuple[str | None, str]:
    ticket: str | None = None
    site = os.environ.get("CRISPY_SITE_URL", DEFAULT_SITE_URL).rstrip("/")
    for index, arg in enumerate(argv):
        low = arg.lower()
        if low.startswith(f"{PROTOCOL}://"):
            parsed = urllib.parse.urlparse(arg)
            values = urllib.parse.parse_qs(parsed.query)
            ticket = (values.get("ticket") or [None])[0]
        elif arg == "--ticket" and index + 1 < len(argv):
            ticket = argv[index + 1]
        elif arg == "--site" and index + 1 < len(argv):
            site = argv[index + 1].rstrip("/")
    return ticket, site


def sha256_file(path: str) -> str:
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def read_state_at(path: str) -> dict:
    try:
        with open(path, "r", encoding="utf-8") as handle:
            data = json.load(handle)
            return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def write_state_at(path: str, state: dict) -> None:
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as handle:
            json.dump(state, handle)
    except Exception as exc:
        log("write_state failed: %r" % exc)


def read_state() -> dict:
    return read_state_at(STATE_PATH)


def write_state(state: dict) -> None:
    write_state_at(STATE_PATH, state)


def post_json(url: str, payload: dict) -> dict:
    data = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        url,
        data=data,
        method="POST",
        headers={"Content-Type": "application/json", "Accept": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=25) as response:
            body = response.read().decode("utf-8", "replace")
            return json.loads(body)
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", "replace")
        try:
            parsed = json.loads(body)
            if not isinstance(parsed, dict):
                parsed = {}
        except Exception:
            parsed = {}
        return {
            "ok": False,
            "status": exc.code,
            "message": parsed.get("message") or f"Erro HTTP {exc.code}.",
        }


def panel_login(site: str, username: str, password: str) -> dict:
    try:
        return post_json(
            f"{site}/api/public/panel/login",
            {"username": username, "password": password},
        )
    except Exception as exc:
        log("panel login error: %r" % exc)
        return {"ok": False, "message": "Não foi possível falar com o servidor do Crispy."}


def fetch_panel_manifest(site: str, token: str | None) -> dict:
    if not token:
        raise SessionExpired("Sessão expirada. Entre novamente.")
    try:
        result = post_json(f"{site}/api/public/panel/manifest", {"token": token})
    except Exception as exc:
        log("panel manifest error: %r" % exc)
        raise RuntimeError("Não foi possível falar com o servidor do Crispy.")
    if not result.get("ok") and result.get("status") == 401:
        raise SessionExpired(result.get("message") or "Sessão expirada. Entre novamente.")
    return result


def authorize(site: str, ticket: str) -> dict:
    try:
        return post_json(f"{site}/api/public/launcher/authorize", {"ticket": ticket})
    except Exception as exc:
        log("authorize error: %r" % exc)
        return {"ok": False, "message": "Não foi possível falar com o servidor do Crispy."}


def download_file(url: str, destination: str, expected_sha: str | None, on_progress) -> None:
    os.makedirs(os.path.dirname(destination), exist_ok=True)
    partial = destination + ".part"
    request = urllib.request.Request(url, headers={"User-Agent": "Crispy/1.0"})
    with urllib.request.urlopen(request, timeout=60) as response:
        total = int(response.headers.get("Content-Length") or 0)
        digest = hashlib.sha256()
        done = 0
        last_report = 0.0
        with open(partial, "wb") as handle:
            while True:
                chunk = response.read(1024 * 256)
                if not chunk:
                    break
                handle.write(chunk)
                digest.update(chunk)
                done += len(chunk)
                now = time.time()
                if now - last_report > 0.15:
                    on_progress(done, total)
                    last_report = now
    if expected_sha and digest.hexdigest().lower() != expected_sha.lower():
        try:
            os.remove(partial)
        except OSError:
            pass
        raise RuntimeError("Arquivo baixado não confere com o hash esperado.")
    os.replace(partial, destination)


def ensure_bypass(manifest: dict, on_progress) -> str:
    os.makedirs(BIN_DIR, exist_ok=True)
    expected = (manifest.get("bypassSha256") or "").strip().lower() or None
    if os.path.exists(BYPASS_EXE):
        if not expected or sha256_file(BYPASS_EXE).lower() == expected:
            log("bypass up to date")
            return BYPASS_EXE
    on_progress("Baixando componente de bypass...", 0.0, 1.0)
    download_file(
        manifest["bypassUrl"],
        BYPASS_EXE,
        expected,
        lambda done, total: on_progress(
            "Baixando componente de bypass...",
            0.0,
            (done / total) if total else 0.0,
        ),
    )
    log("bypass downloaded")
    return BYPASS_EXE


def find_game_exe(root: str) -> str | None:
    for dirpath, _dirnames, filenames in os.walk(root):
        for filename in filenames:
            if filename.lower() == "rcsr6.exe":
                return os.path.join(dirpath, filename)
    return None


def ensure_package(manifest: dict, on_progress) -> str:
    state = read_state()
    package_key = "|".join(
        [
            str(manifest.get("packageVersion") or ""),
            str(manifest.get("packageSha256") or ""),
            str(manifest.get("packageUrl") or ""),
        ]
    )
    installed_exe = state.get("gameExe") if isinstance(state.get("gameExe"), str) else None
    if (
        state.get("packageKey") == package_key
        and installed_exe
        and os.path.exists(installed_exe)
    ):
        log("package up to date")
        return os.path.dirname(installed_exe)

    os.makedirs(PKG_DIR, exist_ok=True)
    expected = (manifest.get("packageSha256") or "").strip().lower() or None
    need_download = True
    if os.path.exists(PACKAGE_ZIP):
        if not expected or sha256_file(PACKAGE_ZIP).lower() == expected:
            need_download = False
    if need_download:
        on_progress("Baixando pacote do R6 (pode levar alguns minutos)...", 0.0, 1.0)
        download_file(
            manifest["packageUrl"],
            PACKAGE_ZIP,
            expected,
            lambda done, total: on_progress(
                "Baixando pacote do R6 (pode levar alguns minutos)...",
                0.0,
                (done / total) if total else 0.0,
            ),
        )
        log("package downloaded")

    on_progress("Extraindo pacote do R6...", 0.0, 0.0)
    staging = GAME_DIR + ".new"
    if os.path.isdir(staging):
        shutil.rmtree(staging, ignore_errors=True)
    os.makedirs(staging, exist_ok=True)
    with zipfile.ZipFile(PACKAGE_ZIP, "r") as archive:
        archive.extractall(staging)
    exe_path = find_game_exe(staging)
    if not exe_path:
        raise RuntimeError("O pacote baixado não contém o RCSR6.exe.")
    if os.path.isdir(GAME_DIR):
        shutil.rmtree(GAME_DIR, ignore_errors=True)
    os.replace(staging, GAME_DIR)
    exe_path = find_game_exe(GAME_DIR)
    if not exe_path:
        raise RuntimeError("Falha ao preparar o pacote do R6.")
    state["packageKey"] = package_key
    state["gameExe"] = exe_path
    write_state(state)
    log("package installed at %s" % exe_path)
    return os.path.dirname(exe_path)


def run_bypass_elevated(bypass_exe: str, game_dir: str) -> None:
    params = f'--game-dir "{game_dir}"'
    shell32 = ctypes.windll.shell32
    shell32.ShellExecuteW.restype = ctypes.c_ssize_t
    code = shell32.ShellExecuteW(None, "runas", bypass_exe, params, game_dir, 0)
    if not code or code <= 32:
        raise RuntimeError(
            "Permissão de administrador necessária para iniciar o R6. Aceite o UAC para continuar."
        )
    log("bypass launched elevated (code=%s)" % code)


def ensure_cs2_cheat(manifest: dict, on_progress) -> str:
    os.makedirs(CS2_DIR, exist_ok=True)
    expected = (manifest.get("cheatSha256") or "").strip().lower() or None
    version = str(manifest.get("cheatVersion") or "")
    state = read_state_at(CS2_STATE_PATH)
    if os.path.exists(CS2_EXE):
        installed = sha256_file(CS2_EXE).lower()
        hash_ok = not expected or installed == expected
        version_ok = not version or state.get("cheatVersion") == version
        if hash_ok and version_ok:
            log("cs2 cheat up to date")
            return CS2_EXE
    on_progress("Baixando o Crispy para CS2...", 0.0, 1.0)
    download_file(
        manifest["cheatUrl"],
        CS2_EXE,
        expected,
        lambda done, total: on_progress(
            "Baixando o Crispy para CS2...",
            0.0,
            (done / total) if total else 0.0,
        ),
    )
    write_state_at(
        CS2_STATE_PATH,
        {
            "cheatVersion": version,
            "cheatSha256": expected or sha256_file(CS2_EXE).lower(),
        },
    )
    log("cs2 cheat installed at %s" % CS2_EXE)
    return CS2_EXE


def launch_cs2(exe_path: str) -> None:
    subprocess.Popen([exe_path], cwd=os.path.dirname(exe_path), close_fds=True)
    log("cs2 cheat launched")


def prepare_launch(manifest: dict, on_progress) -> None:
    product = manifest.get("product")
    log("preparing launch product=%s" % product)
    if product == "cs2":
        if not manifest.get("cheatUrl"):
            raise RuntimeError("O servidor não retornou o cheat CS2 para download.")
        cheat_exe = ensure_cs2_cheat(manifest, on_progress)
        on_progress("Abrindo o Crispy para CS2...", 1.0, 1.0)
        launch_cs2(cheat_exe)
        on_progress("Pronto! O CS2 está abrindo.", 1.0, 1.0)
        return

    if product == "r6":
        if not manifest.get("packageUrl") or not manifest.get("bypassUrl"):
            raise RuntimeError("O servidor não retornou o manifesto de download do R6.")
        bypass_exe = ensure_bypass(manifest, on_progress)
        game_dir = ensure_package(manifest, on_progress)
        on_progress("Iniciando bypass e R6...", 0.0, 1.0)
        run_bypass_elevated(bypass_exe, game_dir)
        on_progress("Pronto! O R6 está abrindo.", 1.0, 1.0)
        return

    raise RuntimeError("O servidor retornou um jogo desconhecido para esta conta.")


def run_ticket_launch(site: str, ticket: str, on_progress) -> None:
    on_progress("Validando sua licença...", 0.0, 0.0)
    result = authorize(site, ticket)
    if not result.get("ok"):
        raise RuntimeError(result.get("message") or "Licença inválida ou ticket expirado.")
    manifest = result.get("manifest") or {}
    log("authorized user=%s" % result.get("user"))
    prepare_launch(manifest, on_progress)


class ProgressWindow:
    def __init__(self, master=None) -> None:
        import tkinter as tk
        from tkinter import ttk

        self._tk = tk
        if master is not None:
            self.root = tk.Toplevel(master)
            self.root.transient(master)
        else:
            self.root = tk.Tk()
        self.root.title("Crispy")
        self.root.geometry("460x170")
        self.root.resizable(False, False)
        self.root.configure(bg="#070b16")
        self.root.attributes("-topmost", True)
        self.title_var = tk.StringVar(value="Preparando o Crispy...")
        self.label = tk.Label(
            self.root,
            textvariable=self.title_var,
            bg="#070b16",
            fg="#e8f1ff",
            font=("Segoe UI", 11, "bold"),
            wraplength=420,
            justify="left",
        )
        self.label.pack(padx=20, pady=(22, 8), fill="x")
        style = ttk.Style(self.root)
        style.theme_use("clam")
        style.configure(
            "Crispy.Horizontal.TProgressbar",
            troughcolor="#101a33",
            background="#4da3ff",
            bordercolor="#101a33",
            lightcolor="#4da3ff",
            darkcolor="#4da3ff",
        )
        self.bar = ttk.Progressbar(
            self.root, style="Crispy.Horizontal.TProgressbar", mode="determinate", maximum=1000
        )
        self.bar.pack(padx=20, pady=(0, 10), fill="x")
        self.note = tk.Label(
            self.root,
            text="O jogo abre automaticamente. Não feche esta janela antes de aparecer o jogo.",
            bg="#070b16",
            fg="#8ea0c4",
            font=("Segoe UI", 8),
        )
        self.note.pack(padx=20, pady=(0, 12))

    def set_progress(self, label: str, fraction: float) -> None:
        self.title_var.set(label)
        self.bar["value"] = max(0.0, min(1.0, fraction)) * 1000

    def close(self) -> None:
        try:
            self.root.destroy()
        except Exception:
            pass


def execute_with_progress(window: ProgressWindow, task, on_done=None, on_error=None) -> None:
    events: queue.Queue = queue.Queue()

    def worker() -> None:
        try:
            task(lambda label, _done, fraction: events.put(("progress", label, fraction)))
            events.put(("done", None, None))
        except Exception as error:
            log("task failed: %s" % error)
            events.put(("error", error, None))

    def poll() -> None:
        try:
            while True:
                kind, a, b = events.get_nowait()
                if kind == "progress":
                    window.set_progress(str(a), float(b))
                elif kind == "done":
                    window.set_progress("Pronto. Bom jogo!", 1.0)
                    window.root.after(1800, window.close)
                    if on_done:
                        on_done()
                    return
                elif kind == "error":
                    window.close()
                    if on_error:
                        on_error(a)
                    else:
                        message_box(str(a), flags=MB_OK | MB_ICONERROR)
                    return
        except queue.Empty:
            pass
        window.root.after(80, poll)

    threading.Thread(target=worker, daemon=True).start()
    window.root.after(80, poll)


def launch_ticket_with_ui(site: str, ticket: str) -> None:
    try:
        window = ProgressWindow()
    except Exception as exc:
        log("ui unavailable: %r" % exc)
        try:
            run_ticket_launch(site, ticket, lambda *_: None)
        except Exception as error:
            log("launch failed: %s" % error)
            message_box(str(error), flags=MB_OK | MB_ICONERROR)
            raise SystemExit(1)
        return
    execute_with_progress(
        window,
        lambda progress: run_ticket_launch(site, ticket, progress),
    )
    window.root.mainloop()


def format_date(value: str | None) -> str:
    if not value:
        return "Sem prazo"
    try:
        parsed = datetime.datetime.fromisoformat(value.replace("Z", "+00:00"))
        return parsed.strftime("%d/%m/%Y")
    except Exception:
        return value[:10]


class PanelApp:
    def __init__(self, site: str) -> None:
        import tkinter as tk

        self.tk = tk
        self.site = site
        self.token: str | None = None
        self.user: str | None = None
        self.product: str | None = None
        self.license_expires: str | None = None
        self.launching = False
        self.username_var = None
        self.password_var = None
        self.login_button = None
        self.login_error = None

        self.root = tk.Tk()
        self.root.title("Crispy")
        self.root.geometry("880x580")
        self.root.minsize(780, 540)
        self.root.configure(bg=COLORS["bg"])

        header = tk.Frame(self.root, bg=COLORS["bg"])
        header.pack(fill="x", padx=26, pady=(20, 8))
        tk.Label(
            header,
            text="Crispy",
            font=("Segoe UI", 24, "bold"),
            fg=COLORS["primary"],
            bg=COLORS["bg"],
        ).pack(side="left")
        tk.Label(
            header,
            text="app global · CS2 + R6",
            font=("Consolas", 8, "bold"),
            fg=COLORS["muted"],
            bg=COLORS["bg"],
        ).pack(side="left", padx=(12, 0), pady=(10, 0))
        self.user_area = tk.Frame(header, bg=COLORS["bg"])
        self.user_area.pack(side="right")

        self.body = tk.Frame(self.root, bg=COLORS["bg"])
        self.body.pack(fill="both", expand=True, padx=26, pady=(6, 22))
        self.show_login()

    def run(self) -> None:
        self.root.mainloop()

    def _clear_body(self) -> None:
        for child in self.body.winfo_children():
            child.destroy()

    def _refresh_header(self) -> None:
        tk = self.tk
        for child in self.user_area.winfo_children():
            child.destroy()
        if not self.token:
            return
        tk.Label(
            self.user_area,
            text=self.user or "",
            font=("Segoe UI", 10, "bold"),
            fg=COLORS["text"],
            bg=COLORS["bg"],
        ).pack(side="left", padx=(0, 12))
        tk.Button(
            self.user_area,
            text="Sair",
            command=self.logout,
            font=("Segoe UI", 9, "bold"),
            fg=COLORS["text"],
            bg=COLORS["panel"],
            activebackground=COLORS["panel_edge"],
            activeforeground=COLORS["text"],
            relief="flat",
            bd=0,
            highlightthickness=0,
            padx=14,
            pady=6,
            cursor="hand2",
        ).pack(side="left")

    def _button(self, parent, text: str, command, accent: str | None = None, state: str = "normal"):
        accent = accent or COLORS["primary"]
        active = state == "normal"
        return self.tk.Button(
            parent,
            text=text,
            command=command,
            font=("Segoe UI", 11, "bold"),
            fg="#04101f" if active else COLORS["muted"],
            bg=accent if active else COLORS["panel_edge"],
            activebackground=accent,
            activeforeground="#04101f",
            disabledforeground=COLORS["muted"],
            relief="flat",
            bd=0,
            highlightthickness=0,
            padx=18,
            pady=10,
            cursor="hand2" if active else "arrow",
            state=state,
        )

    def _run_async(self, task, on_success, on_error) -> None:
        result_queue: queue.Queue = queue.Queue()

        def worker() -> None:
            try:
                result_queue.put((True, task()))
            except Exception as error:
                result_queue.put((False, str(error)))

        threading.Thread(target=worker, daemon=True).start()

        def poll() -> None:
            try:
                ok, value = result_queue.get_nowait()
            except queue.Empty:
                self.root.after(60, poll)
                return
            if ok:
                on_success(value)
            else:
                on_error(str(value))

        self.root.after(60, poll)

    def show_login(self, message: str | None = None) -> None:
        tk = self.tk
        self._clear_body()
        self._refresh_header()
        wrap = tk.Frame(self.body, bg=COLORS["bg"])
        wrap.pack(expand=True)
        card = tk.Frame(
            wrap,
            bg=COLORS["panel"],
            highlightthickness=1,
            highlightbackground=COLORS["panel_edge"],
            padx=34,
            pady=30,
        )
        card.pack()
        tk.Label(
            card,
            text="Entrar no Crispy",
            font=("Segoe UI", 20, "bold"),
            fg=COLORS["text"],
            bg=COLORS["panel"],
        ).pack(anchor="w")
        tk.Label(
            card,
            text="Use a mesma conta do site.",
            font=("Segoe UI", 10),
            fg=COLORS["muted"],
            bg=COLORS["panel"],
        ).pack(anchor="w", pady=(4, 20))

        self.username_var = tk.StringVar()
        self.password_var = tk.StringVar()
        tk.Label(
            card,
            text="USUÁRIO",
            font=("Consolas", 8, "bold"),
            fg=COLORS["muted"],
            bg=COLORS["panel"],
        ).pack(anchor="w")
        username_entry = tk.Entry(
            card,
            textvariable=self.username_var,
            font=("Segoe UI", 12),
            fg=COLORS["text"],
            bg=COLORS["field"],
            insertbackground=COLORS["text"],
            relief="flat",
            highlightthickness=1,
            highlightbackground=COLORS["panel_edge"],
            highlightcolor=COLORS["primary"],
            width=34,
        )
        username_entry.pack(anchor="w", pady=(4, 14), ipady=7)
        tk.Label(
            card,
            text="SENHA",
            font=("Consolas", 8, "bold"),
            fg=COLORS["muted"],
            bg=COLORS["panel"],
        ).pack(anchor="w")
        password_entry = tk.Entry(
            card,
            textvariable=self.password_var,
            font=("Segoe UI", 12),
            fg=COLORS["text"],
            bg=COLORS["field"],
            insertbackground=COLORS["text"],
            relief="flat",
            highlightthickness=1,
            highlightbackground=COLORS["panel_edge"],
            highlightcolor=COLORS["primary"],
            width=34,
            show="•",
        )
        password_entry.pack(anchor="w", pady=(4, 12), ipady=7)
        self.login_error = tk.Label(
            card,
            text=message or "",
            font=("Segoe UI", 9),
            fg=COLORS["danger"],
            bg=COLORS["panel"],
            wraplength=330,
            justify="left",
        )
        self.login_error.pack(anchor="w", pady=(0, 12))
        self.login_button = self._button(card, "Entrar", self.submit_login)
        self.login_button.pack(fill="x")
        tk.Label(
            card,
            text="Ainda não tem conta? Crie com sua key em /criar-conta no site.",
            font=("Segoe UI", 9),
            fg=COLORS["muted"],
            bg=COLORS["panel"],
            wraplength=330,
            justify="left",
        ).pack(anchor="w", pady=(14, 0))

        username_entry.focus_set()
        username_entry.bind("<Return>", lambda _event: password_entry.focus_set())
        password_entry.bind("<Return>", lambda _event: self.submit_login())

    def submit_login(self) -> None:
        username = self.username_var.get().strip()
        password = self.password_var.get()
        if not username or not password:
            self.login_error.config(text="Informe usuário e senha.", fg=COLORS["danger"])
            return
        self.login_button.config(state="disabled")
        self.login_error.config(text="Entrando...", fg=COLORS["muted"])

        def done(result) -> None:
            if not result.get("ok"):
                self.login_button.config(state="normal")
                self.login_error.config(
                    text=result.get("message") or "Não foi possível entrar.",
                    fg=COLORS["danger"],
                )
                return
            token = result.get("token")
            product = result.get("product")
            if not token or product not in ("crispy", "r6"):
                self.login_button.config(state="normal")
                self.login_error.config(text="Resposta inválida do servidor.", fg=COLORS["danger"])
                return
            self.token = token
            self.user = result.get("user")
            self.product = product
            self.license_expires = result.get("licenseExpiresAt")
            self.show_games()

        def failed(message: str) -> None:
            self.login_button.config(state="normal")
            self.login_error.config(text=message, fg=COLORS["danger"])

        self._run_async(
            lambda: panel_login(self.site, username, password),
            done,
            failed,
        )

    def logout(self, message: str | None = None) -> None:
        self.token = None
        self.user = None
        self.product = None
        self.license_expires = None
        self.show_login(message)

    def show_games(self) -> None:
        tk = self.tk
        self._clear_body()
        self._refresh_header()
        top = tk.Frame(self.body, bg=COLORS["bg"])
        top.pack(fill="x", pady=(4, 14))
        tk.Label(
            top,
            text="Seus cheats",
            font=("Segoe UI", 24, "bold"),
            fg=COLORS["text"],
            bg=COLORS["bg"],
        ).pack(side="left")
        account_label = "CS2" if self.product == "crispy" else "R6"
        tk.Label(
            top,
            text="Conta %s · Key %s · Expira em %s"
            % (self.user or "-", account_label, format_date(self.license_expires)),
            font=("Segoe UI", 9),
            fg=COLORS["muted"],
            bg=COLORS["bg"],
        ).pack(side="right", pady=(10, 0))

        grid = tk.Frame(self.body, bg=COLORS["bg"])
        grid.pack(fill="both", expand=True)
        grid.grid_columnconfigure(0, weight=1, uniform="games")
        grid.grid_columnconfigure(1, weight=1, uniform="games")
        grid.grid_rowconfigure(0, weight=1)
        for index, game in enumerate(GAMES):
            unlocked = game["product"] == self.product
            card = self._build_game_card(grid, game, unlocked)
            padx = (0, 10) if index == 0 else (10, 0)
            card.grid(row=0, column=index, sticky="nsew", padx=padx)

    def _build_game_card(self, parent, game: dict, unlocked: bool):
        tk = self.tk
        card = tk.Frame(
            parent,
            bg=COLORS["panel"],
            highlightthickness=1,
            highlightbackground=COLORS["panel_edge"],
        )
        cover = tk.Frame(card, bg=game["cover"], height=96)
        cover.pack(fill="x")
        cover.pack_propagate(False)
        tk.Label(
            cover,
            text=game["short"],
            font=("Segoe UI", 30, "bold"),
            fg=game["accent_text"],
            bg=game["cover"],
        ).pack(side="left", padx=(18, 14))
        meta = tk.Frame(cover, bg=game["cover"])
        meta.pack(side="left", fill="y", pady=18)
        tk.Label(
            meta,
            text=game["kicker"].upper(),
            font=("Consolas", 8, "bold"),
            fg=game["accent_text"],
            bg=game["cover"],
        ).pack(anchor="w")
        tk.Label(
            meta,
            text=game["name"],
            font=("Segoe UI", 15, "bold"),
            fg="#ffffff",
            bg=game["cover"],
        ).pack(anchor="w", pady=(2, 0))

        body = tk.Frame(card, bg=COLORS["panel"])
        body.pack(fill="both", expand=True, padx=18, pady=16)
        status_label = "DESBLOQUEADO" if unlocked else "BLOQUEADO"
        tk.Label(
            body,
            text=status_label,
            font=("Consolas", 9, "bold"),
            fg=game["accent_text"] if unlocked else COLORS["muted"],
            bg=COLORS["panel"],
        ).pack(anchor="w")
        tk.Label(
            body,
            text=game["tagline"],
            font=("Segoe UI", 10),
            fg=COLORS["muted"],
            bg=COLORS["panel"],
            wraplength=330,
            justify="left",
        ).pack(anchor="w", pady=(10, 10))
        for feature in game["features"]:
            tk.Label(
                body,
                text="·  " + feature,
                font=("Segoe UI", 10),
                fg=COLORS["text"],
                bg=COLORS["panel"],
                anchor="w",
            ).pack(anchor="w", pady=2)

        bottom = tk.Frame(body, bg=COLORS["panel"])
        bottom.pack(side="bottom", fill="x", pady=(14, 0))
        if unlocked:
            button = self._button(
                bottom,
                game["cta"],
                lambda selected=game: self.launch_game(selected),
                accent=game["accent"],
            )
            button.pack(fill="x")
        else:
            button = self._button(bottom, "Bloqueado", lambda: None, state="disabled")
            button.pack(fill="x")
            tk.Label(
                bottom,
                text=game["locked"],
                font=("Segoe UI", 9),
                fg=COLORS["muted"],
                bg=COLORS["panel"],
            ).pack(anchor="center", pady=(8, 0))
        return card

    def launch_game(self, game: dict) -> None:
        if self.launching:
            return
        self.launching = True
        token = self.token

        def task(progress) -> None:
            result = fetch_panel_manifest(self.site, token)
            if not result.get("ok"):
                raise RuntimeError(result.get("message") or "Sessão inválida. Entre novamente.")
            prepare_launch(result.get("manifest") or {}, progress)

        def done() -> None:
            self.launching = False

        def failed(error: Exception) -> None:
            self.launching = False
            if isinstance(error, SessionExpired):
                self.logout(str(error))
            else:
                message_box(str(error), flags=MB_OK | MB_ICONERROR)

        try:
            window = ProgressWindow(master=self.root)
        except Exception as exc:
            log("ui unavailable: %r" % exc)
            self.launching = False
            message_box(
                "Não foi possível abrir a janela de progresso.",
                flags=MB_OK | MB_ICONERROR,
            )
            return
        execute_with_progress(window, task, done, failed)


def main(argv: list[str]) -> int:
    register_protocol()
    if "--unregister" in argv:
        unregister_protocol()
        return 0

    ticket, site = parse_launch_args(argv)
    if ticket:
        log("launch requested site=%s" % site)
        launch_ticket_with_ui(site, ticket)
        return 0

    app = PanelApp(site)
    app.run()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
