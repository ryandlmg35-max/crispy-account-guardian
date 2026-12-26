# language: Python 3.12, file: launcher/deadstar_service.py, target: Windows 10/11 x64
# Deadstar CS2: servidor HTTPS local que responde por deadstar.club (hosts -> 127.0.0.1) para o
# loader/injetor aceitarem qualquer key, alem dos helpers de certificado e hosts do launcher.
from __future__ import annotations

import base64
import json
import os
import subprocess
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

from cryptography.hazmat.primitives import padding as sym_padding
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

AES_KEY = b"7381946250317842"
AES_IV = b"7381946250317842"
HOSTS_ENTRIES = ("deadstar.club", "www.deadstar.club")

CA_CERT_PEM = """-----BEGIN CERTIFICATE-----
MIIDOTCCAiGgAwIBAgIUB5vbf5sodEYDM4+WLgmE/p3vGykwDQYJKoZIhvcNAQEL
BQAwLDEaMBgGA1UEAwwRRGVhZHN0YXIgTG9jYWwgQ0ExDjAMBgNVBAoMBUJlbmNo
MB4XDTI2MTIyNjEzMjY1NVoXDTM2MTIyMzEzMjY1NVowLDEaMBgGA1UEAwwRRGVh
ZHN0YXIgTG9jYWwgQ0ExDjAMBgNVBAoMBUJlbmNoMIIBIjANBgkqhkiG9w0BAQEF
AAOCAQ8AMIIBCgKCAQEAsNBXr/OtgK+Lh7QRWCrhJiMsrB2zHZXKRL8J7+leKaz/
+BW2nSIqh27Mkky9+4KRe02v74h7UJXB+OftJODPl7mqX7SnbOoIRI3IYtDm/He3
lrI75K4OyNahBbStM+P5ep8R9BRgdnDUvJ1mfixmVEosDfGvNrC1GU7L7QHO6Sm0
B4bAVJTVgYZSg2wUVK2ZupufJUjdDTraMhO/F1YxK3+3fscg2fgL0L1m4igTO2qP
jLMLrjuAnXlxIufDqYggJbL7za2i6qG7Unk1TXg0JLZCoWKgg/iT6kP4Qrz/1tfF
Iz6GWR1yhLhhTfN1/NzaOsU6rklQF4i/tSqn0qa3NwIDAQABo1MwUTAdBgNVHQ4E
FgQUcEPQnUWJPop+/TqGX3c+fpwghW0wHwYDVR0jBBgwFoAUcEPQnUWJPop+/TqG
X3c+fpwghW0wDwYDVR0TAQH/BAUwAwEB/zANBgkqhkiG9w0BAQsFAAOCAQEAYlj+
Qm43edArhQ1bvFpKoCi7p3dRqOqDGhvH8T4fnPJrOegWMGzfz3qA7CGpxVm3OVno
EIIvLoa57A03xKaijl8yc2tKexkfJ5YMbwdF/XqLpCGTNG54jb5iXbWJ+CnQPZed
d/qLlDNgEhsraDAchE0NOFhpfgHhF/4X764DWfcKXwMxkRwGxh0AnuOVvEo2Vi74
JHdYzEGyEz40gsa4hWV19beGXIgo5Ih1ZhFnV9gIMjpsHbHXGNhsGF7GUJ2+vvOp
imSQS92i9FvEBMHLBNfBuuQRsHYquJFk3/WMChPH1qBKdlM0To98m8UCD8u97P6v
2vLSNB5hJZ0P+OFQQw==
-----END CERTIFICATE-----
"""
SERVER_CERT_PEM = """-----BEGIN CERTIFICATE-----
MIIDUzCCAjugAwIBAgIUPFsY9w0uhNT9ykKv3aIB8mRJP8QwDQYJKoZIhvcNAQEL
BQAwLDEaMBgGA1UEAwwRRGVhZHN0YXIgTG9jYWwgQ0ExDjAMBgNVBAoMBUJlbmNo
MB4XDTI2MTIyNjEzMjY1NVoXDTM2MTIyMzEzMjY1NVowGDEWMBQGA1UEAwwNZGVh
ZHN0YXIuY2x1YjCCASIwDQYJKoZIhvcNAQEBBQADggEPADCCAQoCggEBAMe70YPT
u/KsVw51NTzbTrJiyxfHM/pN3iZDEPzWTZQ5YU206KANyiOcyvGD/f/BpVGmvPy8
yyltbDKctYVqmnn08tkzMFmc6Xu9oOjgSSwp2vPqRA6XvJwhX5ugFZQpD4hkZcIP
3dPpeCuMAJ+cpakChJmtCA2XMgea6cstrHlWuDFBfYUdcYrlX/KCtx6F24ajZfSf
bCsUJJ2vGyEeAJJWWnrk01Vx5GS7xci+U7mJ4LSOhlpjjyXcbfTrefPYZ0Z3/5lM
zXGbXTVVdqB3WsJWffyr+cfbMM2Y+G0yGrrE1yqCnXQirNSlwjcKmMrow2Txb36i
HmkgXRlsfX2ySvMCAwEAAaOBgDB+MDwGA1UdEQQ1MDOCDWRlYWRzdGFyLmNsdWKC
DyouZGVhZHN0YXIuY2x1YoIRd3d3LmRlYWRzdGFyLmNsdWIwHQYDVR0OBBYEFLWr
nI9mfdxWTNGDqtIKFy9on9j6MB8GA1UdIwQYMBaAFHBD0J1FiT6Kfv06hl93Pn6c
IIVtMA0GCSqGSIb3DQEBCwUAA4IBAQBCXynjwl2nbyMixMH8rEDe8e1EB0r3bTXe
VOwafm7bhu7HchnxQj7rWzeLiFQ83f0RC4t/FQi1pW5TYeX2UJpr/uHVjXRiOEjK
jrL9ATWLEi3fngqPyyvX9vKHqINUY9bTfjvuqzwnMxqx1OFlAbjKZdPIYyTiY9jF
K52GI5ZGg2lZ6TkkzGDU02e4gJjh3iO7ymfZsUuVyasfOs0nCPwKypz4xGGopDIv
TNLbWPIVzUTODWRJJAiQhs+4OTrU1XddM2Fo9E8PLxoad179Psf2h7vcH0hEq2oW
rqrWnOqOm4KeB29eTxa939JDPR1zGpk7h0F1PUhjRk16ZIa0Hm9N
-----END CERTIFICATE-----
"""
SERVER_KEY_PEM = """-----BEGIN PRIVATE KEY-----
MIIEvgIBADANBgkqhkiG9w0BAQEFAASCBKgwggSkAgEAAoIBAQDHu9GD07vyrFcO
dTU8206yYssXxzP6Td4mQxD81k2UOWFNtOigDcojnMrxg/3/waVRprz8vMspbWwy
nLWFapp59PLZMzBZnOl7vaDo4EksKdrz6kQOl7ycIV+boBWUKQ+IZGXCD93T6Xgr
jACfnKWpAoSZrQgNlzIHmunLLax5VrgxQX2FHXGK5V/ygrcehduGo2X0n2wrFCSd
rxshHgCSVlp65NNVceRku8XIvlO5ieC0joZaY48l3G3063nz2GdGd/+ZTM1xm101
VXagd1rCVn38q/nH2zDNmPhtMhq6xNcqgp10IqzUpcI3CpjK6MNk8W9+oh5pIF0Z
bH19skrzAgMBAAECggEAXHQUB3F7Dlm38nlOq1zYkLoqSFdtN+/TZOKmemK4hmQJ
Jm8XPv8jElkBl8oBSOHaJHGKCXNal1KPQt5HJ/qwhsNbpi6Lsu9vJFgio6kuNcMq
Fr3Zwud55suL9f2j/3ECP6A5ehreE7l+Zqnnn/pitFj2CCyQDbpu7hZHIkWCEKfC
MQnAfBq4opmyMpfm91RBjhxOnYebZz9miV3j5edjrygO+Fkrb1zSt7gcJ6j5x+zk
huaa0iUvCyLzlDa5ET6Nef335KdPQtxhQLQvfAYfxYEfv0OXI3E8K2seOAkZ1P2a
iu34e5DNiyvgWbZpwFTvP/JQZSZVvaw9IzleaP6MAQKBgQDoLwKUJCyxYWb3Ru4E
cOJo5+WSFVA0dmu2ZOvYY+cZcHRi2Y5bfUTPWKXWoNsl/7bi6OvcFZH/2QuiGDTQ
/VzLecQqbc2f+Buv8424hxuNoS+MPPIlu9NzCjsWi1PP5jL4ToDdRjVOGp4KVEVa
lpGMcKhhrckUnFy7ODifr/FMJwKBgQDcOLGIHTNGqmtUlVonNT1ujKquqJLJrFSZ
5QMmFSco1Rdzk382bBbr09NWCzg60LixNNuhJgijal5PLV6DoThg/kss6VfafF73
iw0BviwKD5eB8rxW9UaqFAw/j3GVpey+YeA8lqAPo2byKvMe9SlyL/OVLdIPb9pc
FAz3cBMuVQKBgBWdUrshxvtYWvKIKt5E9/7WH7wCue24XHylVoNVgY0Pt/X/1M3V
kpNO6FlbrisSbB8hmdtqMqZDuV6ErF4MSBg1JLrib/MFcOZnYPkdssXzjG6cudoj
ayLZf/iwTcQb5QDSphJzV8EGn1HM2Iv/WltdnX9CY2bEy6kuKa9L/MWfAoGBAL73
jsPJBpEN8Vr81JvRaD84Tj59QiUOgqKdXDim+TlIaDi6PAN2gf3ox4gC3LTsEGzi
uF4q/CyxbazdW+trX9eETK5afuuhFD03YIUVY10qHij61GXX9npAPkrT2hx6MSz6
9Re1SoGlIf14TzGWSWWSvXisrk7ioQld/cyIbKmtAoGBAKd4Gj6mujr5hqZ/YKeP
ktQmIBL8zRu8lJCD5I9LplQqZcV9s+rvP3Abcs36/3T9eegZKz74uDYSM2unsAfA
ELF0j/N2Q74EgWH0Gy8twbHnQOJI35gQgBfDxfIrD/IZQzEF0uAdvN7ljMiWDtRj
/xX/xT0jSBZ/nFIkl1y6FKEA
-----END PRIVATE KEY-----
"""

SUCCESS_BODY = (
    '{"success":true,"message":"OK","gameSlug":"cs2","gameTitle":"Counter-Strike 2",'
    '"bannerUrl":"","downloadUrl":"","expirationDate":"2027-12-31","expiredAt":"",'
    '"expiresAt":"","expiration":"","gameStatus":"ACTIVE","status":"ACTIVE"}'
)
AUTH_KEY_TEMPLATE = (
    '\ufeff{"Message":{"license":{"keyId":"11111111-2222-3333-4444-555555555555",'
    '"expiresAt":1893456000000,"gameSlug":"cs2","timeleft":31536000},'
    '"keyId":"11111111-2222-3333-4444-555555555555","expiresAt":1893456000000,'
    '"gameSlug":"cs2","timeleft":31536000,"currentTime":__NOW_MS__},'
    '"Error":{"hasError":false,"errorMessage":null,"status":null,"currentTime":__NOW_MS__}}'
)
TRACKING_TEMPLATE = (
    '{"Message":null,"Error":{"hasError":false,"errorMessage":null,"status":null,'
    '"currentTime":__NOW_MS__}}'
)


def _normalize_pem(text: str) -> str:
    text = text.replace("\r\n", "\n").strip()
    return text + "\n"


def ensure_deadstar_certs(deadstar_dir: str) -> str:
    """Grava os certificados embutidos no bundle em <deadstar_dir>\\certs."""
    certs_dir = os.path.join(deadstar_dir, "certs")
    os.makedirs(certs_dir, exist_ok=True)
    files = {
        "ca.crt": _normalize_pem(CA_CERT_PEM),
        "server.crt": _normalize_pem(SERVER_CERT_PEM),
        "server.key": _normalize_pem(SERVER_KEY_PEM),
    }
    for name, content in files.items():
        path = os.path.join(certs_dir, name)
        try:
            current = open(path, "r", encoding="utf-8").read()
        except OSError:
            current = None
        if current != content:
            with open(path, "w", encoding="utf-8", newline="\n") as handle:
                handle.write(content)
    return certs_dir


def enc_text(text: str) -> bytes:
    data = text.encode("utf-8")
    padder = sym_padding.PKCS7(128).padder()
    padded = padder.update(data) + padder.finalize()
    cipher = Cipher(algorithms.AES(AES_KEY), modes.CBC(AES_IV))
    encryptor = cipher.encryptor()
    return base64.b64encode(encryptor.update(padded) + encryptor.finalize())


def _now_ms() -> str:
    return str(int(time.time() * 1000))


class _DeadstarHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = False
    daemon_threads = True


class DeadstarServer:
    """Servidor TLS local (porta 443) que o loader e o injetor do Deadstar consultam."""

    def __init__(self, deadstar_dir: str) -> None:
        self.deadstar_dir = deadstar_dir
        self.downloads_dir = os.path.join(deadstar_dir, "downloads")
        self.certs_dir = ensure_deadstar_certs(deadstar_dir)
        self.httpd: _DeadstarHTTPServer | None = None
        self.thread: threading.Thread | None = None

    @property
    def running(self) -> bool:
        return self.httpd is not None

    def start(self) -> None:
        if self.httpd is not None:
            return
        downloads_dir = self.downloads_dir
        cert_path = os.path.join(self.certs_dir, "server.crt")
        key_path = os.path.join(self.certs_dir, "server.key")

        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, format, *args):  # noqa: A002 - assinatura da stdlib
                return

            def _send(self, code: int, data, ctype: str = "text/plain") -> None:
                if isinstance(data, str):
                    data = data.encode("utf-8")
                self.send_response(code)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(data)))
                self.send_header("Cache-Control", "no-store")
                self.send_header("Connection", "close")
                self.end_headers()
                try:
                    self.wfile.write(data)
                except Exception:
                    pass

            def _send_download(self, file_path: str) -> None:
                if os.path.basename(file_path) != os.path.basename(file_path) or not os.path.isfile(file_path):
                    self._send(404, '{"error":"FILE_NOT_FOUND"}', "application/json")
                    return
                with open(file_path, "rb") as handle:
                    data = handle.read()
                self._send(200, data, "application/octet-stream")

            def do_POST(self) -> None:  # noqa: N802 - assinatura da stdlib
                parsed = urlparse(self.path)
                length = int(self.headers.get("Content-Length", "0") or 0)
                if length:
                    self.rfile.read(length)
                now = _now_ms()
                if parsed.path == "/api/loader/global":
                    self._send(200, enc_text(SUCCESS_BODY))
                elif parsed.path == "/api/loader/auth-key":
                    self._send(200, enc_text(AUTH_KEY_TEMPLATE.replace("__NOW_MS__", now)))
                elif parsed.path.startswith("/api/loader/tracking") or parsed.path.startswith(
                    "/api/loader/security-report"
                ):
                    self._send(200, enc_text(TRACKING_TEMPLATE.replace("__NOW_MS__", now)))
                else:
                    self._send(404, '{"error":"not found"}', "application/json")

            def do_GET(self) -> None:  # noqa: N802 - assinatura da stdlib
                parsed = urlparse(self.path)
                if parsed.path == "/api/loader/verify":
                    self._send(200, '{"ok":true}', "application/json")
                elif parsed.path.startswith("/api/download/"):
                    slug = os.path.basename(parsed.path[len("/api/download/") :])
                    self._send_download(os.path.join(downloads_dir, slug + ".exe"))
                elif parsed.path.startswith("/download/"):
                    name = os.path.basename(parsed.path[len("/download/") :])
                    self._send_download(os.path.join(downloads_dir, name))
                elif parsed.path.startswith("/api/loader/tracking") or parsed.path.startswith(
                    "/api/loader/check-available"
                ):
                    self._send(200, enc_text(TRACKING_TEMPLATE.replace("__NOW_MS__", _now_ms())))
                else:
                    self._send(404, '{"error":"not found"}', "application/json")

        try:
            httpd = _DeadstarHTTPServer(("0.0.0.0", 443), Handler)
        except OSError as exc:
            raise RuntimeError(
                "A porta 443 está ocupada. Feche o programa que está usando a porta (IIS, outro "
                "servidor HTTPS ou uma instância antiga) e tente de novo."
            ) from exc
        context = __import__("ssl").SSLContext(__import__("ssl").PROTOCOL_TLS_SERVER)
        context.load_cert_chain(cert_path, key_path)
        httpd.socket = context.wrap_socket(httpd.socket, server_side=True)
        self.httpd = httpd
        self.thread = threading.Thread(target=httpd.serve_forever, kwargs={"poll_interval": 0.2}, daemon=True)
        self.thread.start()

    def stop(self) -> None:
        httpd = self.httpd
        self.httpd = None
        if httpd is not None:
            try:
                httpd.shutdown()
                httpd.server_close()
            except Exception:
                pass


DEADSTAR_PREPARE_PS1 = r"""$ErrorActionPreference = "Stop"
$hosts = Join-Path $env:SystemRoot "System32\drivers\etc\hosts"
$bak = Join-Path $PSScriptRoot "hosts.crispy.bak"
if (-not (Test-Path -LiteralPath $bak)) { Copy-Item -LiteralPath $hosts -Destination $bak -Force }
$content = ""
if (Test-Path -LiteralPath $hosts) {
  $content = [string](Get-Content -LiteralPath $hosts -Raw -ErrorAction SilentlyContinue)
}
foreach ($h in @("deadstar.club", "www.deadstar.club")) {
  if ($content -notmatch ("(?m)^\s*127\.0\.0\.1\s+" + [regex]::Escape($h) + "\s*$")) {
    Add-Content -LiteralPath $hosts -Value ("127.0.0.1 " + $h) -Encoding ASCII
  }
}
& certutil.exe -addstore -f Root (Join-Path $PSScriptRoot "certs\ca.crt") | Out-Null
if ($LASTEXITCODE -ne 0) { exit 9 }
exit 0
"""


def prepare_deadstar_system(deadstar_dir: str) -> None:
    """Instala hosts (deadstar.club -> 127.0.0.1) e o certificado local como confiavel (UAC)."""
    ensure_deadstar_certs(deadstar_dir)
    script_path = os.path.join(deadstar_dir, "prepare_deadstar.ps1")
    with open(script_path, "w", encoding="ascii", newline="\r\n") as handle:
        handle.write(DEADSTAR_PREPARE_PS1)
    quoted = "'" + script_path.replace("'", "''") + "'"
    command = (
        "try { $p = Start-Process -FilePath 'powershell.exe' -Verb RunAs -Wait -PassThru "
        "-WindowStyle Hidden -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File',"
        + quoted
        + "); exit $p.ExitCode } catch { exit 10 }"
    )
    try:
        result = subprocess.run(
            ["powershell.exe", "-NoProfile", "-Command", command],
            capture_output=True,
            text=True,
            timeout=120,
        )
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError("Tempo esgotado preparando o Deadstar (hosts/certificado).") from exc
    if result.returncode == 10:
        raise RuntimeError(
            "Aceite o pedido de administrador (UAC) para preparar o CS2 com o certificado local."
        )
    if result.returncode != 0:
        raise RuntimeError(
            "Não foi possível preparar o hosts/certificado do Deadstar (código %s)."
            % result.returncode
        )


DEADSTAR_RESTORE_PS1 = r"""$ErrorActionPreference = "Stop"
$hosts = Join-Path $env:SystemRoot "System32\drivers\etc\hosts"
if (Test-Path -LiteralPath $hosts) {
  $lines = @(Get-Content -LiteralPath $hosts -ErrorAction SilentlyContinue)
  $kept = @($lines | Where-Object { $_ -notmatch '(?i)\bdeadstar\.club\b' })
  if ($kept.Count -ne $lines.Count) {
    $text = ($kept -join "`r`n")
    if ($text.Length -gt 0) { $text += "`r`n" }
    [System.IO.File]::WriteAllText($hosts, $text, [System.Text.Encoding]::ASCII)
  }
}
try { & certutil.exe -delstore Root 05fb9bc3ccc41feff3e395500a6e0a30778f9ec3 2>$null | Out-Null } catch {}
try {
  Get-CimInstance Win32_Process -Filter "Name='CrispyLauncher.exe'" |
    Where-Object { $_.CommandLine -like '*--deadstar-server*' } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
} catch {}
exit 0
"""


def restore_deadstar_system(deadstar_dir: str) -> None:
    """Remove hosts (deadstar.club), o certificado local e o servidor do Deadstar (UAC)."""
    os.makedirs(deadstar_dir, exist_ok=True)
    script_path = os.path.join(deadstar_dir, "restore_deadstar.ps1")
    with open(script_path, "w", encoding="ascii", newline="\r\n") as handle:
        handle.write(DEADSTAR_RESTORE_PS1)
    quoted = "'" + script_path.replace("'", "''") + "'"
    command = (
        "try { $p = Start-Process -FilePath 'powershell.exe' -Verb RunAs -Wait -PassThru "
        "-WindowStyle Hidden -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File',"
        + quoted
        + "); exit $p.ExitCode } catch { exit 10 }"
    )
    try:
        result = subprocess.run(
            ["powershell.exe", "-NoProfile", "-Command", command],
            capture_output=True,
            text=True,
            timeout=120,
        )
    except subprocess.TimeoutExpired as exc:
        raise RuntimeError("Tempo esgotado restaurando o sistema.") from exc
    if result.returncode == 10:
        raise RuntimeError(
            "Aceite o pedido de administrador (UAC) para restaurar o hosts/certificado do Deadstar."
        )
    if result.returncode != 0:
        raise RuntimeError(
            "Não foi possível restaurar o hosts/certificado do Deadstar (código %s)."
            % result.returncode
        )
