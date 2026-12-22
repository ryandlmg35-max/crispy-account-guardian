# language: Python 3.12, file: launcher/crispy_launcher.py, target: Windows 10/11 x64
# CrispyLauncher.exe: registra o protocolo crispy://, valida o ticket no site, baixa/atualiza
# o pacote R6 e o CrispyR6Bypass.exe e executa o bypass elevado (UAC) antes do cheat.
from __future__ import annotations

import ctypes
import hashlib
import json
import os
import queue
import shutil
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

LOCAL_APP_DATA = os.environ.get("LOCALAPPDATA", os.path.expanduser("~"))
BASE_DIR = os.path.join(LOCAL_APP_DATA, "Crispy", "R6")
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


def log(message: str) -> None:
    try:
        os.makedirs(LOG_DIR, exist_ok=True)
        with open(LOG_PATH, "a", encoding="utf-8") as handle:
            handle.write("[%s] %s\n" % (time.strftime("%Y-%m-%d %H:%M:%S"), message))
    except Exception:
        pass


def message_box(text: str, title: str = "Crispy Launcher", flags: int = MB_OK) -> None:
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
            winreg.SetValueEx(key, "", 0, winreg.REG_SZ, "URL:Crispy Launcher Protocol")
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


def read_state() -> dict:
    try:
        with open(STATE_PATH, "r", encoding="utf-8") as handle:
            data = json.load(handle)
            return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def write_state(state: dict) -> None:
    try:
        os.makedirs(BASE_DIR, exist_ok=True)
        with open(STATE_PATH, "w", encoding="utf-8") as handle:
            json.dump(state, handle)
    except Exception as exc:
        log("write_state failed: %r" % exc)


def authorize(site: str, ticket: str) -> dict:
    url = f"{site}/api/public/launcher/authorize"
    payload = json.dumps({"ticket": ticket}).encode("utf-8")
    request = urllib.request.Request(
        url,
        data=payload,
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
            data = json.loads(body)
        except Exception:
            data = {}
        return {"ok": False, "message": data.get("message") or f"Erro HTTP {exc.code}."}
    except Exception as exc:
        log("authorize error: %r" % exc)
        return {"ok": False, "message": "Não foi possível falar com o servidor do Crispy."}


def download_file(url: str, destination: str, expected_sha: str | None, on_progress) -> None:
    os.makedirs(os.path.dirname(destination), exist_ok=True)
    partial = destination + ".part"
    request = urllib.request.Request(url, headers={"User-Agent": "CrispyLauncher/1.0"})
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


def run_launch(site: str, ticket: str, on_progress) -> None:
    on_progress("Validando sua licença R6...", 0.0, 0.0)
    result = authorize(site, ticket)
    if not result.get("ok"):
        raise RuntimeError(result.get("message") or "Licença R6 inválida ou ticket expirado.")
    manifest = result.get("manifest") or {}
    if not manifest.get("packageUrl") or not manifest.get("bypassUrl"):
        raise RuntimeError("O servidor não retornou o manifesto de download do R6.")
    log("authorized user=%s" % result.get("user"))

    bypass_exe = ensure_bypass(manifest, on_progress)
    game_dir = ensure_package(manifest, on_progress)

    on_progress("Iniciando bypass e R6...", 0.0, 1.0)
    run_bypass_elevated(bypass_exe, game_dir)
    on_progress("Pronto! O R6 está abrindo.", 1.0, 1.0)


class ProgressWindow:
    def __init__(self) -> None:
        import tkinter as tk
        from tkinter import ttk

        self._tk = tk
        self.root = tk.Tk()
        self.root.title("Crispy Launcher — R6")
        self.root.geometry("460x170")
        self.root.resizable(False, False)
        self.root.configure(bg="#070b16")
        self.root.attributes("-topmost", True)
        try:
            self.root.iconbitmap(default="")
        except Exception:
            pass
        self.title_var = tk.StringVar(value="Preparando o R6...")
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
            background="#ff9f43",
            bordercolor="#101a33",
            lightcolor="#ff9f43",
            darkcolor="#ff9f43",
        )
        self.bar = ttk.Progressbar(
            self.root, style="Crispy.Horizontal.TProgressbar", mode="determinate", maximum=1000
        )
        self.bar.pack(padx=20, pady=(0, 10), fill="x")
        self.note = tk.Label(
            self.root,
            text="O R6 abre automaticamente. Não feche esta janela antes de aparecer o jogo.",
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


def launch_with_ui(site: str, ticket: str) -> None:
    events: queue.Queue = queue.Queue()
    try:
        window = ProgressWindow()
    except Exception as exc:
        log("ui unavailable: %r" % exc)
        try:
            run_launch(site, ticket, lambda *_: None)
        except Exception as error:
            log("launch failed: %s" % error)
            message_box(str(error), flags=MB_OK | MB_ICONERROR)
            raise SystemExit(1)
        return

    def worker() -> None:
        try:
            run_launch(
                site,
                ticket,
                lambda label, _done, fraction: events.put(("progress", label, fraction)),
            )
            events.put(("done", None, None))
        except Exception as error:
            log("launch failed: %s" % error)
            events.put(("error", str(error), None))

    def poll() -> None:
        try:
            while True:
                kind, a, b = events.get_nowait()
                if kind == "progress":
                    window.set_progress(str(a), float(b))
                elif kind == "done":
                    window.set_progress("R6 iniciado. Bom jogo!", 1.0)
                    window.root.after(1800, window.close)
                    return
                elif kind == "error":
                    window.close()
                    message_box(str(a), flags=MB_OK | MB_ICONERROR)
                    return
        except queue.Empty:
            pass
        window.root.after(80, poll)

    threading.Thread(target=worker, daemon=True).start()
    window.root.after(80, poll)
    window.root.mainloop()


def main(argv: list[str]) -> int:
    register_protocol()
    if "--unregister" in argv:
        unregister_protocol()
        return 0

    ticket, site = parse_launch_args(argv)
    if not ticket:
        message_box(
            "Crispy Launcher pronto!\n\nVolte ao painel do Crispy, abra a aba Jogos e clique em "
            "Iniciar R6. O protocolo crispy:// já está registrado neste usuário do Windows.",
            flags=MB_OK | MB_ICONINFORMATION,
        )
        return 0

    log("launch requested site=%s" % site)
    launch_with_ui(site, ticket)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
