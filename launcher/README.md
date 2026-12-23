# Launchers CRISPY

## CRISPY — launcher unificado (`CrispyLauncher.exe`)

Menu único em janela desktop (pywebview + WebView2, frameless 1440x810) para todas as contas do site. O código fica em `launcher/crispy_launcher.py` (backend) e `launcher/ui/` (HTML/CSS/JS + fontes + artes dos jogos).

### Fluxo

1. **Login**: o cliente abre o `CrispyLauncher.exe` e entra com usuário/senha do site. `POST /api/public/panel/login` valida a conta (ativa, não expirada, não congelada) e devolve um token ECDSA; a sessão é salva em `%LOCALAPPDATA%\CrispyLauncher\session.json`. No boot seguinte, `POST /api/public/panel/account` revalida o token.
2. **Painel**: grade com 8 jogos (CS2, Valorant, Fortnite, Rust, Apex Legends, Rainbow Six Siege, PUBG, Call of Duty). A conta tem key ativa de um jogo (`cs2` → produto `crispy`; `r6` → produto `r6`); o card desse jogo aparece como **LIBERADO** e os outros como **BLOQUEADO**.
3. **Escolha do jogo**: ao clicar no card, o launcher chama `POST /api/public/panel/check` com `{ token, game }`.
   - `allowed: false` → card treme e aparece o aviso "Bloqueado: sua conta não tem key ativa para este jogo."
   - `allowed: true` → abre a tela do jogo, com o botão **Injetar** e o tutorial de injeção daquele jogo (CS2 ou R6).
4. **Injetar**: chama `POST /api/public/panel/manifest` com `{ token, game }` e valida o SHA-256 dos arquivos:
   - **CS2**: baixa/atualiza `Crispy.exe` em `%LOCALAPPDATA%\CrispyLauncher\cs2\Crispy.exe`, chama `POST /api/public/panel/session` com `{ token, hwid: MachineGuid }` para receber um token assinado vinculado ao PC e abre o executável com `CRISPY_SESSION_TOKEN` — o Crispy valida a assinatura e conecta direto ao CS2, sem exibir o painel de login/key antigo. O menu do Crispy aparece durante o jogo.
   - **Fortnite** (somente conta com acesso total `all`): baixa/atualiza `fortnite-driver.sys`, `KDU.exe` (v1.5.1), `drv64.dll`, `fortnite-usermode.dll`, `offsets.ini`, `fortnite-loader.exe` e `fortnite-host.exe` em `%LOCALAPPDATA%\CrispyLauncher\fortnite\`. O driver precisa ser carregado **com o Fortnite/Easy Anti-Cheat fechado** (o EAC bloqueia o provider do KDU com o jogo aberto):
     - se o Isolamento do núcleo (HVCI / Memory Integrity) estiver ativo, eleva via UAC e grava `Enabled=0` em `HKLM\SYSTEM\CurrentControlSet\Control\DeviceGuard\Scenarios\HypervisorEnforcedCodeIntegrity` (se `Locked=1`, avisa que política bloqueia) e pede reinício;
     - após o reinício (HVCI desligado), eleva via UAC e executa `KDU.exe -prv 0 -map "<pasta>\fortnite-driver.sys"` para mapear o driver em memória (sem `testsigning`, sem certificado, sem serviço kernel), confirmando o device `\\.\{9D34BA10-62B3-42A4-9383-89C3721AE019}`; o KDU retorna `1` quando o shellcode executa, e falhas reais (ex.: `Unable to load vulnerable driver, NTSTATUS (0xC0000022)`) são extraídas do log `fortnite\driver-map.log` e mostradas na UI;
     - o driver mapeado permanece ativo até reiniciar o PC. Com ele carregado, o Fortnite aberto no lobby pode ser injetado: encerra um `fortnite-host.exe` antigo, executa `fortnite-loader.exe fortnite-usermode.dll "<pasta>\fortnite-host.exe"` (injeta a DLL por `LoadLibraryW` remoto no host neutro); a DLL acha o processo `FortniteClient-Win64-Shipping.exe` e abre o overlay. `Insert` abre/fecha o menu, `Delete` sai. Se o Fortnite estiver aberto antes do driver ser mapeado, o launcher pede para fechar o jogo, clicar em Injetar para carregar o driver e só depois abrir o Fortnite.
   - **R6**: baixa/atualiza `CrispyR6Bypass.exe` e o pacote `rcsr6.zip`, extrai `RCSR6.exe` em `%LOCALAPPDATA%\CrispyLauncher\r6\game` e executa `CrispyR6Bypass.exe --game-dir "<pasta do RCSR6.exe>" --expires-at "<licenseExpiresAt>"` via `ShellExecuteW("runas")` (um UAC só). O bypass (elevado, sem console):
     - gera CA + certificado folha (`keyauth.win`, `api-worker.keyauth.win`) em `%LOCALAPPDATA%\CrispyLauncher\r6\bypass`;
     - instala a CA em `Root` via `certutil`, adiciona os hosts `203.0.113.10` com tag `# CrispyR6-bypass` e cria o IP loopback;
     - semeia `%APPDATA%\RCSR6\keys.dat` com uma key fake (backup em `keys.dat.crispy.bak`) e esconde temporariamente `%APPDATA%\RCSR6\account.dat` (backup em `account.dat.crispy.bak`) para o RCSR6 iniciar direto no menu, sem a tela de login usuário/senha;
     - aplica o tema azul/preto do Crispy no menu do macro (`%APPDATA%\RCSR6\configs\*.json`: `ui["vr.colors"]` preset `blue`, `#3b82f6`/`#080b12`/`#0f1420`, e `ui["vr.theme5"]`; backup original único em `*.json.crispy.bak`);
     - sobe o servidor KeyAuth falso em `203.0.113.10:443`, devolvendo em `license` o `expiry` real da licença da conta e `success: false` em `init`/`license`/`check` depois de expirada;
     - abre o `RCSR6.exe`, aplica o patch IL em `rcsr6.dll + 0x3ACF70 + 12` (`sigCheck`) por `WriteProcessMemory`, traz a janela do RCSR6 para frente e renomeia o título das janelas visíveis do processo para `Crispy` via `SetWindowTextW` (mantido enquanto o jogo roda);
     - aguarda o cheat fechar; quando `licenseExpiresAt` chega, encerra o `RCSR6.exe` (árvore de processos) e desfaz hosts, IP, CA, `keys.dat` e `account.dat`. Se a licença já estiver expirada, nem abre o R6. O tema azul/preto permanece aplicado (o menu original do R6 não é alterado além das cores e do título da janela).
5. **Protocolo**: a cada execução o launcher registra `crispy://` em `HKCU\Software\Classes\crispy`. O botão **Iniciar R6** do site (`requestR6LaunchTicket`) abre `crispy://launch?ticket=...`; o launcher chama `POST /api/public/launcher/authorize`, revalida o ticket no banco e usa o manifesto R6 retornado.
6. **Minha conta / Configurações**: usuário, key ativa, expiração, status; servidor, versão e pasta de downloads.

### Arquivos

| Arquivo                    | Função                                                                                                      |
| -------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `crispy_launcher.py`       | Backend pywebview: login/check/manifest, downloads com SHA-256, extração do pacote R6, execução elevada, UI server local. |
| `ui/index.html`            | Estrutura das telas (login, painel, detalhe do jogo, conta, configurações).                                  |
| `ui/styles.css`            | Estilo CRISPY (`#05080F`, azul `#087BFF`, grade 4x2, cards liberados/bloqueados).                             |
| `ui/app.js`                | Render dos 8 jogos, verificação `/panel/check`, botão Injetar, tutorial por jogo, eventos de progresso.     |
| `ui/fonts/`, `ui/fonts.css`| Fontes Inter e Barlow Condensed locais (sem CDN).                                                           |
| `ui/assets/`               | Artes dos jogos e logo Crispy.                                                                              |
| `build.ps1`                | Compila `CrispyLauncher.exe`, `CrispyR6.exe` e `CrispyR6Bypass.exe` (PyInstaller onefile) em `public\downloads`. |
| `crispy_r6_panel.py`       | Painel R6 antigo (`CrispyR6.exe`), mantido por compatibilidade; tema azul/preto do Crispy.                   |
| `r6_bypass_service.py`     | Bypass do R6 (usado pelo launcher unificado e pelo painel antigo).                                           |

### Build

```powershell
cd launcher
powershell -ExecutionPolicy Bypass -File .\build.ps1
```

Requisitos: Python 3.12 no PATH, `pywebview`/`pythonnet` (incluídos no `build.ps1`). Saída em `public\downloads\`:

- `CrispyLauncher.exe` - 23.269.716 bytes, SHA-256 `3b4468f673ae4323bba2cb00c990a3e2edb55e9f36b2090a60987bb2304e713a` (ícone da logo Crispy, v1.1 com Valorant e trava de atualização)
- `Crispy.exe` — 13.708.800 bytes, SHA-256 `1252cd2d4cbe001321d745f6fa3afe56390de76d931bbf2015eaa628e6f38e54`
- `CrispyR6Bypass.exe` — 14.105.574 bytes, SHA-256 `186c740c5e9fb8510cd3a8598ae1fb3dfac256be3ecbc47db8e1da8f2f6f004c`
- `CrispyR6.exe` — painel R6 legado

Flags: `-NoInstall`, `-SkipCrispy`, `-SkipLauncher`, `-SkipBypass`.

O build do `CrispyLauncher.exe` usa `--add-data "ui;ui"`, `--hidden-import webview.platforms.edgechromium`, `--hidden-import clr`, `--collect-all webview/pythonnet/clr_loader` e `--icon "ui\assets\crispy-logo.ico"` (ícone da logo Crispy nos três executáveis; o `.ico` é gerado a partir de `ui\assets\crispy-logo.png` com tamanhos 16–256).

### Endpoints do site usados pelo launcher

- `POST /api/public/panel/login` — `{ username, password }` → `{ ok, token, user, product, licenseExpiresAt, unlockedGame }`
- `POST /api/public/panel/account` — `{ token }` → conta logada (revalidação de sessão)
- `POST /api/public/panel/check` — `{ token, game }` → `{ ok, allowed, game, user, product, licenseExpiresAt, message? }`
- `POST /api/public/panel/manifest` - `{ token, game? }` → manifesto do jogo (CS2: `cheatUrl`/`cheatSha256`/`cheatVersion`; BloodStrike: `cheatUrl`/`cheatSha256`/`cheatVersion`; R6: `packageUrl`/`packageSha256`/`packageVersion`/`bypassUrl`/`bypassSha256`; Fortnite: `driverUrl`/`driverSha256`/`kduUrl`/`kduSha256`/`kduDllUrl`/`kduDllSha256`/`dllUrl`/`dllSha256`/`offsetsUrl`/`offsetsSha256`/`loaderUrl`/`loaderSha256`/`hostUrl`/`hostSha256`/`packageVersion`)
- `POST /api/public/panel/session` — `{ token, hwid }` → token ECDSA de sessão do Crispy vinculado ao HWID do PC (somente contas CS2); usado para abrir o `Crispy.exe` já autenticado, sem tela de login/key
- `POST /api/public/launcher/authorize` — `{ ticket }` → ticket R6 de 5 minutos emitido pelo site

`401`/`403` (conta expirada, desativada ou congelada, ou sessão inválida) encerram a sessão e a UI volta ao login com a mensagem do servidor.

### Armazenamento local e manutenção

- Sessão: `%LOCALAPPDATA%\CrispyLauncher\session.json`
- Log: `%LOCALAPPDATA%\CrispyLauncher\logs\launcher.log`
- Downloads: `%LOCALAPPDATA%\CrispyLauncher\{cs2,r6,fortnite}`
- **URL do site**: default `https://cispycheats.site` (o dominio antigo `lovable.app` redireciona com 307 e o launcher segue o redirect). Para testar local: `CrispyLauncher.exe --site http://localhost:3000 [--ticket <ticket>]` ou variável `CRISPY_SITE_URL`.
- **Remover protocolo**: `CrispyLauncher.exe --unregister`.
- **Patch do cheat**: `sigCheck` é localizado por RVA fixo (`SIGCHECK_RVA`) e validado pelo prólogo (`SIGCHECK_PROLOGUE`). Se o `RCSR6.dll` mudar, o patch falha com segurança e o bypass encerra o processo (`rc=3`). Atualize as constantes em `r6_bypass_service.py` e recompile; suba `R6_BYPASS_SHA256` para forçar a troca nos clientes.

### Variáveis de ambiente no site

| Variável             | Default                                                                      | Uso                                                                                                                                                                                            |
| -------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LAUNCHER_SECRET`    | fallback `PAID_KEY_SECRET` → `FREE_KEY_SECRET` → `SUPABASE_SERVICE_ROLE_KEY` | Assina os tickets de lançamento.                                                                                                                                                               |
| `CS2_CHEAT_URL`      | `/downloads/Crispy.exe`                                                      | URL do executável de CS2.                                                                                                                                                                      |
| `CS2_CHEAT_SHA256`   | hash do build atual                                                          | Se definido, o launcher recusa arquivo com hash diferente.                                                                                                                                     |
| `CS2_CHEAT_VERSION`  | `1.0`                                                                        | Versão no manifesto do CS2.                                                                                                                                                                    |
| `R6_PACKAGE_URL`     | link direto do `rcsr6.zip` no Dropbox (`dl=1`)                               | ZIP do pacote `macro` (`RCSR6.exe`, `RCSR6.dll`, `CONFIG.json`).                                                                                                                               |
| `R6_PACKAGE_SHA256`  | `e0aa6716…fa388` (build atual)                                               | Se definido, o launcher recusa ZIP com hash diferente.                                                                                                                                         |
| `R6_PACKAGE_VERSION` | `1.0`                                                                        | Muda a chave de cache local: suba a versão para forçar redistribuição.                                                                                                                         |
| `R6_BYPASS_URL`      | `/downloads/CrispyR6Bypass.exe`                                              | URL do bypass compilado.                                                                                                                                                                       |
| `R6_BYPASS_SHA256`   | hash do build v1.0                                                           | Se definido, o launcher rebaixa o bypass quando o hash divergir. Recompile o bypass, gere o novo SHA-256 e atualize a env (ou `DEFAULT_BYPASS_SHA256` em `src/lib/launcher-ticket.server.ts`). |
| `FORTNITE_DRIVER_URL` / `FORTNITE_DRIVER_SHA256` | `/downloads/fortnite/fortnite-driver.sys` + hash do build | Driver KM sem imports, mapeado em memória pelo KDU (sem test signing). |
| `FORTNITE_KDU_URL` / `FORTNITE_KDU_SHA256` | `/downloads/fortnite/KDU.exe` + hash do build | Kernel Driver Utility v1.5.1 (mapper). |
| `FORTNITE_KDU_DLL_URL` / `FORTNITE_KDU_DLL_SHA256` | `/downloads/fortnite/drv64.dll` + hash do build | Banco de providers do KDU (inclui o driver Intel NAL usado por padrão). |
| `FORTNITE_DLL_URL` / `FORTNITE_DLL_SHA256` | `/downloads/fortnite/fortnite-usermode.dll` + hash do build | DLL do cheat (overlay DX11/ImGui + ESP/aimbot). |
| `FORTNITE_OFFSETS_URL` / `FORTNITE_OFFSETS_SHA256` | `/downloads/fortnite/offsets.ini` + hash do build | Perfil de offsets 44.10 (CL-61568780). |
| `FORTNITE_LOADER_URL` / `FORTNITE_LOADER_SHA256` | `/downloads/fortnite/fortnite-loader.exe` + hash do build | Injetor `LoadLibraryW` remoto em host neutro. |
| `FORTNITE_HOST_URL` / `FORTNITE_HOST_SHA256` | `/downloads/fortnite/fortnite-host.exe` + hash do build | Processo host neutro que carrega a DLL do overlay. |
| `FORTNITE_PACKAGE_VERSION` | `1.0` | Versão exibida no manifesto do Fortnite. |

URLs relativas são resolvidas contra a origem da requisição de `/api/public/panel/manifest`/`/api/public/launcher/authorize`. Também aceita URL absoluta (`https://...`) — use para hospedar o ZIP fora do repo.

### Pacote R6

O pacote tem ~126 MB e **não vai para o git**. O link padrão é o Dropbox publicado em `DEFAULT_PACKAGE_URL` (em `src/lib/launcher-ticket.server.ts`), com o SHA-256 do build atual em `DEFAULT_PACKAGE_SHA256`. Para trocar de host, defina `R6_PACKAGE_URL`/`R6_PACKAGE_SHA256`/`R6_PACKAGE_VERSION` no ambiente. O layout do ZIP pode ter o `RCSR6.exe` na raiz ou dentro de uma subpasta (ex.: `macro/`); o launcher encontra o executável em qualquer nível.

Se o link do Dropbox for revogado ou o arquivo mudar, gere um novo link com `dl=1` e atualize `DEFAULT_PACKAGE_URL`/`DEFAULT_PACKAGE_SHA256` (ou as envs).

Observação: um arquivo em `public/downloads` é estático e público por URL direta. Se quiser fechar o ZIP só para quem tem ticket, sirva por URL assinada de bucket privado e use `R6_PACKAGE_URL`.

### Limitações conhecidas

- O bypass e o cheat são de terceiros/crackeados; o site controla só quem recebe o manifesto via token/ticket, não o conteúdo do cheat.
- O cheat é externo ao jogo; não há garantia de indetectabilidade em nenhum dos dois jogos.
- Antivírus/SmartScreen podem sinalizar executáveis PyInstaller sem assinatura comercial.
