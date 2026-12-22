# Crispy.exe (app global — CS2 + R6)

O único download do painel é o `Crispy.exe`. É ele que abre o cheat do jogo liberado pela key da conta: CS2 externo ou R6 (pacote + bypass). Ao abrir direto (duplo clique), mostra um painel de login com os dois cards (CS2 e R6); a key da conta deixa um deles desbloqueado com **Iniciar** e o outro bloqueado. O navegador não abre executáveis sozinho, então o painel do site também gera um **ticket assinado curto** e redireciona para `crispy://launch?ticket=...`. O `Crispy.exe` intercepta esse protocolo, valida o ticket no site e executa o fluxo do produto da licença.

## Fluxo

1. Cliente logado em `/conta` clica em **Iniciar CS2** ou **Iniciar R6** (só aparece o jogo da key da conta) — ou abre o `Crispy.exe` pelo atalho e entra com usuário/senha do site no painel do app.
2. `requestLaunchTicket` (server fn) valida a sessão web, confere ativa/não expirada/não congelada e emite um ticket HMAC-SHA256 com TTL de 5 minutos carregando o produto da licença (`prd`: `crispy` | `r6`). No app, `POST /api/public/panel/login` valida usuário/senha e devolve um token ECDSA com o produto, e `POST /api/public/panel/manifest` revalida esse token + licença no banco.
3. O navegador abre `crispy://launch?ticket=...` (ou o botão **Iniciar** do app chama o endpoint de manifesto).
4. `Crispy.exe`:
   - registra o protocolo em `HKCU\Software\Classes\crispy` a cada execução;
   - faz `POST /api/public/launcher/authorize` com o ticket;
   - o endpoint revalida o ticket, **consulta a licença real no banco** e confere que o produto dela bate com o ticket;
   - devolve o manifesto do jogo (cheat CS2 ou pacote R6 + bypass).
5. **Conta CRISPY (CS2)**:
   - baixa/atualiza `/downloads/cs2/Crispy.exe` (cheat externo, hash SHA-256 conferido) em `%LOCALAPPDATA%\Crispy\CS2`;
   - executa o cheat externo normalmente (sem UAC).
6. **Conta R6**:
   - baixa/atualiza `CrispyR6Bypass.exe` e o pacote `rcsr6.zip` em `%LOCALAPPDATA%\Crispy\R6`;
   - executa `CrispyR6Bypass.exe --game-dir "<pasta do RCSR6.exe>"` via `ShellExecuteW("runas")` — um UAC só.
7. `CrispyR6Bypass.exe` (elevado, sem console):
   - gera CA + certificado folha (`keyauth.win`, `api-worker.keyauth.win`) em `%LOCALAPPDATA%\Crispy\R6\bypass`;
   - instala a CA em `Root` via `certutil`, adiciona os hosts `203.0.113.10` com tag `# CrispyR6-bypass` e cria o IP loopback;
   - semeia `%APPDATA%\RCSR6\keys.dat` com uma key fake (backup em `keys.dat.crispy.bak`) para o auto-login do app;
   - sobe o servidor KeyAuth falso em `203.0.113.10:443`;
   - abre o `RCSR6.exe` e aplica o patch IL em `rcsr6.dll + 0x3ACF70 + 12` (`sigCheck`) por `WriteProcessMemory`;
   - aguarda o cheat fechar e desfaz hosts, IP, CA e `keys.dat`. O menu do cheat não é alterado.

## Arquivos

| Arquivo                | Função                                                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `crispy_launcher.py`   | App global: painel com login (CS2 + R6), registro do protocolo, autorização, download/verificação, UI de progresso e abertura de CS2 ou R6. |
| `r6_bypass_service.py` | Bypass silencioso do R6 (certificados, hosts, IP, KeyAuth falso, patch em memória, limpeza).                                                |
| `build.ps1`            | Compila `Crispy.exe` e `CrispyR6Bypass.exe` (PyInstaller onefile, sem console) em `public\downloads`.                                       |

## Build

```powershell
cd launcher
powershell -ExecutionPolicy Bypass -File .\build.ps1
```

Requisitos: Python 3.12 no PATH. O script instala `pyinstaller` e `cryptography` se faltarem. Saída:

- `public\downloads\Crispy.exe` (app global)
- `public\downloads\CrispyR6Bypass.exe`

O script imprime tamanho e SHA-256 de cada EXE. Depois de recompilar o `Crispy.exe`, atualize `CRISPY_APP` em `src/lib/games.ts`. Para builds offline use `-NoInstall`.

O cheat CS2 fica em `public\downloads\cs2\Crispy.exe` (fora do build; é baixado pelo app global).

## Variáveis de ambiente do site (Lovable / produção)

| Variável             | Default                                                                      | Uso                                                                                                                                                                                            |
| -------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LAUNCHER_SECRET`    | fallback `PAID_KEY_SECRET` → `FREE_KEY_SECRET` → `SUPABASE_SERVICE_ROLE_KEY` | Assina os tickets de lançamento.                                                                                                                                                               |
| `CS2_CHEAT_URL`      | `/downloads/cs2/Crispy.exe`                                                  | Cheat externo de CS2 baixado pelo app global.                                                                                                                                                  |
| `CS2_CHEAT_SHA256`   | `24c4fd1e…792cd3e` (build atual)                                             | Se definido, o app recusa o cheat com hash diferente.                                                                                                                                          |
| `CS2_CHEAT_VERSION`  | `1.0`                                                                        | Muda a chave de cache local do cheat CS2.                                                                                                                                                      |
| `R6_PACKAGE_URL`     | link direto do `rcsr6.zip` no Dropbox (`dl=1`)                               | ZIP do pacote `macro` (`RCSR6.exe`, `RCSR6.dll`, `CONFIG.json`).                                                                                                                               |
| `R6_PACKAGE_SHA256`  | `e0aa6716…fa388` (build atual)                                               | Se definido, o launcher recusa ZIP com hash diferente.                                                                                                                                         |
| `R6_PACKAGE_VERSION` | `1.0`                                                                        | Muda a chave de cache local: suba a versão para forçar redistribuição.                                                                                                                         |
| `R6_BYPASS_URL`      | `/downloads/CrispyR6Bypass.exe`                                              | URL do bypass compilado.                                                                                                                                                                       |
| `R6_BYPASS_SHA256`   | hash do build v1.0                                                           | Se definido, o launcher rebaixa o bypass quando o hash divergir. Recompile o bypass, gere o novo SHA-256 e atualize a env (ou `DEFAULT_BYPASS_SHA256` em `src/lib/launcher-ticket.server.ts`). |

URLs relativas são resolvidas contra a origem da requisição de `/api/public/launcher/authorize`. Também aceita URL absoluta (`https://...`) — use para hospedar o ZIP fora do repo.

## Pacote R6

O pacote tem ~126 MB e **não vai para o git**. O link padrão é o Dropbox publicado em `DEFAULT_PACKAGE_URL` (em `src/lib/launcher-ticket.server.ts`), com o SHA-256 do build atual em `DEFAULT_PACKAGE_SHA256`. Para trocar de host, defina `R6_PACKAGE_URL`/`R6_PACKAGE_SHA256`/`R6_PACKAGE_VERSION` no ambiente. O layout do ZIP pode ter o `RCSR6.exe` na raiz ou dentro de uma subpasta (ex.: `macro/`); o launcher encontra o executável em qualquer nível.

Se o link do Dropbox for revogado ou o arquivo mudar, gere um novo link com `dl=1` e atualize `DEFAULT_PACKAGE_URL`/`DEFAULT_PACKAGE_SHA256` (ou as envs).

Observação: um arquivo em `public/downloads` é estático e público por URL direta. Se quiser fechar o download só para quem tem ticket, sirva o ZIP por URL assinada de bucket privado e use `R6_PACKAGE_URL`.

## Manutenção

- **Patch do cheat**: o `sigCheck` é localizado por RVA fixo (`SIGCHECK_RVA`) e validado pelo prólogo (`SIGCHECK_PROLOGUE`). Se o `RCSR6.dll` mudar, o patch falha com segurança e o bypass encerra o processo (`rc=3`). Atualize as constantes em `r6_bypass_service.py` e recompile o bypass; suba `R6_BYPASS_SHA256` para forçar a troca nos clientes.
- **URL do site**: default `https://crispy-account-guardian.lovable.app`. Para testar local: `Crispy.exe --site http://localhost:3000 --ticket <ticket>` ou variável `CRISPY_SITE_URL`.
- **Logs**: `%LOCALAPPDATA%\Crispy\R6\logs\launcher.log` e `bypass.log`.
- **Remover registro**: `Crispy.exe --unregister`; `CrispyR6Bypass.exe --cleanup` remove hosts/IP/CA remanescentes.
- **UAC**: instalar CA em `Root`, editar `hosts` e criar endereço loopback exigem elevação. O launcher pede uma vez por sessão de jogo.

## Limitações conhecidas

- O bypass e o cheat são de terceiros/crackeados; o site controla só quem consegue baixar o pacote via ticket, não o conteúdo do cheat.
- O cheat é externo ao jogo; não há garantia de indetectabilidade em nenhum dos dois jogos.
- Antivírus/SmartScreen podem sinalizar executáveis PyInstaller sem assinatura comercial.
