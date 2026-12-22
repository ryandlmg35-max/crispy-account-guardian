# language: PowerShell 7+, file: launcher/build.ps1, target: Windows 10/11 x64
# Compila CrispyLauncher.exe e CrispyR6Bypass.exe com PyInstaller (onefile, sem console)
# e copia os executaveis para public\downloads (ou para a pasta indicada em -OutDir).
param(
  [string]$OutDir = (Join-Path (Split-Path -Parent $PSScriptRoot) "public\downloads"),
  [switch]$NoInstall,
  [switch]$SkipLauncher,
  [switch]$SkipBypass
)

$ErrorActionPreference = "Stop"
$here = $PSScriptRoot
Set-Location $here

function Resolve-Python {
  if (Get-Command py -ErrorAction SilentlyContinue) { return "py" }
  if (Get-Command python -ErrorAction SilentlyContinue) { return "python" }
  throw "Python 3 nao encontrado no PATH."
}

$python = Resolve-Python
function Invoke-Python {
  param([string[]]$Arguments)
  if ($python -eq "py") {
    & py -3 @Arguments
  } else {
    & python @Arguments
  }
  if ($LASTEXITCODE -ne 0) { throw "Falha no comando python: $($Arguments -join ' ')" }
}

if (-not $NoInstall) {
  Write-Host "==> Instalando/atualizando PyInstaller e cryptography"
  Invoke-Python @("-m", "pip", "install", "--upgrade", "--disable-pip-version-check", "pyinstaller", "cryptography")
}

$work = Join-Path $here ".build"
$dist = Join-Path $here "dist"
New-Item -ItemType Directory -Force -Path $work, $dist, $OutDir | Out-Null

if (-not $SkipBypass) {
  Write-Host "==> Compilando CrispyR6Bypass.exe"
  $bypassArgs = @(
    "-m", "PyInstaller",
    "--noconfirm", "--clean",
    "--onefile", "--noconsole",
    "--name", "CrispyR6Bypass",
    "--distpath", $dist,
    "--workpath", (Join-Path $work "bypass"),
    "--specpath", $work,
    "--collect-all", "cryptography",
    (Join-Path $here "r6_bypass_service.py")
  )
  Invoke-Python $bypassArgs
  Copy-Item -Force (Join-Path $dist "CrispyR6Bypass.exe") (Join-Path $OutDir "CrispyR6Bypass.exe")
}

if (-not $SkipLauncher) {
  Write-Host "==> Compilando CrispyLauncher.exe"
  $launcherArgs = @(
    "-m", "PyInstaller",
    "--noconfirm", "--clean",
    "--onefile", "--noconsole",
    "--name", "CrispyLauncher",
    "--distpath", $dist,
    "--workpath", (Join-Path $work "launcher"),
    "--specpath", $work,
    "--hidden-import", "tkinter",
    "--hidden-import", "tkinter.ttk",
    (Join-Path $here "crispy_launcher.py")
  )
  Invoke-Python $launcherArgs
  Copy-Item -Force (Join-Path $dist "CrispyLauncher.exe") (Join-Path $OutDir "CrispyLauncher.exe")
}

Write-Host ""
Write-Host "Build concluido. Arquivos em $OutDir"
Get-ChildItem -Path $OutDir -Filter "Crispy*.exe" |
  ForEach-Object {
    $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName).Hash.ToLower()
    [PSCustomObject]@{
      File   = $_.Name
      Bytes  = $_.Length
      SHA256 = $hash
    }
  } |
  Format-Table -AutoSize
