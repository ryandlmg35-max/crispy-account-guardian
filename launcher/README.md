# CrispyR6 (painel do cheat R6)

Painel local do cheat de Rainbow Six Siege, no mesmo estilo do `Crispy.exe` de CS2. Ao abrir (duplo clique) mostra a tela de login com usuário e senha do site; se a conta for R6, entra no painel do R6 com o botão **Iniciar R6**. O navegador não abre `RCSR6.exe` sozinho, então o painel do site também gera um **ticket assinado curto** e redireciona para `crispy://launch?ticket=...`. O `CrispyR6.exe` intercepta esse protocolo, valida o ticket no site, prepara o pacote e executa o bypass elevado antes de abrir o cheat.

## Fluxo

1. Cliente R6 abre o `CrispyR6.exe` e entra com usuário/senha do site — ou, logado em `/conta`, clica em **Iniciar R6**.
2. No painel do app, `POST /api/public/panel/login` valida usuário/senha, confere que a conta é do produto `r6` (ativa, não expirada, não congelada) e devolve um token ECDSA; o botão **Iniciar R6** chama `POST /api/public/panel/manifest` com esse token. No site, `requestR6LaunchTicket` emite um ticket HMAC-SHA256 (TTL de 5 minutos) e abre `crispy://launch?ticket=...`.
3. O navegador abre `crispy://launch?ticket=...` (quando iniciado pelo site).
4. `CrispyR6.exe`:
   - registra o protocolo em `HKCU\Software\Classes\crispy` a cada execução;
   - no modo ticket, faz `POST /api/public/launcher/authorize` com o ticket; o endpoint revalida o ticket e **consulta a licença real no banco** (produto R6, ativa, não congelada, não expirada);
   - baixa/atualiza `CrispyR6Bypass.exe` e o pacote `rcsr6.zip` em `%LOCALAPPDATA%\Crispy\R6`;
   - executa `CrispyR6Bypass.exe --game-dir "<pasta do RCSR6.exe>"` via `ShellExecuteW("runas")` — um UAC só.
5. `CrispyR6Bypass.exe` (elevado, sem console):
   - gera CA + certificado folha (`keyauth.win`, `api-worker.keyauth.win`) em `%LOCALAPPDATA%\Crispy\R6\bypass`;
   - instala a CA em `Root` via `certutil`, adiciona os hosts `203.0.113.10` com tag `# CrispyR6-bypass` e cria o IP loopback;
   - semeia `%APPDATA%\RCSR6\keys.dat` com uma key fake (backup em `keys.dat.crispy.bak`) para o auto-login do app;
   - sobe o servidor KeyAuth falso em `203.0.113.10:443`;
   - abre o `RCSR6.exe` e aplica o patch IL em `rcsr6.dll + 0x3ACF70 + 12` (`sigCheck`) por `WriteProcessMemory`;
   - aguarda o cheat fechar e desfaz hosts, IP, CA e `keys.dat`. O menu do cheat não é alterado.

## Arquivos

| Arquivo                | Função                                                                                                       |
| ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| `crispy_launcher.py`   | Painel do Crispy R6: login, autorização, download/verificação, UI de progresso e execução elevada do bypass. |
| `r6_bypass_service.py` | Bypass silencioso (certificados, hosts, IP, KeyAuth falso, patch em memória, limpeza).                       |
| `build.ps1`            | Compila `CrispyR6.exe` e `CrispyR6Bypass.exe` (PyInstaller onefile, sem console) em `public\downloads`.      |

## Build

```powershell
cd launcher
powershell -ExecutionPolicy Bypass -File .\build.ps1
```

Requisitos: Python 3.12 no PATH. O script instala `pyinstaller` e `cryptography` se faltarem. Saída:

- `public\downloads\CrispyR6.exe`
- `public\downloads\CrispyR6Bypass.exe`

O script imprime tamanho e SHA-256 de cada EXE. Para builds offline use `-NoInstall`.

## Variáveis de ambiente do site (Lovable / produção)

| Variável             | Default                                                                      | Uso                                                                                                                                                                                            |
| -------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `LAUNCHER_SECRET`    | fallback `PAID_KEY_SECRET` → `FREE_KEY_SECRET` → `SUPABASE_SERVICE_ROLE_KEY` | Assina os tickets de lançamento.                                                                                                                                                               |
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
- **URL do site**: default `https://crispy-account-guardian.lovable.app`. Para testar local: `CrispyR6.exe --site http://localhost:3000 --ticket <ticket>` ou variável `CRISPY_SITE_URL`.
- **Logs**: `%LOCALAPPDATA%\Crispy\R6\logs\launcher.log` e `bypass.log`.
- **Remover registro**: `CrispyR6.exe --unregister`; `CrispyR6Bypass.exe --cleanup` remove hosts/IP/CA remanescentes.
- **UAC**: instalar CA em `Root`, editar `hosts` e criar endereço loopback exigem elevação. O launcher pede uma vez por sessão de jogo.

## Limitações conhecidas

- O bypass e o cheat são de terceiros/crackeados; o site controla só quem consegue baixar o pacote via ticket, não o conteúdo do cheat.
- O cheat é externo ao jogo; não há garantia de indetectabilidade em nenhum dos dois jogos.
- Antivírus/SmartScreen podem sinalizar executáveis PyInstaller sem assinatura comercial.
