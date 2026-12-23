# Jogos separados + launcher unificado CRISPY

## O que mudou no site

- `src/lib/games.ts`: catálogo de jogos (`cs2`, `r6`, `bloodstrike` e `valorant`), produto de cada jogo (`"crispy"` / `"r6"` / `"bloodstrike"` / `"valorant"`), prefixo das keys (`CRISPY-`, `R6-`, `BS-` e `VAL-`), normalização/detecção de key, `productForPanelGame` e `LAUNCHER_DOWNLOAD` (`CrispyLauncher.exe`, único botão de download do site, na aba Download).
- **Keys por jogo (sem migração)**:
  - `keys.functions.ts` aceita `game` (`cs2` | `r6` | `bloodstrike` | `valorant`) e gera keys com o prefixo correspondente.
  - `license-key-form-dialog.tsx` tem seletor de jogo; `license-keys-panel.tsx` mostra um badge CS2/R6/BS/VAL em cada key.
  - `registration.functions.ts` define `license_users.product` pelo prefixo da key (`R6-` → `r6`, `BS-` → `bloodstrike`, `VAL-` → `valorant`, resto → `crispy`).
  - `account.server.ts` / `auth-token.server.ts` / `public-auth.server.ts` / `heartbeat.ts` carregam o produto da conta no token (`prd`: `crispy` | `r6` | `bloodstrike` | `valorant`).
  - Resgate de key (`redeemAccountKeyByToken`) só aceita key do mesmo jogo da conta — uma conta de CS2 recusa key R6 e vice-versa. Conta criada sem key (produto sentinela `none`) pode resgatar key de qualquer jogo (inclusive grátis `R6H-`/`BSH-`/`VALH-`), que define o produto e o prazo da conta e devolve um token novo.
- `/criar-conta` aceita cadastro **com ou sem key**: sem key a conta é criada com produto `none`, entra no painel do site normalmente, mas não libera jogos, não loga no launcher e não baixa o `CrispyLauncher.exe` até resgatar uma key grátis ou paga. O download do launcher (`requestLauncherDownload` e `/api/public/launcher-download?token=...`) exige conta com key ativa (grátis conta) ou o e-mail do dono com acesso total.
  - **Trava de PC da key grátis**: o fingerprint do navegador (FRL-P-, FRL-E-) só barra o resgate casual; o bloqueio forte é pelo **HWID do launcher**. O resgate da key grátis grava `FRL-K-` (marcador da key), o cadastro com key grátis grava `FRL-U-<licenseId>` (conta trial) e o primeiro login no launcher/CS2 grava `FRL-H-<hash(hwid)>` com `used_by` da conta. Outra conta trial tentando o mesmo HWID recebe "Este PC já usou a key gratuita de teste" (`issuePanelCs2Session` e `performLicenseLogin`). Contas criadas antes dessa trava não têm os marcadores e precisam ser removidas/desativadas no admin.
- Key grátis (`FRL-`) cobre CS2 (`CRISPY-`, 1 dia), R6 (`R6H-`), BloodStrike (`BSH-`) e Valorant (`VALH-`, 3 horas); `/criar-conta` detecta o prefixo da key, troca o badge e orienta o fluxo do jogo.
- **Painel `/conta`**:
  - Aba inicial **Jogos** (`src/components/game-hub.tsx`): CS2, R6, BloodStrike e Valorant com arte própria, jogo da conta desbloqueado e os outros bloqueados; o botão de download aponta para o **launcher único** (`CrispyLauncher.exe`).
  - Aba **Baixar cheat** (`DownloadsPanel` em `conta.tsx`): cartão único do **CRISPY**, com versão/tamanho/SHA-256 do `CrispyLauncher.exe`, passo a passo e botão **Iniciar R6** via ticket para contas R6.
- **Admin**: `license-form-dialog.tsx` permite criar conta já como CS2, R6, BloodStrike ou Valorant; `painel.tsx` mostra o jogo da conta.

## Launcher unificado (CRISPY)

Código em `launcher/crispy_launcher.py` + `launcher/ui/` (veja `launcher/README.md`).

- `CrispyLauncher.exe` (22,2 MB, SHA-256 `22deccb2…e83e297`) — janela desktop em pywebview (WebView2) com o menu único:
  1. **Login** com usuário/senha do site (`POST /api/public/panel/login`). A sessão fica salva em `%LOCALAPPDATA%\CrispyLauncher\session.json` e é revalidada no boot por `POST /api/public/panel/account`.
  2. **Painel** com 9 jogos (CS2, BloodStrike, Valorant, Fortnite, Rust, Apex Legends, Rainbow Six Siege, PUBG e Call of Duty). A conta tem uma key ativa de um jogo (`crispy`, `r6`, `bloodstrike` ou `valorant`); o card desse jogo aparece **LIBERADO** e os demais **BLOQUEADO** (exceto Fortnite, Rust, Apex, PUBG e COD, que ainda não têm injeção).
  3. Ao clicar num jogo, o launcher chama `POST /api/public/panel/check` com `{token, game}`. Se `allowed` for `false`, o card treme e aparece o aviso de bloqueado; se `true`, abre a tela do jogo.
  4. **Tela do jogo**: botão **Injetar** + barra de progresso + tutorial curto de como injetar aquele jogo.
  5. **Injetar** chama `POST /api/public/panel/manifest` com `{token, game}`:
     - **CS2**: baixa/atualiza `Crispy.exe` (valida SHA-256) em `%LOCALAPPDATA%\CrispyLauncher\cs2`, pede a `POST /api/public/panel/session` um token assinado para o HWID da máquina e abre o executável com `CRISPY_SESSION_TOKEN`; o Crispy valida o token e conecta direto ao CS2, sem o painel de login/key antigo.
     - **BloodStrike**: baixa/atualiza `BloodStrikePro_nokey.exe` (valida SHA-256) em `%LOCALAPPDATA%\CrispyLauncher\bloodstrike` e o executa elevado via `ShellExecuteW("runas")` (UAC); o cheat abre já aguardando o `BloodStrike.exe` e injeta sozinho quando o jogo inicia.
- **Valorant**: baixa/atualiza `valorant_patched.exe` (valida SHA-256) em `%LOCALAPPDATA%\CrispyLauncher\valorant` e o executa elevado via `ShellExecuteW("runas")` (UAC); o cheat abre com a key predefinida preenchida — o cliente clica em entender e o menu abre. Antes, desative antivírus/HVCI e deixe o Vanguard offline; no jogo, configure a cor dos bonecos (ESP) para roxo.
     - **R6**: baixa/atualiza `CrispyR6Bypass.exe` e o pacote `rcsr6.zip` (Dropbox, valida SHA-256), extrai o `RCSR6.exe` em `%LOCALAPPDATA%\CrispyLauncher\r6\game` e executa o bypass via `ShellExecuteW("runas")` (UAC) passando `--expires-at <licenseExpiresAt>`; o bypass inicia o RCSR6 direto no menu e **fecha o RCSR6 automaticamente quando a licença expira** (watchdog + `check` do KeyAuth falso retornando falha); se a licença já estiver expirada, nem abre o R6.
  6. **Minha conta** mostra usuário, key ativa, expiração e status; **Configurações** mostra servidor, versão e pasta de downloads.
- O launcher também continua aceitando `crispy://launch?ticket=...` / `--ticket` e registra o protocolo `crispy://` em `HKCU\Software\Classes\crispy` a cada execução (para o botão **Iniciar R6** do site).
- Acesso total é exclusivo do e-mail do dono (`ryandlmg35@gmail.com`), fixo em `src/lib/panel-access.ts`: não há variável de ambiente nem senha no código. A conta precisa existir em `license_users` com senha própria. Essa conta vê todos os cards do launcher **LIBERADO**, o painel `/conta` mostra os jogos desbloqueados e tanto o CS2 (sessão assinada) quanto o R6 (manifesto/ticket) funcionam independente do produto original da key.
- O app usa `PANEL_CLIENT_HWID = "panel-client"` no token do painel, sem interferir no HWID do cheat CS2.
- Tokens assinados carregam `exp` (rejeitado no relógio ao expirar) e a claim `phv` (impressão digital do hash de senha): trocar/resetar a senha invalida imediatamente todas as sessões antigas.
- `POST /api/public/panel/session` vincula o HWID do CS2 uma única vez (write-once): se a conta já tem outro HWID, devolve 403 e a troca exige reset no painel admin (`resetLicenseHwid`).
- Login, cadastro, resgate de key e key grátis têm rate limit por IP/usuário via ledger `FRL-R-` na tabela `license_keys` (oculto do admin e rejeitado em cadastro/resgate).

### Endpoints do painel (públicos, JSON)

| Rota                                | Corpo                              | Devolve                                                                                   |
| ----------------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------- |
| `POST /api/public/panel/login`      | `{ username, password, launcherVersion }` | `{ ok, token, user, product, licenseExpiresAt, unlockedGame }` ou erro                   |
| `POST /api/public/panel/account`    | `{ token, launcherVersion }`      | Conta logada: `user`, `product`, `licenseExpiresAt`, `unlockedGame`                        |
| `POST /api/public/panel/check`      | `{ token, game, launcherVersion }` | `{ ok, allowed, game, user, product, licenseExpiresAt, message? }`                         |
| `POST /api/public/panel/manifest`   | `{ token, game?, launcherVersion }` | Manifesto de download do jogo (CS2: `cheatUrl`; R6: `packageUrl`, `bypassUrl`, hashes)     |
| `POST /api/public/panel/session`    | `{ token, hwid, launcherVersion }` | Token ECDSA do Crispy vinculado ao HWID do PC (somente CS2), para injeção direta sem login |
| `POST /api/public/launcher/authorize` | `{ ticket, launcherVersion }`   | Revalida ticket HMAC de 5 min e devolve manifesto R6 (compatível com o fluxo do site)      |
| `GET /api/public/launcher/version`  | `?version=1.1`                     | `{ version, minVersion, updateRequired, message?, downloadUrl, siteUrl }`                  |
| `POST /api/public/launcher/update`  | `{ token?, launcherVersion? }`     | Link assinado do `CrispyLauncher.exe` novo (conta com key ativa) ou erro 403/503          |

Erros de licença (conta desativada, expirada ou congelada) retornam `ok: false` com a mensagem; `401`/`403` encerram a sessão do launcher e voltam para o login.

### Trava de launcher antigo (atualização obrigatória)

- O launcher envia `launcherVersion: APP_VERSION` em toda chamada `/api/public/panel/*` e `/api/public/launcher/authorize`. O servidor (`src/lib/launcher-version.ts`) aceita versão `>=` à mínima — `LAUNCHER_MIN_VERSION` ou `LAUNCHER_DOWNLOAD.version` de `src/lib/games.ts`.
- Versão ausente (launcher antigo) ou menor que a mínima recebe HTTP `426` com `{ ok: false, launcherOutdated: true, message, minVersion, currentVersion, downloadUrl, siteUrl }`. O `/api/public/panel/account` também bloqueia logo no boot.
- No boot o launcher consulta `GET /api/public/launcher/version`; se `updateRequired` vier `true`, a tela de login some e aparece a tela **Atualização obrigatória** com a mensagem, versões (sua/nova) e os botões **Baixar launcher atualizado** (pede o link assinado em `POST /api/public/launcher/update` e abre no navegador; exige conta com key ativa) e **Abrir o site**.
- Para forçar todo mundo a atualizar ao publicar um launcher novo: recompile com `launcher/build.ps1`, suba o `CrispyLauncher.exe` novo e suba `LAUNCHER_DOWNLOAD.version` em `src/lib/games.ts` (ou defina `LAUNCHER_MIN_VERSION` no ambiente) para a versão do build novo. O `APP_VERSION` do `crispy_launcher.py` precisa bater com a versão mínima.

### Publicar atualização de cheat pelo painel (sem republicar o site)

- O `/painel` admin tem a seção **Atualizações de cheats** (`src/components/cheat-releases-panel.tsx`): escolhe o jogo, a versão nova e o(s) arquivo(s). O navegador calcula o SHA-256, envia o arquivo direto para o bucket privado (`updates/<jogo>/<versao>/<sha10>-<arquivo>`) com URL assinada de upload e depois chama `publishCheatReleaseFromPanel`.
- O servidor grava o manifesto em `cheat-releases.json` no mesmo bucket (`src/lib/cheat-releases.server.ts`). `buildPanelManifestLive` lê esse JSON (cache de 10 s) e aplica os campos sobre as variáveis de ambiente/padrões do código: **painel > env > padrão**.
- `/api/public/panel/manifest`, `/api/public/launcher/authorize` e `/api/public/versions` usam o manifesto live. O launcher já valida `cheatSha256`/`packageSha256`/`bypassSha256` e baixa sozinho no próximo **Injetar**; o bot do Discord vê a versão/hash mudar em `/api/public/versions` e anuncia no `↕️update`.
- R6 e Fortnite aceitam atualização parcial (só o arquivo que mudou; os demais campos continuam os da entrada anterior ou os padrões). CS2, BloodStrike e Valorant exigem o executável principal (`Crispy.exe`, `BloodStrikePro_nokey.exe`, `valorant_patched.exe`). O botão **Restaurar padrão** remove o override daquele jogo. O bot do Discord também acompanha `valorant` em `/api/public/versions` e no comando `/atualizacao`.
- Uploads novos vão para `updates/...` dentro do bucket `PRIVATE_DOWNLOADS_BUCKET` (não dependem de `public/downloads/` nem de rebuild do site).

## Launcher R6 legado e bypass

- `CrispyR6.exe` (11,5 MB) — painel antigo do R6, mantido em `public/downloads/` por compatibilidade; tema azul/preto e janela `Crispy`.
- `CrispyR6Bypass.exe` (14,1 MB) — bypass silencioso: CA local + hosts + IP loopback, servidor KeyAuth falso em `203.0.113.10:443` (com o `expiry` real da licença), `keys.dat` fake, `account.dat` escondido temporariamente (inicia direto no menu, sem tela de login), tema azul/preto do Crispy aplicado no menu do macro RCSR6 (configs `*.json`, backup `*.crispy.bak`), título da janela renomeado para `Crispy`, patch `sigCheck` em memória, fechamento automático do RCSR6 quando a licença expira e limpeza ao fechar o R6. É o mesmo bypass usado pelo **Injetar** do R6 no launcher unificado.
- `Crispy.exe` (13,0 MB) — cheat externo de CS2, baixado pelo **Injetar** do CS2 e aberto já autenticado pelo token do launcher (sem tela de login/key).
- Todos compilados em `public/downloads/`. Para recompilar: `powershell -ExecutionPolicy Bypass -File .\launcher\build.ps1` (ou `-SkipCrispy`, `-SkipLauncher`, `-SkipBypass`, `-NoInstall`).

## Variáveis de ambiente

| Variável             | Default                                          | Observação                                                                      |
| -------------------- | ------------------------------------------------ | ------------------------------------------------------------------------------- |
| `LAUNCHER_SECRET`    | fallback service role                           | Recomendado definir um valor próprio e estável em produção.                     |
| `LAUNCHER_MIN_VERSION` | versão de `LAUNCHER_DOWNLOAD` em `games.ts`   | Versão mínima aceita pelo servidor; launchers abaixo dela ficam travados (426). |
| `TURNSTILE_SECRET_KEY` | opcional                                        | Quando definido, o resgate grátis exige o token do Turnstile. Sem ele, segue só com rate limit. |
| `PRIVATE_DOWNLOADS_BUCKET` | vazio (mantém URLs estáticas)               | Bucket privado do Supabase Storage com os arquivos de `downloads/`. Quando definido, o manifesto entrega URLs assinadas de 5 min via `/api/public/download`. |
| `DOWNLOAD_SIGNING_SECRET` | fallback `LAUNCHER_SECRET`/service role      | Segredo do HMAC dos links de download assinados.                                 |
| `CS2_CHEAT_URL`      | `/downloads/Crispy.exe`                          | URL do executável de CS2 baixado pelo launcher.                                 |
| `CS2_CHEAT_SHA256`   | hash do build atual                             | Se o arquivo mudar, atualize para o launcher rebaixar.                          |
| `CS2_CHEAT_VERSION`  | `1.0`                                            | Versão reportada no manifesto do CS2.                                           |
| `BLOODSTRIKE_CHEAT_URL` | `/downloads/bloodstrike/BloodStrikePro_nokey.exe` | Executável nokey do BloodStrike baixado pelo launcher.                       |
| `BLOODSTRIKE_CHEAT_SHA256` | `b883b7c6…76bf3` (build 1.2, ESP Neon + menu Crispy) | Hash validado antes de abrir o BloodStrikePro.                       |
| `BLOODSTRIKE_CHEAT_VERSION` | `1.2`                                      | Versão reportada no manifesto do BloodStrike.                                   |
| `VALORANT_CHEAT_URL` | `/downloads/valorant/valorant_patched.exe` | Executável do Valorant (key predefinida) baixado pelo launcher.                |
| `VALORANT_CHEAT_SHA256` | `e2b61bfe…96a10` (build 1.0)            | Hash validado antes de abrir o Valorant.                                        |
| `VALORANT_CHEAT_VERSION` | `1.0`                                   | Versão reportada no manifesto do Valorant.                                      |
| `R6_PACKAGE_URL`     | link direto do `rcsr6.zip` no Dropbox (`dl=1`)  | ZIP com `RCSR6.exe`, `RCSR6.dll`, `CONFIG.json` (~126 MB). **Não está no git.** |
| `R6_PACKAGE_SHA256`  | `e0aa6716…fa388` (build atual)                  | O launcher valida o ZIP antes de extrair.                                       |
| `R6_PACKAGE_VERSION` | `1.0`                                            | Suba a cada pacote novo para invalidar o cache local.                           |
| `R6_BYPASS_URL`      | `/downloads/CrispyR6Bypass.exe`                  | Já existe em `public/downloads`.                                                |
| `R6_BYPASS_SHA256`   | hash do build v1.0 embutido                     | Atualize ao recompilar o bypass.                                                |

## Para funcionar em produção

1. O pacote `rcsr6.zip` já está publicado no Dropbox (link padrão em `src/lib/launcher-ticket.server.ts`, com `dl=1`, e SHA-256 embutido). Se trocar de host, defina `R6_PACKAGE_URL`/`R6_PACKAGE_SHA256`/`R6_PACKAGE_VERSION` no ambiente do Lovable. O ZIP pode ter os arquivos na raiz ou dentro de uma subpasta `macro/`.
2. Opcional (recomendado para endurecer): `LAUNCHER_SECRET`, `FREE_KEY_SECRET`, `PAID_KEY_SECRET`, `TURNSTILE_SECRET_KEY` + `VITE_TURNSTILE_SITE_KEY`. Sem eles o site usa os fallbacks/limites já existentes.
3. Para proteger os binários: criar um bucket privado no Supabase Storage (ex.: `crispy-private`), subir os arquivos de `public/downloads/` mantendo os caminhos relativos e definir `PRIVATE_DOWNLOADS_BUCKET` + `DOWNLOAD_SIGNING_SECRET`. Enquanto o bucket não existir, o manifesto continua apontando para `/downloads/...` (compatibilidade com launchers antigos).
4. Fazer **Publish / Update** no Lovable depois do push.
4. Testar: gerar uma key no admin → criar conta em `/criar-conta` com essa key → em `/conta`, baixar o **CrispyLauncher.exe** → abrir, entrar com usuário/senha do site → o jogo da conta aparece liberado e os outros bloqueados → clicar no jogo liberado → **Injetar** → CS2 baixa o `Crispy.exe` e conecta direto ao jogo com a key da conta, sem pedir login novamente; R6 baixa pacote + bypass, pede UAC e abre o RCSR6.

## Observações

- O bypass é baseado no `bypass.py` fornecido em `Downloads\rcsr6_bypass` (mesmo KeyAuth falso, mesmos hosts, mesmo RVA/offset de `sigCheck` em `rcsr6.dll`). Se o cheat atualizar a DLL, o patch falha com segurança e encerra o processo; atualize `SIGCHECK_RVA`/`SIGCHECK_PROLOGUE` em `launcher/r6_bypass_service.py` e recompile.
- O clean-up (hosts, IP, CA, `keys.dat`, `account.dat`) roda ao fechar o R6. Use `CrispyR6Bypass.exe --cleanup` se algo ficar para trás.
- Com `PRIVATE_DOWNLOADS_BUCKET` configurado, os manifestos usam links assinados de 5 minutos (`/api/public/download?token=...`) que redirecionam para uma signed URL curta do bucket privado. Sem bucket, os arquivos em `public/downloads` continuam públicos por URL direta (inclusive `CrispyLauncher.exe`) — remova-os de `public/` somente depois de subir tudo ao bucket privado.
- `CrispyR6Bypass.exe` novo só inicia com `--expires-at` válido e não presente (fail-closed); os launchers enviam a expiração real da licença ou a data sentinela para contas lifetime. Os binários em `public/downloads` só passam a valer essa regra após recompilar com `launcher/build.ps1`.
- O cheat é externo ao jogo; não há garantia de indetectabilidade.
