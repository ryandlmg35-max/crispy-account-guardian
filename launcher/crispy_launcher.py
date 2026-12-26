# language: Python 3.12, file: launcher/crispy_launcher.py, target: Windows 10/11 x64
# CRISPY: launcher unificado (janela WebView2 via pywebview). Faz login na conta do site,
# verifica no servidor se a key ativa libera cada jogo, injeta CS2 (Crispy externo, opcao padrao,
# ou Deadstar, segunda opcao com loader + injetor + DLL e servidor HTTPS local), R6 (bypass +
# pacote RCSR6), BloodStrike (BloodStrikePro_nokey.exe elevado), Valorant (valorant_patched.exe
# elevado) ou Fortnite e mostra o tutorial de injeção de cada jogo.
from __future__ import annotations

import ctypes
import ctypes.wintypes as wintypes
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
import zipfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

try:
    import winreg
except ImportError:  # pragma: no cover - so existe no Windows
    winreg = None

import webview

from deadstar_service import (
    DeadstarServer,
    ensure_deadstar_certs,
    prepare_deadstar_system,
    restore_deadstar_system,
)

DEFAULT_SITE_URL = "https://cispycheats.site"
APP_TITLE = "CRISPY"
APP_VERSION = "1.3"
PROTOCOL = "crispy"
GAME_PRODUCTS = {
    "cs2": "crispy",
    "r6": "r6",
    "bloodstrike": "bloodstrike",
    "valorant": "valorant",
    "fortnite": "fortnite",
}

LOCAL_APP_DATA = os.environ.get("LOCALAPPDATA", os.path.expanduser("~"))
BASE_DIR = os.path.join(LOCAL_APP_DATA, "CrispyLauncher")
SESSION_PATH = os.path.join(BASE_DIR, "session.json")
LOG_DIR = os.path.join(BASE_DIR, "logs")
LOG_PATH = os.path.join(LOG_DIR, "launcher.log")

CS2_DIR = os.path.join(BASE_DIR, "cs2")
CS2_EXE = os.path.join(CS2_DIR, "Crispy.exe")
CS2_LOADER_EXE = os.path.join(CS2_DIR, "DeadstarLoader.exe")
CS2_INJECTOR_EXE = os.path.join(CS2_DIR, "downloads", "cs2.exe")
CS2_DLL = os.path.join(CS2_DIR, "downloads", "ds-cs-internal-dll.dll")
DEADSTAR_CA_SHA1 = "05fb9bc3ccc41feff3e395500a6e0a30778f9ec3"

R6_DIR = os.path.join(BASE_DIR, "r6")
R6_BIN_DIR = os.path.join(R6_DIR, "bin")
R6_BYPASS_EXE = os.path.join(R6_BIN_DIR, "CrispyR6Bypass.exe")
R6_PACKAGE_DIR = os.path.join(R6_DIR, "packages")
R6_PACKAGE_ZIP = os.path.join(R6_PACKAGE_DIR, "rcsr6.zip")
R6_GAME_DIR = os.path.join(R6_DIR, "game")
R6_STATE_PATH = os.path.join(R6_DIR, "state.json")

BLOODSTRIKE_DIR = os.path.join(BASE_DIR, "bloodstrike")
BLOODSTRIKE_EXE = os.path.join(BLOODSTRIKE_DIR, "BloodStrikePro_nokey.exe")

VALORANT_DIR = os.path.join(BASE_DIR, "valorant")
VALORANT_EXE = os.path.join(VALORANT_DIR, "valorant_patched.exe")

FORTNITE_DIR = os.path.join(BASE_DIR, "fortnite")
FORTNITE_DRIVER = os.path.join(FORTNITE_DIR, "fortnite-driver.sys")
FORTNITE_KDU = os.path.join(FORTNITE_DIR, "KDU.exe")
FORTNITE_KDU_DLL = os.path.join(FORTNITE_DIR, "drv64.dll")
FORTNITE_DLL = os.path.join(FORTNITE_DIR, "fortnite-usermode.dll")
FORTNITE_OFFSETS = os.path.join(FORTNITE_DIR, "offsets.ini")
FORTNITE_LOADER = os.path.join(FORTNITE_DIR, "fortnite-loader.exe")
FORTNITE_HOST = os.path.join(FORTNITE_DIR, "fortnite-host.exe")
FORTNITE_HOST_NAME = "fortnite-host.exe"
FORTNITE_SCRIPT = os.path.join(FORTNITE_DIR, "prepare_driver.ps1")
FORTNITE_DRIVER_LOG = os.path.join(FORTNITE_DIR, "driver-map.log")
FORTNITE_KDU_PROVIDER = "0"
FORTNITE_DEVICE = r"\\.\{9D34BA10-62B3-42A4-9383-89C3721AE019}"
FORTNITE_GAME_EXE = "FortniteClient-Win64-Shipping.exe"

CREATE_NEW_PROCESS_GROUP = 0x00000200
DETACHED_PROCESS = 0x00000008
CREATE_NO_WINDOW = 0x08000000

CODEINTEGRITY_OPTION_HVCI = 0x00000400
SYSTEM_CODE_INTEGRITY_INFORMATION = 103
HVCI_REG_PATH = r"SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity"

# Executado elevado (UAC) pelo launcher: desativa o Isolamento do nucleo (HVCI) no
# registro ou mapeia o driver do Fortnite com o KDU. Mantido em ASCII puro (PowerShell 5).
FORTNITE_DRIVER_SCRIPT = r'''param(
  [Parameter(Mandatory=$true)][ValidateSet("disable-hvci","map")][string]$Action,
  [string]$Kdu = "",
  [string]$Driver = "",
  [string]$Provider = "0",
  [string]$Log = ""
)
$ErrorActionPreference = "Stop"
function Write-Log([string]$Message) {
  if ($Log) {
    Add-Content -LiteralPath $Log -Value ("[{0}] {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $Message) -Encoding UTF8
  }
}
try {
  Write-Log "action=$Action"
  if ($Action -eq "disable-hvci") {
    $path = "HKLM:\SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity"
    if (Test-Path -LiteralPath $path) {
      $locked = (Get-ItemProperty -LiteralPath $path -Name "Locked" -ErrorAction SilentlyContinue).Locked
      if ($locked -eq 1) { Write-Log "hvci locked by policy"; exit 8 }
    } else {
      New-Item -Path $path -Force | Out-Null
    }
    New-ItemProperty -LiteralPath $path -Name "Enabled" -PropertyType DWord -Value 0 -Force | Out-Null
    Write-Log "hvci registry set to 0"
    exit 0
  }
  if (-not (Test-Path -LiteralPath $Kdu)) { Write-Log "kdu missing: $Kdu"; exit 3 }
  if (-not (Test-Path -LiteralPath $Driver)) { Write-Log "driver missing: $Driver"; exit 3 }
  $out = & $Kdu -prv $Provider -map $Driver 2>&1 | Out-String
  $exitCode = $LASTEXITCODE
  Write-Log ("kdu output: " + $out.Trim())
  Write-Log ("kdu return: " + $exitCode)
  # KDU -map retorna 1 quando o shellcode executa (o device e confirmado pelo launcher).
  if ($exitCode -ne 1) {
    $reason = ""
    foreach ($line in ($out -split "`r?`n")) {
      if ($line -match '^\[\!\]') { $reason = $line.Trim(); break }
    }
    if (-not $reason) { $reason = "KDU retornou " + $exitCode }
    Write-Log ("kdu failed: " + $reason)
    exit 4
  }
  exit 0
} catch {
  Write-Log ("error: " + $_.Exception.Message)
  exit 1
}
'''


def fortnite_driver_loaded() -> bool:
    """True quando o device do driver do Fortnite responde (driver ja carregado)."""
    try:
        kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel32.CreateFileW.argtypes = [
            ctypes.c_wchar_p,
            wintypes.DWORD,
            wintypes.DWORD,
            ctypes.c_void_p,
            wintypes.DWORD,
            wintypes.DWORD,
            ctypes.c_void_p,
        ]
        kernel32.CreateFileW.restype = ctypes.c_void_p
        kernel32.CloseHandle.argtypes = [ctypes.c_void_p]
        kernel32.CloseHandle.restype = wintypes.BOOL
        handle = kernel32.CreateFileW(FORTNITE_DEVICE, 0x80000000, 0, None, 3, 0x80, None)
        invalid = ctypes.c_void_p(-1).value
        if not handle or handle == invalid:
            return False
        kernel32.CloseHandle(handle)
        return True
    except Exception as exc:
        log("fortnite_driver_loaded failed: %r" % exc)
        return False


def hvci_active() -> bool:
    """Le o estado ativo do Isolamento do nucleo (CODEINTEGRITY_OPTION_HVCI_KMCI_ENABLED)."""
    try:
        class SystemCodeIntegrityInformation(ctypes.Structure):
            _fields_ = [("Length", wintypes.ULONG), ("CodeIntegrityOptions", wintypes.ULONG)]

        info = SystemCodeIntegrityInformation()
        info.Length = ctypes.sizeof(info)
        returned = wintypes.ULONG(0)
        ntdll = ctypes.WinDLL("ntdll")
        ntdll.NtQuerySystemInformation.argtypes = [
            wintypes.ULONG,
            ctypes.c_void_p,
            wintypes.ULONG,
            ctypes.POINTER(wintypes.ULONG),
        ]
        ntdll.NtQuerySystemInformation.restype = ctypes.c_long
        status = ntdll.NtQuerySystemInformation(
            SYSTEM_CODE_INTEGRITY_INFORMATION,
            ctypes.byref(info),
            ctypes.sizeof(info),
            ctypes.byref(returned),
        )
        return status == 0 and bool(info.CodeIntegrityOptions & CODEINTEGRITY_OPTION_HVCI)
    except Exception as exc:
        log("hvci_active failed: %r" % exc)
        return False


def hvci_disable_pending() -> bool:
    """True quando o registro ja esta com HVCI Enabled=0 (esperando reinicio)."""
    if winreg is None:
        return False
    try:
        with winreg.OpenKey(winreg.HKEY_LOCAL_MACHINE, HVCI_REG_PATH) as key:
            value, _kind = winreg.QueryValueEx(key, "Enabled")
        return int(value) == 0
    except OSError:
        return False
    except Exception as exc:
        log("hvci_disable_pending failed: %r" % exc)
        return False


def fortnite_eac_blocking_map() -> bool:
    """True quando o Fortnite/EAC esta rodando e bloqueia o provider do KDU."""
    for name in (FORTNITE_GAME_EXE, "EasyAntiCheat_EOS.exe", "EasyAntiCheat.exe"):
        if process_running(name):
            return True
    return False


def fortnite_driver_failure_detail(max_length: int = 260) -> str:
    """Extrai a falha mais recente do log do KDU para mostrar na UI."""
    try:
        with open(FORTNITE_DRIVER_LOG, "r", encoding="utf-8", errors="replace") as handle:
            text = handle.read()
    except OSError:
        return ""
    entries = re.split(r"(?m)^\[\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\] ", text)
    if entries and entries[0] == "":
        entries = entries[1:]
    recent: list[str] = []
    for entry in reversed(entries):
        recent.append(entry)
        if entry.startswith("action=map"):
            break
    block = "\n".join(reversed(recent))
    for pattern in (
        r"Unable to load vulnerable driver[^\r\n]*",
        r"Driver device[^\r\n]*",
        r"Input file cannot be found[^\r\n]*",
        r"Unhandled exception[^\r\n]*",
        r"kdu failed: [^\r\n]*",
        r"kdu missing: [^\r\n]*",
        r"driver missing: [^\r\n]*",
        r"error: [^\r\n]*",
    ):
        matches = re.findall(pattern, block, flags=re.IGNORECASE)
        if matches:
            return " ".join(matches[-1].split())[:max_length]
    return ""


def process_running(name: str) -> bool:
    try:
        output = subprocess.run(
            ["tasklist", "/FI", f"IMAGENAME eq {name}", "/NH", "/FO", "CSV"],
            capture_output=True,
            text=True,
            timeout=10,
            creationflags=CREATE_NO_WINDOW,
        ).stdout
        return name.lower() in output.lower()
    except Exception as exc:
        log("process_running failed (%s): %r" % (name, exc))
        return False


def run_elevated_and_wait(exe: str, params: str, cwd: str, timeout: float = 180.0) -> int:
    """ShellExecuteExW('runas') + espera o processo elevado terminar e devolve o exit code."""

    class ShellExecuteInfoW(ctypes.Structure):
        _fields_ = [
            ("cbSize", wintypes.DWORD),
            ("fMask", wintypes.ULONG),
            ("hwnd", wintypes.HWND),
            ("lpVerb", wintypes.LPCWSTR),
            ("lpFile", wintypes.LPCWSTR),
            ("lpParameters", wintypes.LPCWSTR),
            ("lpDirectory", wintypes.LPCWSTR),
            ("nShow", ctypes.c_int),
            ("hInstApp", wintypes.HINSTANCE),
            ("lpIDList", ctypes.c_void_p),
            ("lpClass", wintypes.LPCWSTR),
            ("hkeyClass", wintypes.HKEY),
            ("dwHotKey", wintypes.DWORD),
            ("hIcon", wintypes.HANDLE),
            ("hProcess", wintypes.HANDLE),
        ]

    SEE_MASK_NOCLOSEPROCESS = 0x00000040
    SEE_MASK_NOASYNC = 0x00000100
    SEE_MASK_FLAG_NO_UI = 0x00000400
    shell32 = ctypes.WinDLL("shell32", use_last_error=True)
    shell32.ShellExecuteExW.argtypes = [ctypes.POINTER(ShellExecuteInfoW)]
    shell32.ShellExecuteExW.restype = wintypes.BOOL
    info = ShellExecuteInfoW()
    info.cbSize = ctypes.sizeof(info)
    info.fMask = SEE_MASK_NOCLOSEPROCESS | SEE_MASK_NOASYNC
    info.hwnd = None
    info.lpVerb = "runas"
    info.lpFile = exe
    info.lpParameters = params
    info.lpDirectory = cwd
    info.nShow = 0
    if not shell32.ShellExecuteExW(ctypes.byref(info)):
        code = ctypes.get_last_error()
        if code == 1223:
            raise RuntimeError(
                "Permissão de administrador necessária para carregar o driver. "
                "Aceite o UAC para continuar."
            )
        raise RuntimeError("Não foi possível iniciar a preparação do driver (erro %d)." % code)
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel32.WaitForSingleObject.argtypes = [wintypes.HANDLE, wintypes.DWORD]
    kernel32.WaitForSingleObject.restype = wintypes.DWORD
    kernel32.GetExitCodeProcess.argtypes = [wintypes.HANDLE, ctypes.POINTER(wintypes.DWORD)]
    kernel32.GetExitCodeProcess.restype = wintypes.BOOL
    kernel32.CloseHandle.argtypes = [wintypes.HANDLE]
    kernel32.CloseHandle.restype = wintypes.BOOL
    try:
        wait = kernel32.WaitForSingleObject(info.hProcess, int(timeout * 1000))
        exit_code = wintypes.DWORD(0)
        if not kernel32.GetExitCodeProcess(info.hProcess, ctypes.byref(exit_code)):
            exit_code.value = 1
        if wait == 0x00000102:  # WAIT_TIMEOUT
            raise RuntimeError("A preparação do driver demorou demais e foi cancelada.")
        return int(exit_code.value)
    finally:
        kernel32.CloseHandle(info.hProcess)


def log(message: str) -> None:
    try:
        os.makedirs(LOG_DIR, exist_ok=True)
        with open(LOG_PATH, "a", encoding="utf-8") as handle:
            handle.write("[%s] %s\n" % (time.strftime("%Y-%m-%d %H:%M:%S"), message))
    except Exception:
        pass


def ui_dir() -> str:
    base = getattr(sys, "_MEIPASS", None)
    if base:
        return os.path.join(base, "ui")
    return os.path.join(os.path.dirname(os.path.abspath(__file__)), "ui")


def current_executable() -> str:
    if getattr(sys, "frozen", False):
        return os.path.abspath(sys.executable)
    return os.path.abspath(__file__)


def register_protocol() -> None:
    if winreg is None or not getattr(sys, "frozen", False):
        return
    exe = current_executable()
    base = rf"Software\Classes\{PROTOCOL}"
    try:
        with winreg.CreateKey(winreg.HKEY_CURRENT_USER, base) as key:
            winreg.SetValueEx(key, "", 0, winreg.REG_SZ, "URL:CRISPY Launcher Protocol")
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
        for suffix in (r"\shell\open\command", r"\shell\open", r"\shell", r"\DefaultIcon", ""):
            winreg.DeleteKey(winreg.HKEY_CURRENT_USER, rf"Software\Classes\{PROTOCOL}{suffix}")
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


def machine_id() -> str:
    """Mesmo HWID que o Crispy.exe calcula (MachineGuid ou serial do volume C:)."""
    if winreg is not None:
        try:
            wow64 = getattr(winreg, "KEY_WOW64_64KEY", 0)
            with winreg.OpenKey(
                winreg.HKEY_LOCAL_MACHINE,
                r"SOFTWARE\Microsoft\Cryptography",
                0,
                winreg.KEY_READ | wow64,
            ) as key:
                value, _kind = winreg.QueryValueEx(key, "MachineGuid")
                if isinstance(value, str) and value.strip():
                    return value.strip()
        except Exception:
            pass
    try:
        serial = ctypes.c_uint32(0)
        max_component = ctypes.c_uint32(0)
        flags = ctypes.c_uint32(0)
        volume_name = ctypes.create_unicode_buffer(261)
        fs_name = ctypes.create_unicode_buffer(261)
        ok = ctypes.windll.kernel32.GetVolumeInformationW(
            "C:\\",
            volume_name,
            261,
            ctypes.byref(serial),
            ctypes.byref(max_component),
            ctypes.byref(flags),
            fs_name,
            261,
        )
        if ok:
            return "%08X" % serial.value
    except Exception:
        pass
    return "unknown"


def read_json(path: str) -> dict:
    try:
        with open(path, "r", encoding="utf-8") as handle:
            data = json.load(handle)
            return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def write_json(path: str, data: dict) -> None:
    try:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as handle:
            json.dump(data, handle)
    except Exception as exc:
        log("write_json failed (%s): %r" % (path, exc))


def open_url_with_redirects(
    request: urllib.request.Request, timeout: float, max_redirects: int = 5
):
    """Abre a URL seguindo 301/302/303/307/308 preservando metodo e corpo (o dominio antigo
    redireciona os endpoints do painel com 307 para o dominio novo)."""
    current = request
    for _ in range(max_redirects + 1):
        try:
            return urllib.request.urlopen(current, timeout=timeout)
        except urllib.error.HTTPError as exc:
            if exc.code not in (301, 302, 303, 307, 308):
                raise
            location = exc.headers.get("Location") if exc.headers else None
            try:
                exc.close()
            except Exception:
                pass
            if not location:
                raise
            next_url = urllib.parse.urljoin(current.full_url, location)
            has_body = current.data is not None
            headers = {
                key: value
                for key, value in current.header_items()
                if key.lower() not in ("host", "content-length")
            }
            current = urllib.request.Request(
                next_url,
                data=current.data if has_body else None,
                headers=headers,
                method=(current.get_method() if has_body else "GET"),
            )
    raise RuntimeError("Muitos redirecionamentos ao acessar o servidor.")


def post_json(url: str, payload: dict) -> dict:
    data = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        url,
        data=data,
        method="POST",
        headers={"Content-Type": "application/json", "Accept": "application/json"},
    )
    try:
        with open_url_with_redirects(request, 25) as response:
            body = response.read().decode("utf-8", "replace")
            parsed = json.loads(body)
            return parsed if isinstance(parsed, dict) else {"ok": False, "message": "Resposta inválida."}
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", "replace")
        try:
            parsed = json.loads(body)
            if not isinstance(parsed, dict):
                parsed = {}
        except Exception:
            parsed = {}
        parsed.setdefault("ok", False)
        parsed.setdefault("status", exc.code)
        parsed.setdefault("message", f"Erro HTTP {exc.code}.")
        return parsed
    except Exception as exc:
        log("post_json error (%s): %r" % (url, exc))
        return {"ok": False, "status": 0, "message": "Não foi possível falar com o servidor do Crispy."}


def get_json(url: str, timeout: int = 15) -> dict:
    request = urllib.request.Request(
        url,
        headers={"Accept": "application/json", "User-Agent": f"CrispyLauncher/{APP_VERSION}"},
    )
    try:
        with open_url_with_redirects(request, 10, timeout=timeout) as response:
            body = response.read().decode("utf-8", "replace")
            parsed = json.loads(body)
            return parsed if isinstance(parsed, dict) else {"ok": False, "message": "Resposta inválida."}
    except Exception as exc:
        log("get_json error (%s): %r" % (url, exc))
        return {"ok": False, "status": 0, "message": "Não foi possível falar com o servidor do Crispy."}


def download_file(url: str, destination: str, expected_sha: str | None, on_progress) -> None:
    os.makedirs(os.path.dirname(destination), exist_ok=True)
    partial_path = destination + ".part"
    request = urllib.request.Request(url, headers={"User-Agent": f"CrispyLauncher/{APP_VERSION}"})
    with open_url_with_redirects(request, 60) as response:
        total = int(response.headers.get("Content-Length") or 0)
        digest = hashlib.sha256()
        done = 0
        last_report = 0.0
        with open(partial_path, "wb") as handle:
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
            os.remove(partial_path)
        except OSError:
            pass
        raise RuntimeError("Arquivo baixado não confere com o hash esperado.")
    os.replace(partial_path, destination)


def find_r6_exe(root: str) -> str | None:
    for dirpath, _dirnames, filenames in os.walk(root):
        for filename in filenames:
            if filename.lower() == "rcsr6.exe":
                return os.path.join(dirpath, filename)
    return None


# Licença lifetime (sem data de expiração) ainda envia uma data sentinela: o bypass novo
# exige --expires-at e recusa iniciar sem ele.
BYPASS_LIFETIME_EXPIRY = "9999-12-31T23:59:59Z"


def run_bypass_elevated(
    bypass_exe: str, game_dir: str, license_expires: str | None = None
) -> None:
    params = f'--game-dir "{game_dir}"'
    expires = (
        str(license_expires).strip().replace('"', "") if license_expires else BYPASS_LIFETIME_EXPIRY
    )
    if expires:
        params += f' --expires-at "{expires}"'
    shell32 = ctypes.windll.shell32
    shell32.ShellExecuteW.restype = ctypes.c_ssize_t
    code = shell32.ShellExecuteW(None, "runas", bypass_exe, params, game_dir, 0)
    if not code or code <= 32:
        raise RuntimeError(
            "Permissão de administrador necessária para iniciar o R6. Aceite o UAC para continuar."
        )
    log("bypass launched elevated (code=%s)" % code)


def run_elevated_detached(
    exe: str, params: str, cwd: str, label: str = "o BloodStrikePro"
) -> None:
    """ShellExecuteW('runas') sem esperar o processo terminar (o cheat fica aguardando o jogo)."""
    shell32 = ctypes.windll.shell32
    shell32.ShellExecuteW.restype = ctypes.c_ssize_t
    code = shell32.ShellExecuteW(None, "runas", exe, params, cwd, 1)
    if not code or code <= 32:
        raise RuntimeError(
            "Permissão de administrador necessária para abrir %s. "
            "Aceite o UAC para continuar." % label
        )
    log("%s launched elevated (code=%s)" % (os.path.basename(exe), code))


class _UiHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):  # noqa: A002 - assinatura da stdlib
        return

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


class LauncherBridge:
    def __init__(self, site: str, pending_ticket: str | None = None) -> None:
        self.site = site
        self.pending_ticket = pending_ticket
        self._window = None
        self.token: str | None = None
        self.user: str | None = None
        self.product: str | None = None
        self.license_expires: str | None = None
        self.unlocked_game: str | None = None
        self.ticket_manifest: dict | None = None
        self.ticket_user: str | None = None
        self.ticket_expires: str | None = None
        self.injecting = False
        self._maximized = False
        self._lock = threading.Lock()

    # ---------- sessao ----------

    def _outdated_payload(self, result: dict | None = None) -> dict:
        result = result or {}
        return {
            "ok": False,
            "launcherOutdated": True,
            "launcherVersion": APP_VERSION,
            "message": result.get("message")
            or "Seu CrispyLauncher está desatualizado. Baixe a versão nova para continuar usando os cheats.",
            "minVersion": result.get("minVersion"),
            "currentVersion": result.get("currentVersion") or result.get("version"),
            "downloadUrl": result.get("downloadUrl") or "/api/public/launcher-download",
            "siteUrl": result.get("siteUrl") or "/",
        }

    def _check_launcher_version(self) -> dict | None:
        result = get_json(
            f"{self.site}/api/public/launcher/version?version={urllib.parse.quote(APP_VERSION)}"
        )
        if result.get("ok") and result.get("updateRequired"):
            return self._outdated_payload(result)
        if result.get("launcherOutdated"):
            return self._outdated_payload(result)
        return None

    def _account_payload(self) -> dict:
        return {
            "user": self.user,
            "product": self.product,
            "licenseExpiresAt": self.license_expires,
            "unlockedGame": self.unlocked_game,
        }

    def _save_session(self) -> None:
        if not self.token:
            return
        write_json(
            SESSION_PATH,
            {
                "token": self.token,
                "user": self.user,
                "product": self.product,
                "licenseExpiresAt": self.license_expires,
                "unlockedGame": self.unlocked_game,
            },
        )

    def _clear_session(self) -> None:
        self.token = None
        self.user = None
        self.product = None
        self.license_expires = None
        self.unlocked_game = None
        self.ticket_manifest = None
        self.ticket_user = None
        self.ticket_expires = None
        try:
            if os.path.exists(SESSION_PATH):
                os.remove(SESSION_PATH)
        except OSError:
            pass

    def _set_token_account(self, result: dict) -> None:
        self.token = result.get("token")
        self.user = result.get("user")
        self.product = result.get("product")
        self.license_expires = result.get("licenseExpiresAt")
        unlocked = result.get("unlockedGame")
        if not unlocked:
            unlocked = "r6" if self.product == "r6" else "cs2"
        self.unlocked_game = unlocked
        self._save_session()

    def _authorize_ticket(self, ticket: str) -> dict | None:
        result = post_json(
            f"{self.site}/api/public/launcher/authorize",
            {"ticket": ticket, "launcherVersion": APP_VERSION},
        )
        if not result.get("ok"):
            return result
        manifest = result.get("manifest") or {}
        self.ticket_manifest = manifest if isinstance(manifest, dict) else None
        self.ticket_user = result.get("user")
        self.ticket_expires = result.get("expiresAt")
        self.user = self.ticket_user
        self.product = "r6"
        self.license_expires = self.ticket_expires
        self.unlocked_game = "r6"
        self.token = None
        log("ticket authorized user=%s" % self.ticket_user)
        return result

    def boot(self) -> dict:
        info = {"site": self.site, "version": APP_VERSION}
        outdated = self._check_launcher_version()
        if outdated:
            log("boot blocked: launcher outdated version=%s" % APP_VERSION)
            return {**info, **outdated}
        if self.pending_ticket:
            ticket = self.pending_ticket
            self.pending_ticket = None
            result = self._authorize_ticket(ticket)
            if result and result.get("launcherOutdated"):
                return {**info, **self._outdated_payload(result)}
            if result and result.get("ok"):
                return {**info, "ok": True, "account": self._account_payload()}
            message = (result or {}).get("message") or "Ticket inválido ou expirado."
            return {**info, "ok": False, "message": message}

        saved = read_json(SESSION_PATH)
        token = saved.get("token")
        if isinstance(token, str) and token:
            result = post_json(
                f"{self.site}/api/public/panel/account",
                {"token": token, "launcherVersion": APP_VERSION},
            )
            if result.get("launcherOutdated"):
                return {**info, **self._outdated_payload(result)}
            if result.get("ok"):
                self.token = token
                self.user = result.get("user")
                self.product = result.get("product")
                self.license_expires = result.get("licenseExpiresAt")
                self.unlocked_game = result.get("unlockedGame") or (
                    "r6" if self.product == "r6" else "cs2"
                )
                return {**info, "ok": True, "account": self._account_payload()}
            status = result.get("status")
            message = None
            if status in (401, 403):
                self._clear_session()
                message = result.get("message") or "Sessão expirada. Entre novamente."
            return {**info, "ok": False, "message": message}
        return {**info, "ok": False}

    def login(self, username: str, password: str) -> dict:
        username = (username or "").strip()
        password = password or ""
        if not username or not password:
            return {"ok": False, "message": "Informe usuário e senha."}
        self._clear_session()
        result = post_json(
            f"{self.site}/api/public/panel/login",
            {"username": username, "password": password, "launcherVersion": APP_VERSION},
        )
        if result.get("launcherOutdated"):
            return self._outdated_payload(result)
        if not result.get("ok"):
            return {"ok": False, "message": result.get("message") or "Usuário ou senha inválidos."}
        self._set_token_account(result)
        return {"ok": True, "account": self._account_payload()}

    def logout(self) -> dict:
        self._clear_session()
        return {"ok": True}

    def check_game(self, game: str) -> dict:
        game = (game or "").strip().lower()
        if self.token:
            result = post_json(
                f"{self.site}/api/public/panel/check",
                {"token": self.token, "game": game, "launcherVersion": APP_VERSION},
            )
            if result.get("launcherOutdated"):
                return self._outdated_payload(result)
            if result.get("ok"):
                if "licenseExpiresAt" in result:
                    self.license_expires = result.get("licenseExpiresAt")
                return result
            status = result.get("status")
            message = result.get("message") or "Não foi possível verificar a key."
            if status in (401, 403):
                self._clear_session()
                return {"ok": False, "sessionExpired": True, "message": message}
            return {"ok": False, "message": message}
        if self.ticket_manifest is not None:
            allowed = game == "r6"
            return {
                "ok": True,
                "allowed": allowed,
                "game": game,
                "user": self.user,
                "product": "r6",
                "licenseExpiresAt": self.license_expires,
                **(
                    {}
                    if allowed
                    else {"message": "Bloqueado: sua conta não tem key ativa para este jogo."}
                ),
            }
        return {"ok": False, "sessionExpired": True, "message": "Sessão expirada. Entre novamente."}

    # ---------- inject ----------

    def _emit(self, **payload) -> None:
        if self._window is None:
            return
        try:
            script = "window.CrispyUI && window.CrispyUI.onInjectEvent(%s);" % json.dumps(payload)
            self._window.evaluate_js(script)
        except Exception as exc:
            log("emit failed: %r" % exc)

    def _emit_progress(self, label: str, fraction: float) -> None:
        self._emit(type="progress", label=label, fraction=max(0.0, min(1.0, fraction)))

    def inject(self, game: str, variant: str | None = None) -> dict:
        game = (game or "").strip().lower()
        cheat = (variant or "").strip().lower() or None
        if game not in GAME_PRODUCTS:
            return {"ok": False, "message": "Este jogo ainda não tem injeção disponível."}
        if game == "cs2":
            if cheat not in (None, "crispy", "deadstar"):
                return {"ok": False, "message": "Opção de cheat inválida para o CS2."}
            cheat = cheat or "crispy"
        else:
            cheat = None
        if not self.token and self.ticket_manifest is None:
            return {"ok": False, "sessionExpired": True, "message": "Sessão expirada. Entre novamente."}
        if self.unlocked_game != "all" and GAME_PRODUCTS[game] != self.product:
            return {
                "ok": False,
                "message": "Bloqueado: sua conta não tem key ativa para este jogo.",
            }
        with self._lock:
            if self.injecting:
                return {"ok": False, "message": "Uma injeção já está em andamento."}
            self.injecting = True
        threading.Thread(target=self._inject_worker, args=(game, cheat), daemon=True).start()
        return {"ok": True}

    def _fetch_manifest(self, game: str) -> dict:
        if game == "r6" and self.ticket_manifest is not None:
            return self.ticket_manifest
        result = post_json(
            f"{self.site}/api/public/panel/manifest",
            {"token": self.token, "game": game, "launcherVersion": APP_VERSION},
        )
        if result.get("launcherOutdated"):
            error = RuntimeError(
                result.get("message") or "Seu CrispyLauncher está desatualizado."
            )
            error.launcher_outdated = True  # type: ignore[attr-defined]
            error.outdated = self._outdated_payload(result)  # type: ignore[attr-defined]
            raise error
        if not result.get("ok"):
            message = result.get("message") or "Não foi possível validar sua key."
            error = RuntimeError(message)
            status = result.get("status")
            if status in (401, 403):
                error.session_expired = status == 401  # type: ignore[attr-defined]
            raise error
        manifest = result.get("manifest")
        if not isinstance(manifest, dict):
            raise RuntimeError("O servidor não retornou o manifesto de download.")
        return manifest

    def _inject_worker(self, game: str, variant: str | None = None) -> None:
        try:
            self._emit_progress("Verificando licença no site...", 0.02)
            manifest = self._fetch_manifest(game)
            if game == "cs2":
                self._inject_cs2(manifest, variant)
            elif game == "r6":
                self._inject_r6(manifest)
            elif game == "bloodstrike":
                self._inject_bloodstrike(manifest)
            elif game == "valorant":
                self._inject_valorant(manifest)
            else:
                self._inject_fortnite(manifest)
        except Exception as error:  # noqa: BLE001 - reportado para a UI
            log("inject failed game=%s: %r" % (game, error))
            session_expired = bool(getattr(error, "session_expired", False))
            launcher_outdated = bool(getattr(error, "launcher_outdated", False))
            if session_expired:
                self._clear_session()
            payload = {
                "type": "error",
                "message": str(error),
                "sessionExpired": session_expired,
            }
            if launcher_outdated:
                payload["launcherOutdated"] = True
                payload["update"] = getattr(error, "outdated", None)
            self._emit(**payload)
        finally:
            with self._lock:
                self.injecting = False

    def _manifest_changed_check(self, expected_sha: str | None, path: str) -> bool:
        if not os.path.exists(path):
            return False
        if not expected_sha:
            return True
        try:
            return sha256_file(path).lower() == expected_sha.lower()
        except OSError:
            return False

    def _request_cs2_session_token(self) -> str:
        if not self.token:
            error = RuntimeError("Sessão expirada. Entre novamente.")
            error.session_expired = True  # type: ignore[attr-defined]
            raise error
        result = post_json(
            f"{self.site}/api/public/panel/session",
            {"token": self.token, "hwid": machine_id(), "launcherVersion": APP_VERSION},
        )
        if result.get("launcherOutdated"):
            error = RuntimeError(
                result.get("message") or "Seu CrispyLauncher está desatualizado."
            )
            error.launcher_outdated = True  # type: ignore[attr-defined]
            error.outdated = self._outdated_payload(result)  # type: ignore[attr-defined]
            raise error
        if not result.get("ok"):
            message = result.get("message") or "Não foi possível autorizar a injeção do CS2."
            error = RuntimeError(message)
            if result.get("status") == 401:
                error.session_expired = True  # type: ignore[attr-defined]
            raise error
        session_token = (result.get("token") or "").strip()
        if not session_token:
            raise RuntimeError("O servidor não devolveu o token de injeção do CS2.")
        return session_token

    def _download_deadstar_artifact(
        self, url: str | None, expected: str | None, destination: str, label: str, base: float
    ) -> None:
        if not url:
            raise RuntimeError("O servidor não retornou o download de %s." % label)
        if self._manifest_changed_check(expected, destination):
            log("deadstar %s up to date" % label)
            return
        self._emit_progress("Baixando %s..." % label, base)
        download_file(
            url,
            destination,
            expected,
            lambda done, total: self._emit_progress(
                "Baixando %s..." % label,
                base + 0.2 * ((done / total) if total else 0.0),
            ),
        )
        log("deadstar %s downloaded" % label)

    def _deadstar_system_ready(self) -> bool:
        try:
            hosts_path = os.path.join(
                os.environ.get("SystemRoot", r"C:\Windows"), "System32", "drivers", "etc", "hosts"
            )
            hosts = open(hosts_path, "r", encoding="utf-8", errors="ignore").read()
            if "deadstar.club" not in hosts:
                return False
        except OSError:
            return False
        try:
            result = subprocess.run(
                ["certutil.exe", "-store", "Root", DEADSTAR_CA_SHA1],
                capture_output=True,
                text=True,
                timeout=30,
            )
            return result.returncode == 0
        except Exception:
            return False

    def _port_443_open(self) -> bool:
        import socket

        try:
            with socket.create_connection(("127.0.0.1", 443), timeout=0.6):
                return True
        except OSError:
            return False

    def _deadstar_server_running(self) -> bool:
        import http.client
        import ssl

        try:
            context = ssl._create_unverified_context()
            conn = http.client.HTTPSConnection("127.0.0.1", 443, timeout=1.5, context=context)
            conn.request("GET", "/api/loader/verify", headers={"Host": "deadstar.club"})
            response = conn.getresponse()
            body = response.read(200)
            conn.close()
            return response.status == 200 and b'"ok":true' in body
        except Exception:
            return False

    def _inject_cs2_crispy(self, manifest: dict) -> None:
        url = manifest.get("cheatUrl")
        if not url:
            raise RuntimeError("O servidor não retornou o download do Crispy (CS2).")
        expected = (manifest.get("cheatSha256") or "").strip().lower() or None
        os.makedirs(CS2_DIR, exist_ok=True)
        if not self._manifest_changed_check(expected, CS2_EXE):
            self._emit_progress("Baixando Crispy...", 0.1)
            download_file(
                url,
                CS2_EXE,
                expected,
                lambda done, total: self._emit_progress(
                    "Baixando Crispy...",
                    0.1 + 0.75 * ((done / total) if total else 0.0),
                ),
            )
            log("cs2 crispy cheat downloaded")
        else:
            log("cs2 crispy cheat up to date")
        self._emit_progress("Autorizando injeção...", 0.9)
        session_token = self._request_cs2_session_token()
        self._emit_progress("Injetando no CS2...", 0.96)
        env = os.environ.copy()
        env["CRISPY_SESSION_TOKEN"] = session_token
        flags = CREATE_NEW_PROCESS_GROUP | DETACHED_PROCESS
        subprocess.Popen([CS2_EXE], cwd=CS2_DIR, env=env, close_fds=True, creationflags=flags)
        log("cs2 crispy launched with launcher session token")
        self._emit_progress("Pronto!", 1.0)
        self._emit(type="done", message="Crispy injetado no CS2. Bom jogo!")

    def _inject_cs2_deadstar(self, manifest: dict) -> None:
        os.makedirs(os.path.join(CS2_DIR, "downloads"), exist_ok=True)
        self._download_deadstar_artifact(
            manifest.get("deadstarLoaderUrl"),
            (manifest.get("deadstarLoaderSha256") or "").strip().lower() or None,
            CS2_LOADER_EXE,
            "Deadstar",
            0.05,
        )
        self._download_deadstar_artifact(
            manifest.get("deadstarInjectorUrl"),
            (manifest.get("deadstarInjectorSha256") or "").strip().lower() or None,
            CS2_INJECTOR_EXE,
            "injetor",
            0.3,
        )
        self._download_deadstar_artifact(
            manifest.get("deadstarDllUrl"),
            (manifest.get("deadstarDllSha256") or "").strip().lower() or None,
            CS2_DLL,
            "DLL do Deadstar",
            0.55,
        )
        ensure_deadstar_certs(CS2_DIR)
        if not self._deadstar_system_ready():
            self._emit_progress("Preparando o CS2 (aceite o UAC)...", 0.78)
            prepare_deadstar_system(CS2_DIR)
            log("deadstar hosts/cert prepared")
        else:
            log("deadstar hosts/cert already ready")
        if not self._deadstar_server_running():
            self._emit_progress("Iniciando servidor local do Deadstar...", 0.86)
            flags = CREATE_NEW_PROCESS_GROUP | DETACHED_PROCESS
            subprocess.Popen(
                [sys.executable, "--deadstar-server", CS2_DIR],
                cwd=CS2_DIR,
                close_fds=True,
                creationflags=flags,
            )
            deadline = time.time() + 12.0
            while time.time() < deadline and not self._deadstar_server_running():
                time.sleep(0.25)
            if not self._deadstar_server_running():
                if self._port_443_open():
                    raise RuntimeError(
                        "A porta 443 está ocupada por outro programa. Feche o servidor que está usando essa porta e clique em Injetar de novo."
                    )
                raise RuntimeError(
                    "O servidor local do Deadstar não subiu. Tente novamente ou abra o jogo manualmente pelo pacote do Deadstar."
                )
            log("deadstar local server started")
        else:
            log("deadstar local server already running")
        self._emit_progress("Abrindo o Deadstar...", 0.95)
        flags = CREATE_NEW_PROCESS_GROUP | DETACHED_PROCESS
        subprocess.Popen(
            [CS2_LOADER_EXE], cwd=CS2_DIR, close_fds=True, creationflags=flags
        )
        log("deadstar loader launched")
        self._emit_progress("Pronto!", 1.0)
        self._emit(
            type="done",
            message="Deadstar aberto. Faça login com qualquer key, clique em JOGAR e depois em LAUNCH no injetor.",
        )

    def _inject_cs2(self, manifest: dict, variant: str | None = None) -> None:
        if manifest.get("product") != "cs2" and "cheatUrl" not in manifest:
            raise RuntimeError("O servidor retornou um manifesto inválido para o CS2.")
        if (variant or "").strip().lower() == "deadstar":
            self._inject_cs2_deadstar(manifest)
        else:
            self._inject_cs2_crispy(manifest)

    def _inject_bloodstrike(self, manifest: dict) -> None:
        if manifest.get("product") != "bloodstrike":
            raise RuntimeError("O servidor retornou um manifesto inválido para o BloodStrike.")
        url = manifest.get("cheatUrl")
        if not url:
            raise RuntimeError("O servidor não retornou o download do BloodStrikePro.")
        expected = (manifest.get("cheatSha256") or "").strip().lower() or None
        os.makedirs(BLOODSTRIKE_DIR, exist_ok=True)
        if not self._manifest_changed_check(expected, BLOODSTRIKE_EXE):
            self._emit_progress("Baixando BloodStrikePro...", 0.1)
            download_file(
                url,
                BLOODSTRIKE_EXE,
                expected,
                lambda done, total: self._emit_progress(
                    "Baixando BloodStrikePro...",
                    0.1 + 0.8 * ((done / total) if total else 0.0),
                ),
            )
            log("bloodstrike pro downloaded")
        else:
            log("bloodstrike pro up to date")
        self._emit_progress("Abrindo BloodStrikePro como administrador...", 0.95)
        run_elevated_detached(BLOODSTRIKE_EXE, "", BLOODSTRIKE_DIR)
        self._emit_progress("Aguardando o BloodStrike...", 1.0)
        self._emit(
            type="done",
            message=(
                "BloodStrikePro aberto como administrador. Ele está aguardando o jogo — "
                "abra o BloodStrike e aguarde a injeção automática."
            ),
        )

    def _inject_valorant(self, manifest: dict) -> None:
        if manifest.get("product") != "valorant":
            raise RuntimeError("O servidor retornou um manifesto inválido para o Valorant.")
        url = manifest.get("cheatUrl")
        if not url:
            raise RuntimeError("O servidor não retornou o download do Valorant.")
        expected = (manifest.get("cheatSha256") or "").strip().lower() or None
        os.makedirs(VALORANT_DIR, exist_ok=True)
        if not self._manifest_changed_check(expected, VALORANT_EXE):
            self._emit_progress("Baixando Valorant...", 0.1)
            download_file(
                url,
                VALORANT_EXE,
                expected,
                lambda done, total: self._emit_progress(
                    "Baixando Valorant...",
                    0.1 + 0.8 * ((done / total) if total else 0.0),
                ),
            )
            log("valorant cheat downloaded")
        else:
            log("valorant cheat up to date")
        self._emit_progress("Abrindo Valorant como administrador...", 0.95)
        run_elevated_detached(VALORANT_EXE, "", VALORANT_DIR, "o Valorant")
        self._emit_progress("Aguardando o Valorant...", 1.0)
        self._emit(
            type="done",
            message=(
                "Valorant aberto como administrador com a key já preenchida. "
                "Clique em entender para abrir o menu."
            ),
        )

    def _ensure_r6_bypass(self, manifest: dict) -> str:
        os.makedirs(R6_BIN_DIR, exist_ok=True)
        expected = (manifest.get("bypassSha256") or "").strip().lower() or None
        if not self._manifest_changed_check(expected, R6_BYPASS_EXE):
            url = manifest.get("bypassUrl")
            if not url:
                raise RuntimeError("O servidor não retornou o bypass do R6.")
            self._emit_progress("Baixando componente de bypass...", 0.05)
            download_file(
                url,
                R6_BYPASS_EXE,
                expected,
                lambda done, total: self._emit_progress(
                    "Baixando componente de bypass...",
                    0.05 + 0.1 * ((done / total) if total else 0.0),
                ),
            )
            log("r6 bypass downloaded")
        else:
            log("r6 bypass up to date")
        return R6_BYPASS_EXE

    def _ensure_r6_package(self, manifest: dict) -> str:
        state = read_json(R6_STATE_PATH)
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
            log("r6 package up to date")
            return os.path.dirname(installed_exe)

        expected = (manifest.get("packageSha256") or "").strip().lower() or None
        need_download = not self._manifest_changed_check(expected, R6_PACKAGE_ZIP)
        if need_download:
            url = manifest.get("packageUrl")
            if not url:
                raise RuntimeError("O servidor não retornou o pacote do R6.")
            self._emit_progress("Baixando pacote do R6 (pode levar alguns minutos)...", 0.16)
            download_file(
                url,
                R6_PACKAGE_ZIP,
                expected,
                lambda done, total: self._emit_progress(
                    "Baixando pacote do R6 (pode levar alguns minutos)...",
                    0.16 + 0.68 * ((done / total) if total else 0.0),
                ),
            )
            log("r6 package downloaded")

        self._emit_progress("Extraindo pacote do R6...", 0.86)
        staging = R6_GAME_DIR + ".new"
        if os.path.isdir(staging):
            shutil.rmtree(staging, ignore_errors=True)
        os.makedirs(staging, exist_ok=True)
        with zipfile.ZipFile(R6_PACKAGE_ZIP, "r") as archive:
            archive.extractall(staging)
        exe_path = find_r6_exe(staging)
        if not exe_path:
            raise RuntimeError("O pacote baixado não contém o RCSR6.exe.")
        if os.path.isdir(R6_GAME_DIR):
            shutil.rmtree(R6_GAME_DIR, ignore_errors=True)
        os.replace(staging, R6_GAME_DIR)
        exe_path = find_r6_exe(R6_GAME_DIR)
        if not exe_path:
            raise RuntimeError("Falha ao preparar o pacote do R6.")
        state["packageKey"] = package_key
        state["gameExe"] = exe_path
        write_json(R6_STATE_PATH, state)
        log("r6 package installed at %s" % exe_path)
        return os.path.dirname(exe_path)

    def _inject_r6(self, manifest: dict) -> None:
        if manifest.get("product") not in (None, "r6"):
            raise RuntimeError("O servidor retornou um jogo que não é o R6 para esta conta.")
        if not manifest.get("packageUrl") or not manifest.get("bypassUrl"):
            raise RuntimeError("O servidor não retornou o manifesto de download do R6.")
        bypass_exe = self._ensure_r6_bypass(manifest)
        game_dir = self._ensure_r6_package(manifest)
        self._emit_progress("Iniciando bypass e R6...", 0.94)
        run_bypass_elevated(bypass_exe, game_dir, self.license_expires)
        self._emit_progress("Pronto!", 1.0)
        self._emit(type="done", message="R6 iniciado. Bom jogo!")

    # ---------- fortnite ----------

    def _ensure_fortnite_file(
        self,
        manifest: dict,
        url_key: str,
        sha_key: str,
        path: str,
        start: float,
        end: float,
        label: str,
    ) -> None:
        url = manifest.get(url_key)
        if not isinstance(url, str) or not url:
            raise RuntimeError("O servidor não retornou o arquivo %s do Fortnite." % os.path.basename(path))
        expected = (manifest.get(sha_key) or "").strip().lower() or None
        if self._manifest_changed_check(expected, path):
            log("fortnite file up to date: %s" % os.path.basename(path))
            return
        self._emit_progress(label, start)

        def on_progress(done: int, total: int) -> None:
            fraction = (done / total) if total else 0.0
            self._emit_progress(label, start + (end - start) * max(0.0, min(1.0, fraction)))

        download_file(url, path, expected, on_progress)
        log("fortnite file downloaded: %s" % os.path.basename(path))

    def _ensure_fortnite_files(self, manifest: dict) -> None:
        os.makedirs(FORTNITE_DIR, exist_ok=True)
        with open(FORTNITE_SCRIPT, "w", encoding="ascii", newline="\r\n") as handle:
            handle.write(FORTNITE_DRIVER_SCRIPT)
        self._ensure_fortnite_file(
            manifest, "driverUrl", "driverSha256", FORTNITE_DRIVER, 0.04, 0.05,
            "Baixando driver do Fortnite...",
        )
        self._ensure_fortnite_file(
            manifest, "kduUrl", "kduSha256", FORTNITE_KDU, 0.05, 0.06,
            "Baixando mapper KDU...",
        )
        self._ensure_fortnite_file(
            manifest, "kduDllUrl", "kduDllSha256", FORTNITE_KDU_DLL, 0.06, 0.07,
            "Baixando banco de drivers do KDU...",
        )
        self._ensure_fortnite_file(
            manifest, "dllUrl", "dllSha256", FORTNITE_DLL, 0.07, 0.36,
            "Baixando cheat do Fortnite...",
        )
        self._ensure_fortnite_file(
            manifest, "offsetsUrl", "offsetsSha256", FORTNITE_OFFSETS, 0.36, 0.37,
            "Baixando offsets do Fortnite...",
        )
        self._ensure_fortnite_file(
            manifest, "loaderUrl", "loaderSha256", FORTNITE_LOADER, 0.37, 0.42,
            "Baixando loader do Fortnite...",
        )
        self._ensure_fortnite_file(
            manifest, "hostUrl", "hostSha256", FORTNITE_HOST, 0.42, 0.47,
            "Baixando host do overlay...",
        )

    def _run_fortnite_driver_script(self, action: str) -> int:
        if action == "map":
            params = (
                f'-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "{FORTNITE_SCRIPT}"'
                f' -Action map -Kdu "{FORTNITE_KDU}" -Driver "{FORTNITE_DRIVER}"'
                f' -Provider "{FORTNITE_KDU_PROVIDER}" -Log "{FORTNITE_DRIVER_LOG}"'
            )
        else:
            params = (
                f'-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "{FORTNITE_SCRIPT}"'
                f' -Action disable-hvci -Log "{FORTNITE_DRIVER_LOG}"'
            )
        return run_elevated_and_wait("powershell.exe", params, FORTNITE_DIR)

    def _prepare_fortnite_driver(self) -> None:
        if fortnite_driver_loaded():
            log("fortnite driver already loaded")
            return
        if hvci_active():
            if hvci_disable_pending():
                raise RuntimeError(
                    "O Isolamento do núcleo (HVCI) já está marcado para desligar. "
                    "Reinicie o computador e clique em Injetar novamente."
                )
            self._emit_progress("Desativando Isolamento do núcleo (HVCI)...", 0.52)
            code = self._run_fortnite_driver_script("disable-hvci")
            log("fortnite disable-hvci exit=%s" % code)
            if code == 0:
                raise RuntimeError(
                    "Isolamento do núcleo (HVCI) desativado. Reinicie o computador e clique em "
                    "Injetar novamente para mapear o driver do Fortnite."
                )
            if code == 8:
                raise RuntimeError(
                    "O Isolamento do núcleo está travado por política (Locked=1) e não pode "
                    "ser desativado pelo launcher. Log: %s" % FORTNITE_DRIVER_LOG
                )
            raise RuntimeError(
                "Não foi possível desativar o Isolamento do núcleo (código %s). "
                "Log: %s" % (code, FORTNITE_DRIVER_LOG)
            )
        self._emit_progress("Mapeando driver do Fortnite...", 0.62)
        code = self._run_fortnite_driver_script("map")
        log("fortnite driver map exit=%s" % code)
        if code == 0:
            deadline = time.time() + 5.0
            while time.time() < deadline:
                if fortnite_driver_loaded():
                    log("fortnite driver mapped")
                    return
                time.sleep(0.25)
        failure = fortnite_driver_failure_detail()
        if failure:
            raise RuntimeError(
                "Não foi possível carregar o driver do Fortnite: %s. Log: %s"
                % (failure, FORTNITE_DRIVER_LOG)
            )
        if code != 0:
            raise RuntimeError(
                "Não foi possível carregar o driver do Fortnite (código %s). "
                "Log: %s" % (code, FORTNITE_DRIVER_LOG)
            )
        raise RuntimeError(
            "O KDU terminou mas o device do driver do Fortnite não abriu. "
            "Feche o Fortnite e tente novamente. Log: %s" % FORTNITE_DRIVER_LOG
        )

    def _inject_fortnite(self, manifest: dict) -> None:
        if manifest.get("product") != "fortnite":
            raise RuntimeError("O servidor retornou um manifesto inválido para o Fortnite.")
        self._ensure_fortnite_files(manifest)
        if not fortnite_driver_loaded():
            if fortnite_eac_blocking_map() and not hvci_active():
                raise RuntimeError(
                    "O Fortnite/Easy Anti-Cheat está aberto e bloqueia o carregamento do driver. "
                    "Feche o Fortnite e clique em Injetar para carregar o driver; depois abra o "
                    "jogo e clique em Injetar novamente."
                )
            self._prepare_fortnite_driver()
            log("fortnite driver ready; waiting for game")
            self._emit_progress("Driver do Fortnite carregado.", 0.85)
            self._emit(
                type="done",
                message=(
                    "Driver do Fortnite carregado. Abra o Fortnite, entre no lobby e clique em "
                    "Injetar novamente para injetar o cheat."
                ),
            )
            return
        if not process_running(FORTNITE_GAME_EXE):
            raise RuntimeError("Abra o Fortnite e entre no lobby antes de clicar em Injetar.")
        self._emit_progress("Injetando cheat no Fortnite...", 0.9)
        try:
            subprocess.run(
                ["taskkill", "/F", "/IM", FORTNITE_HOST_NAME],
                capture_output=True,
                timeout=10,
                creationflags=CREATE_NO_WINDOW,
            )
        except Exception as exc:
            log("fortnite host cleanup failed: %r" % exc)
        try:
            completed = subprocess.run(
                [FORTNITE_LOADER, FORTNITE_DLL, FORTNITE_HOST],
                cwd=FORTNITE_DIR,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=30,
                creationflags=CREATE_NO_WINDOW,
            )
        except subprocess.TimeoutExpired as exc:
            raise RuntimeError("O loader do Fortnite demorou demais para responder.") from exc
        output = ((completed.stdout or "") + (completed.stderr or "")).strip()
        if output:
            log("fortnite loader output: %s" % output.replace("\n", " | ")[:600])
        if completed.returncode != 0:
            log("fortnite loader exit=%s" % completed.returncode)
            raise RuntimeError(
                "O loader do Fortnite falhou (código %s). Log: %s"
                % (completed.returncode, os.path.join(LOG_DIR, "launcher.log"))
            )
        log("fortnite cheat injected")
        self._emit_progress("Pronto!", 1.0)
        self._emit(
            type="done",
            message="Fortnite injetado. Insert abre/fecha o menu; Delete sai.",
        )

    # ---------- extras ----------

    def open_site(self, path: str = "/") -> dict:
        if not isinstance(path, str) or not path.startswith("/"):
            path = "/" + str(path)
        webbrowser.open(self.site + path)
        return {"ok": True}

    def download_update(self) -> dict:
        payload: dict = {"launcherVersion": APP_VERSION}
        if self.token:
            payload["token"] = self.token
        result = post_json(f"{self.site}/api/public/launcher/update", payload)
        url = result.get("url")
        if result.get("ok") and isinstance(url, str) and url.startswith("http"):
            webbrowser.open(url)
            return {
                "ok": True,
                "message": "Download do launcher atualizado iniciado no navegador.",
            }
        webbrowser.open(self.site + "/")
        return {
            "ok": False,
            "siteOpened": True,
            "message": result.get("message")
            or "Abra o site, entre na sua conta e baixe o launcher atualizado.",
        }

    def restore_deadstar(self) -> dict:
        try:
            restore_deadstar_system(CS2_DIR)
            log("deadstar hosts/cert restored")
            return {
                "ok": True,
                "message": "Hosts e certificado do Deadstar removidos. Servidor local encerrado.",
            }
        except Exception as exc:  # noqa: BLE001 - reportado para a UI
            log("restore deadstar failed: %r" % exc)
            return {"ok": False, "message": str(exc)}

    def window_minimize(self) -> dict:
        try:
            if self._window is not None:
                self._window.minimize()
        except Exception as exc:
            log("minimize failed: %r" % exc)
        return {"ok": True}

    def window_maximize(self) -> dict:
        try:
            if self._window is not None:
                if self._maximized:
                    self._window.restore()
                else:
                    self._window.maximize()
                self._maximized = not self._maximized
        except Exception as exc:
            log("maximize failed: %r" % exc)
        return {"ok": True}

    def window_close(self) -> dict:
        try:
            if self._window is not None:
                self._window.destroy()
        except Exception as exc:
            log("close failed: %r" % exc)
        return {"ok": True}


def start_ui_server(directory: str) -> tuple[ThreadingHTTPServer, int]:
    handler = partial(_UiHandler, directory=directory)
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server, port


def centered_geometry(width: int, height: int) -> tuple[int, int]:
    try:
        user32 = ctypes.windll.user32
        screen_w = user32.GetSystemMetrics(0)
        screen_h = user32.GetSystemMetrics(1)
        return max(0, (screen_w - width) // 2), max(0, (screen_h - height - 40) // 2)
    except Exception:
        return 0, 0


def main(argv: list[str]) -> int:
    if "--deadstar-server" in argv:
        index = argv.index("--deadstar-server")
        deadstar_dir = argv[index + 1] if index + 1 < len(argv) else CS2_DIR
        try:
            server = DeadstarServer(deadstar_dir)
            server.start()
            log("deadstar server process listening on 443 dir=%s" % deadstar_dir)
            while True:
                time.sleep(3600)
        except Exception as exc:  # noqa: BLE001 - processo auxiliar sem UI
            log("deadstar server failed: %r" % exc)
            return 1
    if "--unregister" in argv:
        unregister_protocol()
        return 0
    register_protocol()

    ticket, site = parse_launch_args(argv)
    directory = ui_dir()
    log("starting ui_dir=%s site=%s ticket=%s" % (directory, site, bool(ticket)))
    if not os.path.isdir(directory):
        log("ui directory missing: %s" % directory)
        return 1

    server, port = start_ui_server(directory)
    bridge = LauncherBridge(site=site, pending_ticket=ticket)
    width, height = 1440, 810
    x, y = centered_geometry(width, height)
    url = f"http://127.0.0.1:{port}/index.html"
    window = webview.create_window(
        APP_TITLE,
        url=url,
        js_api=bridge,
        width=width,
        height=height,
        x=x,
        y=y,
        min_size=(1024, 576),
        frameless=True,
        easy_drag=False,
        shadow=True,
        background_color="#05080f",
        text_select=False,
    )
    bridge._window = window

    def _fit_window_to_size():
        # O pywebview 6.2 dimensiona o Form antes de aplicar FormBorderStyle=None, encolhendo a
        # janela (1440x810 vira ~1424x771). Corrige para a area util ficar 16:9 sem distorcao.
        try:
            window.resize(width, height)
        except Exception as exc:  # noqa: BLE001 - ajuste cosmetico
            log("window resize failed: %r" % exc)

    window.events.loaded += _fit_window_to_size
    try:
        webview.start(gui="edgechromium", debug=False)
    finally:
        server.shutdown()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
