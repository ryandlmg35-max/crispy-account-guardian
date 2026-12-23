# language: Python 3.12, file: launcher/r6_bypass_service.py, target: Windows 10/11 x64
# RCSR6 KeyAuth bypass silencioso: servidor KeyAuth falso + patch IL de sigCheck em memoria.
# Executado elevado pelo CrispyR6.exe antes de abrir o RCSR6.exe.
#   CrispyR6Bypass.exe --game-dir "C:\...\Crispy\R6\game\macro"
#   CrispyR6Bypass.exe --cleanup
from __future__ import annotations

import ctypes
import ctypes.wintypes as wt
import datetime
import http.server
import json
import os
import re
import secrets
import shutil
import socketserver
import ssl
import subprocess
import sys
import threading
import time
import urllib.parse
import uuid

APP_NAME = "CrispyR6Bypass"
BASE_DIR = os.path.join(
    os.environ.get("LOCALAPPDATA", os.path.expanduser("~")), "Crispy", "R6"
)
BYPASS_DIR = os.path.join(BASE_DIR, "bypass")
LOG_DIR = os.path.join(BASE_DIR, "logs")
LOG = os.path.join(LOG_DIR, "bypass.log")
APPDATA_RCSR6 = os.path.join(os.environ.get("APPDATA", os.path.expanduser("~")), "RCSR6")
KEYS_DAT = os.path.join(APPDATA_RCSR6, "keys.dat")
KEYS_BACKUP = os.path.join(APPDATA_RCSR6, "keys.dat.crispy.bak")
ACCOUNT_DAT = os.path.join(APPDATA_RCSR6, "account.dat")
ACCOUNT_BACKUP = os.path.join(APPDATA_RCSR6, "account.dat.crispy.bak")
HOSTS = r"C:\Windows\System32\drivers\etc\hosts"
FAKE_IP = "203.0.113.10"
FAKE_HOSTS = ["keyauth.win", "api-worker.keyauth.win"]
OWNERID = "aVdOGiAmNl"
APPNAME = "Venom Rc"
VERSION = "1.4"
SIGCHECK_RVA = 0x3ACF70
SIGCHECK_CODE_OFF = 12  # fat header = 3 dwords; IL code starts here
SIGCHECK_PROLOGUE = bytes.fromhex("1b300300e01200004a00001128ee010006")
HOSTS_TAG = "CrispyR6-bypass"
LEGACY_HOSTS_TAG = "RCSR6-bypass"

CA_PEM = os.path.join(BYPASS_DIR, "ca.pem")
CA_KEY = os.path.join(BYPASS_DIR, "ca.key")
LEAF_PEM = os.path.join(BYPASS_DIR, "leaf.pem")
LEAF_KEY = os.path.join(BYPASS_DIR, "leaf.key")
FULLCHAIN = os.path.join(BYPASS_DIR, "fullchain.pem")

CONFIGS_DIR = os.path.join(APPDATA_RCSR6, "configs")
CRISPY_WINDOW_TITLE = "Crispy"
# Tema azul/preto do Crispy no menu do macro RCSR6 (preset "blue" do proprio app).
CRISPY_THEME_COLORS = {
    "preset": "blue",
    "v": {
        "primary": "#3b82f6",
        "bg-primary": "#080b12",
        "bg-secondary": "#0f1420",
        "text-primary": "#e8eef8",
        "text-secondary": "#97a3bb",
        "border": "#243049",
    },
    "a": {},
}
CRISPY_THEME_ACCENT = "#3b82f6"


def log(msg: str) -> None:
    line = "[%s] %s" % (time.strftime("%H:%M:%S"), msg)
    try:
        os.makedirs(LOG_DIR, exist_ok=True)
        with open(LOG, "a", encoding="utf-8") as handle:
            handle.write(line + "\n")
    except Exception:
        pass


def is_admin() -> bool:
    try:
        return bool(ctypes.windll.shell32.IsUserAnAdmin())
    except Exception:
        return False


def acquire_single_instance() -> bool:
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel32.CreateMutexW.restype = wt.HANDLE
    kernel32.CreateMutexW.argtypes = [ctypes.c_void_p, wt.BOOL, wt.LPCWSTR]
    handle = kernel32.CreateMutexW(None, False, "Global\\CrispyR6BypassMutex")
    if not handle:
        return True
    if ctypes.get_last_error() == 183:  # ERROR_ALREADY_EXISTS
        return False
    return True


# ---------------- certificados ----------------
def make_certs(force: bool = False) -> None:
    os.makedirs(BYPASS_DIR, exist_ok=True)
    if not force and all(os.path.exists(p) for p in (CA_PEM, CA_KEY, LEAF_PEM, LEAF_KEY, FULLCHAIN)):
        return
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import ExtendedKeyUsageOID, NameOID

    now = datetime.datetime.now(datetime.timezone.utc)
    ca_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    ca_name = x509.Name(
        [
            x509.NameAttribute(NameOID.COMMON_NAME, "Let's Encrypt Local Authority"),
            x509.NameAttribute(NameOID.ORGANIZATION_NAME, "Let's Encrypt"),
        ]
    )
    ca_cert = (
        x509.CertificateBuilder()
        .subject_name(ca_name)
        .issuer_name(ca_name)
        .public_key(ca_key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - datetime.timedelta(days=1))
        .not_valid_after(now + datetime.timedelta(days=3650))
        .add_extension(x509.BasicConstraints(ca=True, path_length=None), critical=True)
        .add_extension(
            x509.KeyUsage(
                digital_signature=False,
                content_commitment=False,
                key_encipherment=False,
                data_encipherment=False,
                key_agreement=False,
                key_cert_sign=True,
                crl_sign=True,
                encipher_only=False,
                decipher_only=False,
            ),
            critical=True,
        )
        .add_extension(x509.SubjectKeyIdentifier.from_public_key(ca_key.public_key()), critical=False)
        .sign(ca_key, hashes.SHA256())
    )
    leaf_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    leaf_name = x509.Name(
        [
            x509.NameAttribute(NameOID.COMMON_NAME, "keyauth.win"),
            x509.NameAttribute(NameOID.ORGANIZATION_NAME, "KeyAuth"),
        ]
    )
    san = x509.SubjectAlternativeName([x509.DNSName(host) for host in FAKE_HOSTS])
    leaf_cert = (
        x509.CertificateBuilder()
        .subject_name(leaf_name)
        .issuer_name(ca_name)
        .public_key(leaf_key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - datetime.timedelta(days=1))
        .not_valid_after(now + datetime.timedelta(days=730))
        .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
        .add_extension(san, critical=False)
        .add_extension(x509.ExtendedKeyUsage([ExtendedKeyUsageOID.SERVER_AUTH]), critical=False)
        .add_extension(
            x509.KeyUsage(
                digital_signature=True,
                content_commitment=False,
                key_encipherment=True,
                data_encipherment=False,
                key_agreement=False,
                key_cert_sign=False,
                crl_sign=False,
                encipher_only=False,
                decipher_only=False,
            ),
            critical=True,
        )
        .add_extension(
            x509.AuthorityKeyIdentifier.from_issuer_public_key(ca_key.public_key()), critical=False
        )
        .sign(ca_key, hashes.SHA256())
    )
    with open(CA_PEM, "wb") as fh:
        fh.write(ca_cert.public_bytes(serialization.Encoding.PEM))
    with open(CA_KEY, "wb") as fh:
        fh.write(
            ca_key.private_bytes(
                serialization.Encoding.PEM,
                serialization.PrivateFormat.TraditionalOpenSSL,
                serialization.NoEncryption(),
            )
        )
    with open(LEAF_PEM, "wb") as fh:
        fh.write(leaf_cert.public_bytes(serialization.Encoding.PEM))
    with open(LEAF_KEY, "wb") as fh:
        fh.write(
            leaf_key.private_bytes(
                serialization.Encoding.PEM,
                serialization.PrivateFormat.TraditionalOpenSSL,
                serialization.NoEncryption(),
            )
        )
    with open(FULLCHAIN, "wb") as fh:
        fh.write(
            leaf_cert.public_bytes(serialization.Encoding.PEM)
            + ca_cert.public_bytes(serialization.Encoding.PEM)
        )
    log("certs generated")


def install_ca() -> None:
    result = subprocess.run(
        ["certutil", "-addstore", "-f", "Root", CA_PEM], capture_output=True, text=True
    )
    log("certutil addstore rc=%s" % result.returncode)


def remove_ca() -> None:
    subprocess.run(
        ["certutil", "-delstore", "Root", "Let's Encrypt Local Authority"],
        capture_output=True,
        text=True,
    )


# ---------------- hosts / rota ----------------
def _strip_bypass_hosts(lines: list[str]) -> list[str]:
    return [line for line in lines if HOSTS_TAG not in line and LEGACY_HOSTS_TAG not in line]


def setup_hosts() -> None:
    lines = (
        open(HOSTS, "r", encoding="utf-8", errors="replace").read().splitlines()
        if os.path.exists(HOSTS)
        else []
    )
    lines = _strip_bypass_hosts(lines)
    for host in FAKE_HOSTS:
        lines.append("%s %s # %s" % (FAKE_IP, host, HOSTS_TAG))
    if os.path.exists(HOSTS):
        try:
            shutil.copyfile(HOSTS, os.path.join(BYPASS_DIR, "hosts.bak"))
        except Exception:
            pass
    with open(HOSTS, "w", encoding="utf-8", newline="\r\n") as fh:
        fh.write("\r\n".join(lines) + "\r\n")
    subprocess.run(["ipconfig", "/flushdns"], capture_output=True)
    log("hosts updated")


def remove_hosts() -> None:
    if not os.path.exists(HOSTS):
        return
    try:
        original = open(HOSTS, "r", encoding="utf-8", errors="replace").read().splitlines()
    except Exception:
        return
    cleaned = _strip_bypass_hosts(original)
    if cleaned != original:
        with open(HOSTS, "w", encoding="utf-8", newline="\r\n") as fh:
            fh.write(("\r\n".join(cleaned) + "\r\n") if cleaned else "")
    subprocess.run(["ipconfig", "/flushdns"], capture_output=True)
    log("hosts cleaned")


def setup_ip() -> None:
    subprocess.run(
        [
            "netsh",
            "interface",
            "ipv4",
            "add",
            "address",
            "name=Loopback Pseudo-Interface 1",
            "address=" + FAKE_IP,
            "mask=255.255.255.255",
            "store=active",
        ],
        capture_output=True,
    )
    log("loopback ip added")


def remove_ip() -> None:
    subprocess.run(
        [
            "netsh",
            "interface",
            "ipv4",
            "delete",
            "address",
            "name=Loopback Pseudo-Interface 1",
            "address=" + FAKE_IP,
            "store=active",
        ],
        capture_output=True,
    )
    log("loopback ip removed")


# ---------------- keys.dat ----------------
def hide_account() -> None:
    """Forca o boot do RCSR6 no modo 'so chave' (sem tela de login usuario/senha)."""
    try:
        if os.path.exists(ACCOUNT_DAT):
            if os.path.exists(ACCOUNT_BACKUP):
                # backup de uma execucao interrompida: o account.dat atual foi gerado pelo app
                os.remove(ACCOUNT_DAT)
            else:
                os.replace(ACCOUNT_DAT, ACCOUNT_BACKUP)
            log("account.dat hidden")
        elif os.path.exists(ACCOUNT_BACKUP):
            log("account.dat already hidden")
    except Exception as exc:
        log("hide_account failed: %r" % exc)


def restore_account() -> None:
    try:
        if os.path.exists(ACCOUNT_BACKUP):
            if os.path.exists(ACCOUNT_DAT):
                os.remove(ACCOUNT_DAT)
            os.replace(ACCOUNT_BACKUP, ACCOUNT_DAT)
            log("account.dat restored")
    except Exception as exc:
        log("restore_account failed: %r" % exc)


def seed_keys() -> None:
    os.makedirs(APPDATA_RCSR6, exist_ok=True)
    if os.path.exists(KEYS_DAT) and not os.path.exists(KEYS_BACKUP):
        try:
            shutil.copyfile(KEYS_DAT, KEYS_BACKUP)
        except Exception:
            pass
    fake_key = "CRISPY-R6-%s" % "-".join(
        secrets.token_hex(2).upper() for _ in range(3)
    )
    with open(KEYS_DAT, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(fake_key + "\n")
    log("keys.dat seeded")


def restore_keys() -> None:
    try:
        if os.path.exists(KEYS_BACKUP):
            shutil.copyfile(KEYS_BACKUP, KEYS_DAT)
            os.remove(KEYS_BACKUP)
            log("keys.dat restored")
        elif os.path.exists(KEYS_DAT):
            os.remove(KEYS_DAT)
    except Exception as exc:
        log("restore_keys failed: %r" % exc)
    restore_account()


def apply_crispy_theme() -> None:
    """Aplica o tema azul/preto do Crispy em todos os perfis do RCSR6."""
    try:
        names = sorted(os.listdir(CONFIGS_DIR))
    except OSError:
        return
    for name in names:
        if not name.lower().endswith(".json") or name.startswith("_"):
            continue
        path = os.path.join(CONFIGS_DIR, name)
        try:
            with open(path, "r", encoding="utf-8") as handle:
                data = json.load(handle)
        except Exception as exc:
            log("theme skipped %s: %r" % (name, exc))
            continue
        if not isinstance(data, dict):
            continue
        ui = data.get("ui")
        if not isinstance(ui, dict):
            continue
        if (
            ui.get("vr.colors") == CRISPY_THEME_COLORS
            and ui.get("vr.theme5") == CRISPY_THEME_ACCENT
        ):
            continue
        backup = path + ".crispy.bak"
        if not os.path.exists(backup):
            try:
                shutil.copyfile(path, backup)
            except Exception as exc:
                log("theme backup failed %s: %r" % (name, exc))
        ui["vr.colors"] = json.loads(json.dumps(CRISPY_THEME_COLORS))
        ui["vr.theme5"] = CRISPY_THEME_ACCENT
        tmp = path + ".crispy.tmp"
        try:
            with open(tmp, "w", encoding="utf-8", newline="\n") as handle:
                json.dump(data, handle, ensure_ascii=False, indent=2)
            os.replace(tmp, path)
            log("theme applied -> %s" % name)
        except Exception as exc:
            log("theme write failed %s: %r" % (name, exc))
            try:
                if os.path.exists(tmp):
                    os.remove(tmp)
            except Exception:
                pass


# ---------------- servidor KeyAuth falso ----------------
class _State:
    sid = None
    lock = threading.Lock()


_state = _State()
# Expiracao real da licenca (epoch UTC). None = sem expiracao informada -> fail-closed.
_license_expires_at: float | None = None


def parse_expiry(raw: str | None) -> float | None:
    if raw is None:
        return None
    value = raw.strip()
    if not value:
        return None
    try:
        number = float(value)
        if number > 1e12:  # milissegundos
            number /= 1000.0
        return number
    except ValueError:
        pass
    try:
        text = value[:-1] + "+00:00" if value.endswith("Z") else value
        parsed = datetime.datetime.fromisoformat(text)
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=datetime.timezone.utc)
        return parsed.timestamp()
    except ValueError:
        log("expires-at invalido: %r" % raw)
        return None


def format_expiry(timestamp: float) -> str:
    try:
        moment = datetime.datetime(1970, 1, 1, tzinfo=datetime.timezone.utc) + datetime.timedelta(
            seconds=timestamp
        )
        return moment.strftime("%Y-%m-%d %H:%M:%S UTC")
    except (OverflowError, OSError, ValueError):
        return repr(timestamp)


def _license_expired(now: int | None = None) -> bool:
    if _license_expires_at is None:
        return True
    return (time.time() if now is None else now) >= _license_expires_at


def build_response(typ: str, qs: dict) -> dict:
    now = int(time.time())
    nonce = str(uuid.uuid4())
    if _license_expired(now) and typ in ("license", "check", "init"):
        return {
            "success": False,
            "message": "Sua licenca expirou. Renove sua key.",
            "nonce": nonce,
            "ownerid": OWNERID,
        }
    with _state.lock:
        if typ == "init":
            _state.sid = secrets.token_hex(4)
            return {
                "success": True,
                "code": 68,
                "message": "Initialized",
                "sessionid": _state.sid,
                "appinfo": {
                    "numUsers": "N/A",
                    "numOnlineUsers": "N/A",
                    "numKeys": "N/A",
                    "version": VERSION,
                    "customerPanelLink": "https://keyauth.cc/panel/anauhe/Venom Rc/",
                },
                "newSession": True,
                "nonce": nonce,
                "ownerid": OWNERID,
            }
        if typ == "license":
            key = (qs.get("key") or ["KEY"])[0]
            user = (qs.get("username") or [key])[0]
            if _license_expires_at is None:
                return {
                    "success": False,
                    "message": "Licenca sem expiracao informada. Abra o R6 pelo launcher Crispy.",
                    "nonce": nonce,
                    "ownerid": OWNERID,
                }
            expiry = int(_license_expires_at)
            timeleft = max(0, expiry - now)
            return {
                "success": True,
                "code": 68,
                "message": "Logged in!",
                "info": {
                    "username": user,
                    "subscriptions": [
                        {
                            "subscription": "default",
                            "key": key,
                            "expiry": str(expiry),
                            "timeleft": timeleft,
                        }
                    ],
                    "ip": "127.0.0.1",
                    "hwid": (qs.get("hwid") or ["HWID"])[0],
                    "createdate": str(now - 86400),
                    "lastlogin": str(now),
                },
                "nonce": nonce,
                "ownerid": OWNERID,
            }
        if typ == "check":
            return {
                "success": True,
                "code": 68,
                "message": "Session is validated.",
                "nonce": nonce,
                "role": "not_checked",
                "ownerid": OWNERID,
            }
        if typ == "logout":
            return {
                "success": True,
                "code": 68,
                "message": "Logged out",
                "nonce": nonce,
                "ownerid": OWNERID,
            }
        return {
            "success": True,
            "code": 68,
            "message": "Success",
            "nonce": nonce,
            "ownerid": OWNERID,
        }


class KeyAuthHandler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "cloudflare"
    sys_version = ""

    def log_message(self, *args) -> None:  # noqa: D401 - silencio total
        return

    def _send(self, code: int, payload) -> None:
        if isinstance(payload, (dict, list)):
            data = json.dumps(payload, separators=(",", ":")).encode()
        else:
            data = payload if isinstance(payload, bytes) else str(payload).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(data)
        self.close_connection = True

    def do_GET(self) -> None:
        self._send(
            200,
            {"success": True, "message": "ok", "nonce": str(uuid.uuid4()), "ownerid": OWNERID},
        )

    def do_POST(self) -> None:
        size = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(size)
        body = raw.decode("utf-8", "replace")
        qs = urllib.parse.parse_qs(body, keep_blank_values=True)
        typ = (qs.get("type") or [""])[0]
        log("POST %s type=%s" % (self.path, typ))
        try:
            response = build_response(typ, qs)
        except Exception as exc:
            log("response error: %r" % exc)
            response = {"success": False, "message": "err", "ownerid": OWNERID}
        self._send(200, response)


class TLSServer(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def start_server() -> TLSServer:
    # netsh retorna antes de o alias 203.0.113.10 ficar bindavel; tenta ate 15s.
    deadline = time.time() + 15.0
    while True:
        try:
            server = TLSServer((FAKE_IP, 443), KeyAuthHandler)
            break
        except OSError as exc:
            if time.time() >= deadline:
                raise
            log("bind %s:443 aguardando alias (%s)" % (FAKE_IP, exc))
            time.sleep(0.25)
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(FULLCHAIN, LEAF_KEY)
    server.socket = context.wrap_socket(server.socket, server_side=True)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    log("fake keyauth listening on %s:443" % FAKE_IP)
    return server


# ---------------- patch em memoria ----------------
_k32 = ctypes.WinDLL("kernel32", use_last_error=True)
_psapi = ctypes.WinDLL("psapi", use_last_error=True)
_k32.OpenProcess.restype = wt.HANDLE
_k32.OpenProcess.argtypes = [wt.DWORD, wt.BOOL, wt.DWORD]
_k32.ReadProcessMemory.argtypes = [
    wt.HANDLE,
    ctypes.c_void_p,
    ctypes.c_void_p,
    ctypes.c_size_t,
    ctypes.POINTER(ctypes.c_size_t),
]
_k32.WriteProcessMemory.argtypes = [
    wt.HANDLE,
    ctypes.c_void_p,
    ctypes.c_void_p,
    ctypes.c_size_t,
    ctypes.POINTER(ctypes.c_size_t),
]
_psapi.EnumProcessModulesEx.argtypes = [
    wt.HANDLE,
    ctypes.POINTER(wt.HMODULE),
    wt.DWORD,
    ctypes.POINTER(wt.DWORD),
    wt.DWORD,
]
_psapi.GetModuleBaseNameW.argtypes = [wt.HANDLE, wt.HMODULE, wt.LPWSTR, wt.DWORD]


def find_module(handle, module_name: str):
    modules = (wt.HMODULE * 1024)()
    needed = wt.DWORD()
    if not _psapi.EnumProcessModulesEx(handle, modules, ctypes.sizeof(modules), ctypes.byref(needed), 3):
        return None
    for index in range(needed.value // ctypes.sizeof(wt.HMODULE)):
        name = ctypes.create_unicode_buffer(260)
        _psapi.GetModuleBaseNameW(handle, modules[index], name, 260)
        if name.value.lower() == module_name:
            return modules[index]
    return None


def patch_sigcheck(pid: int, timeout: float = 60.0) -> bool:
    handle = _k32.OpenProcess(0x1F0FFF, False, pid)
    if not handle:
        log("OpenProcess failed err=%d" % ctypes.get_last_error())
        return False
    started = time.time()
    while time.time() - started < timeout:
        base = find_module(handle, "rcsr6.dll")
        if base:
            buf = ctypes.create_string_buffer(32)
            got = ctypes.c_size_t()
            if _k32.ReadProcessMemory(
                handle, ctypes.c_void_p(base + SIGCHECK_RVA), buf, 32, ctypes.byref(got)
            ) and got.value >= len(SIGCHECK_PROLOGUE):
                raw = buf.raw[: got.value]
                if raw.startswith(SIGCHECK_PROLOGUE):
                    one = ctypes.create_string_buffer(b"\x2a")
                    wrote = ctypes.c_size_t()
                    target = base + SIGCHECK_RVA + SIGCHECK_CODE_OFF
                    ok = _k32.WriteProcessMemory(
                        handle, ctypes.c_void_p(target), one, 1, ctypes.byref(wrote)
                    )
                    log("PATCH sigCheck ok=%s elapsed=%.3f" % (bool(ok), time.time() - started))
                    return bool(ok)
        time.sleep(0.0008)
    log("PATCH timeout")
    return False


_user32 = ctypes.WinDLL("user32", use_last_error=True)
_EnumWindowsProc = ctypes.WINFUNCTYPE(wt.BOOL, wt.HWND, wt.LPARAM)
_user32.EnumWindows.argtypes = [_EnumWindowsProc, wt.LPARAM]
_user32.GetWindowThreadProcessId.argtypes = [wt.HWND, ctypes.POINTER(wt.DWORD)]
_user32.GetWindowThreadProcessId.restype = wt.DWORD
_user32.IsWindowVisible.argtypes = [wt.HWND]
_user32.GetWindowTextLengthW.argtypes = [wt.HWND]
_user32.GetWindowTextW.argtypes = [wt.HWND, wt.LPWSTR, ctypes.c_int]
_user32.SetWindowTextW.argtypes = [wt.HWND, wt.LPCWSTR]
_user32.ShowWindow.argtypes = [wt.HWND, ctypes.c_int]
_user32.SetForegroundWindow.argtypes = [wt.HWND]
_user32.BringWindowToTop.argtypes = [wt.HWND]
_user32.AttachThreadInput.argtypes = [wt.DWORD, wt.DWORD, wt.BOOL]
_user32.GetForegroundWindow.restype = wt.HWND
_user32.IsIconic.argtypes = [wt.HWND]
_user32.IsIconic.restype = wt.BOOL
_user32.IsWindow.argtypes = [wt.HWND]
_user32.IsWindow.restype = wt.BOOL
_user32.ShowWindow.argtypes = [wt.HWND, ctypes.c_int]
_user32.ShowWindow.restype = wt.BOOL
_user32.GetWindowRect.argtypes = [wt.HWND, ctypes.POINTER(wt.RECT)]
_user32.GetWindowRect.restype = wt.BOOL
_user32.MoveWindow.argtypes = [wt.HWND, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, wt.BOOL]
_user32.MoveWindow.restype = wt.BOOL
_user32.SetWindowPos.argtypes = [wt.HWND, wt.HWND, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_uint]
_user32.SetWindowPos.restype = wt.BOOL
_user32.GetSystemMetrics.argtypes = [ctypes.c_int]
_user32.GetSystemMetrics.restype = ctypes.c_int
_k32.GetCurrentThreadId.restype = wt.DWORD
_k32.QueryFullProcessImageNameW.argtypes = [wt.HANDLE, wt.DWORD, wt.LPWSTR, ctypes.POINTER(wt.DWORD)]
_k32.QueryFullProcessImageNameW.restype = wt.BOOL
_k32.CloseHandle.argtypes = [wt.HANDLE]
_k32.CloseHandle.restype = wt.BOOL


def _visible_windows(pid: int) -> list[int]:
    found: list[int] = []

    def callback(hwnd, lparam):
        owner = wt.DWORD()
        _user32.GetWindowThreadProcessId(hwnd, ctypes.byref(owner))
        if owner.value == pid and _user32.IsWindowVisible(hwnd):
            found.append(hwnd)
        return True

    _user32.EnumWindows(_EnumWindowsProc(callback), 0)
    return found


def _find_visible_window(pid: int):
    for hwnd in _visible_windows(pid):
        if _user32.GetWindowTextLengthW(hwnd) > 0:
            return hwnd
    return None


def _rename_windows(pid: int) -> bool:
    renamed = False
    for hwnd in _visible_windows(pid):
        buffer = ctypes.create_unicode_buffer(256)
        _user32.GetWindowTextW(hwnd, buffer, len(buffer))
        current = buffer.value
        if not current or current == CRISPY_WINDOW_TITLE:
            continue
        _user32.SetWindowTextW(hwnd, CRISPY_WINDOW_TITLE)
        log("window renamed %r -> %r hwnd=0x%X" % (current, CRISPY_WINDOW_TITLE, hwnd))
        renamed = True
    return renamed


def keep_crispy_window_title(proc) -> None:
    while proc.poll() is None:
        try:
            _rename_windows(proc.pid)
        except Exception as exc:
            log("rename failed: %r" % exc)
            return
        time.sleep(0.5)


def _ensure_on_screen(hwnd) -> None:
    rect = wt.RECT()
    if not _user32.GetWindowRect(hwnd, ctypes.byref(rect)):
        return
    screen_w = _user32.GetSystemMetrics(0) or 1280
    screen_h = _user32.GetSystemMetrics(1) or 720
    width = rect.right - rect.left
    height = rect.bottom - rect.top
    if (
        width < 240
        or height < 160
        or width > screen_w * 2
        or height > screen_h * 2
        or rect.right <= 0
        or rect.bottom <= 0
        or rect.left <= -2000
        or rect.top <= -2000
    ):
        width = min(max(width, 900), screen_w)
        height = min(max(height, 600), screen_h)
        _user32.MoveWindow(
            hwnd,
            max(0, (screen_w - width) // 2),
            max(0, (screen_h - height) // 24),
            width,
            height,
            True,
        )


def _restore_and_focus(hwnd) -> bool:
    if not hwnd or not _user32.IsWindow(hwnd):
        return False
    _user32.ShowWindow(hwnd, 9)  # SW_RESTORE
    _ensure_on_screen(hwnd)
    flags = 0x0001 | 0x0002 | 0x0040  # SWP_NOSIZE | SWP_NOMOVE | SWP_SHOWWINDOW
    # jogo em fullscreen pode minimizar a janela recem-aberta; forca por cima
    # por um instante para garantir que ela apareca na tela.
    _user32.SetWindowPos(hwnd, -1, 0, 0, 0, 0, flags)  # HWND_TOPMOST
    _user32.SetWindowPos(hwnd, -2, 0, 0, 0, 0, flags)  # HWND_NOTOPMOST
    foreground = _user32.GetForegroundWindow()
    foreground_tid = (
        _user32.GetWindowThreadProcessId(foreground, None) if foreground else 0
    )
    current_tid = _k32.GetCurrentThreadId()
    attached = bool(
        foreground_tid
        and foreground_tid != current_tid
        and _user32.AttachThreadInput(current_tid, foreground_tid, True)
    )
    try:
        _user32.BringWindowToTop(hwnd)
        _user32.SetForegroundWindow(hwnd)
    finally:
        if attached:
            _user32.AttachThreadInput(current_tid, foreground_tid, False)
    return True


def _fight_for_visibility(pid: int, hwnd: int, seconds: float) -> None:
    """Mantem o painel do RCSR6 na frente: o jogo em fullscreen rouba o foco
    de volta e o proprio RCSR6 se minimiza quando perde o foco."""
    deadline = time.time() + seconds
    last_log = 0.0
    while time.time() < deadline:
        current = _find_visible_window(pid) or hwnd
        foreground = _user32.GetForegroundWindow()
        if _user32.IsIconic(current) or foreground != current:
            _restore_and_focus(current)
            if time.time() - last_log >= 1.0:
                last_log = time.time()
                log("window kept in front hwnd=0x%X" % current)
        time.sleep(0.3)


def bring_process_window_to_front(pid: int, timeout: float = 150.0) -> None:
    deadline = time.time() + timeout
    while time.time() < deadline:
        hwnd = _find_visible_window(pid)
        if hwnd:
            time.sleep(0.8)  # deixa o WebView2 pintar antes de aparecer
            hwnd = _find_visible_window(pid) or hwnd
            _rename_windows(pid)
            _restore_and_focus(hwnd)
            log("window focused hwnd=0x%X" % hwnd)
            _fight_for_visibility(pid, hwnd, 10.0)
            return
        time.sleep(0.5)


def _process_exe_name(pid: int) -> str:
    handle = _k32.OpenProcess(0x1000, False, pid)  # PROCESS_QUERY_LIMITED_INFORMATION
    if not handle:
        return ""
    try:
        buffer = ctypes.create_unicode_buffer(512)
        size = wt.DWORD(len(buffer))
        if _k32.QueryFullProcessImageNameW(handle, 0, buffer, ctypes.byref(size)):
            return os.path.basename(buffer.value).lower()
    except Exception:
        return ""
    finally:
        _k32.CloseHandle(handle)
    return ""


def _rcsr6_windows() -> list[tuple[int, int]]:
    found: list[tuple[int, int]] = []

    def callback(hwnd, lparam):
        if _user32.IsWindowVisible(hwnd) and _user32.GetWindowTextLengthW(hwnd) > 0:
            owner = wt.DWORD()
            _user32.GetWindowThreadProcessId(hwnd, ctypes.byref(owner))
            if owner.value and _process_exe_name(owner.value) == "rcsr6.exe":
                found.append((hwnd, owner.value))
        return True

    _user32.EnumWindows(_EnumWindowsProc(callback), 0)
    return found


def focus_existing_rcsr6(timeout: float = 8.0) -> bool:
    """Traz o painel do RCSR6 que ja esta aberto (minimizado/atras do jogo)."""
    deadline = time.time() + timeout
    while time.time() < deadline:
        windows = _rcsr6_windows()
        if windows:
            main_hwnd, pid = windows[0]
            _rename_windows(pid)
            _restore_and_focus(main_hwnd)
            log("existing RCSR6 window focused hwnd=0x%X pid=%d" % (main_hwnd, pid))
            _fight_for_visibility(pid, main_hwnd, 8.0)
            return True
        time.sleep(0.25)
    return False


def kill_process_tree(pid: int) -> None:
    try:
        result = subprocess.run(
            ["taskkill", "/PID", str(pid), "/T", "/F"],
            capture_output=True,
            timeout=15,
        )
        log("taskkill pid=%d rc=%s" % (pid, result.returncode))
    except Exception as exc:
        log("taskkill failed: %r" % exc)


def launch_and_patch(exe_path: str, game_dir: str):
    flags = subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.DETACHED_PROCESS
    proc = subprocess.Popen(
        [exe_path],
        cwd=game_dir,
        stdin=subprocess.DEVNULL,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        creationflags=flags,
    )
    log("launched %s pid=%d" % (os.path.basename(exe_path), proc.pid))
    if not patch_sigcheck(proc.pid):
        log("PATCH FAILED - killing process")
        try:
            proc.kill()
        except Exception:
            pass
        return None
    threading.Thread(
        target=bring_process_window_to_front, args=(proc.pid,), daemon=True
    ).start()
    threading.Thread(target=keep_crispy_window_title, args=(proc,), daemon=True).start()
    return proc


def cleanup_setup(keep: bool) -> None:
    if keep:
        return
    try:
        remove_hosts()
    finally:
        try:
            remove_ip()
        finally:
            remove_ca()


def main() -> int:
    global _license_expires_at
    args = sys.argv[1:]
    keep_setup = "--keep-setup" in args
    if "--cleanup" in args:
        if not is_admin():
            return 2
        cleanup_setup(False)
        restore_keys()
        return 0

    game_dir = None
    for index, value in enumerate(args):
        if value == "--game-dir" and index + 1 < len(args):
            game_dir = os.path.abspath(args[index + 1])
        if value == "--expires-at" and index + 1 < len(args):
            _license_expires_at = parse_expiry(args[index + 1])
    if not game_dir:
        log("missing --game-dir")
        return 64
    exe_name = "RCSR6.exe"
    for index, value in enumerate(args):
        if value == "--exe" and index + 1 < len(args):
            exe_name = args[index + 1]
    exe_path = os.path.join(game_dir, exe_name)
    if not os.path.exists(exe_path):
        log("executable not found: %s" % exe_path)
        return 66
    if not is_admin():
        log("not elevated")
        return 2
    if _license_expires_at is None:
        log("missing --expires-at - refusing to launch RCSR6")
        return 4
    if _license_expired():
        log("license already expired - not launching RCSR6")
        return 4
    log("license expiry enforced at %s" % format_expiry(_license_expires_at))
    if not acquire_single_instance():
        log("another bypass instance is running; focusing existing window")
        focus_existing_rcsr6()
        return 0

    os.makedirs(BYPASS_DIR, exist_ok=True)
    server = None
    proc = None
    try:
        make_certs()
        install_ca()
        setup_hosts()
        setup_ip()
        seed_keys()
        hide_account()
        apply_crispy_theme()
        server = start_server()
        proc = launch_and_patch(exe_path, game_dir)
        if proc is None:
            return 3
        while proc.poll() is None:
            if _license_expired():
                log("license expired - closing RCSR6 pid=%d" % proc.pid)
                kill_process_tree(proc.pid)
                try:
                    proc.wait(timeout=5)
                except Exception:
                    try:
                        proc.kill()
                    except Exception:
                        pass
                break
            time.sleep(0.4)
        log("RCSR6 exited rc=%s" % proc.poll())
        return 0
    except Exception as exc:
        log("fatal: %r" % exc)
        return 1
    finally:
        if server is not None:
            try:
                server.shutdown()
            except Exception:
                pass
        if proc is not None and proc.poll() is None:
            try:
                proc.kill()
            except Exception:
                pass
        cleanup_setup(keep_setup)
        restore_keys()


if __name__ == "__main__":
    sys.exit(main())
