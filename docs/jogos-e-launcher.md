# Jogos separados + painel Crispy R6

## O que mudou no site

- `src/lib/games.ts`: catálogo de jogos (`cs2` e `r6`), produto de cada jogo (`"crispy"` / `"r6"`), prefixo das keys (`CRISPY-` e `R6-`), normalização/detecção de key e constante do launcher.
- **Keys por jogo (sem migração)**:
  - `keys.functions.ts` aceita `game` (`cs2` | `r6`) e gera keys com o prefixo correspondente.
  - `license-key-form-dialog.tsx` tem seletor de jogo; `license-keys-panel.tsx` mostra um badge CS2/R6 em cada key.
  - `registration.functions.ts` define `license_users.product` pelo prefixo da key (`R6-` → `r6`, resto → `crispy`).
  - `account.server.ts` / `auth-token.server.ts` / `public-auth.server.ts` / `heartbeat.ts` carregam o produto da conta no token (`prd`: `crispy` | `r6`) e não filtram mais tudo como CS2.
  - Resgate de key (`redeemAccountKeyByToken`) só aceita key do mesmo jogo da conta — uma conta de CS2 recusa key R6 e vice-versa.
  - Key grátis (`FRL-`) continua exclusiva do CS2; `/criar-conta` detecta key R6, troca o badge, esconde a caixa de key grátis e orienta o fluxo R6.
- **Painel `/conta`**:
  - Nova aba inicial **Jogos** (`src/components/game-hub.tsx`) com dois cards cinematográficos 3D (CS2 azul, R6 laranja), jogo da conta desbloqueado e o outro explicitamente bloqueado.
  - Aba de download adaptada: conta R6 baixa o painel `CrispyR6.exe`; conta CS2 continua baixando o `Crispy.exe` como estava.
  - `CrispyR6.exe` abre com login (usuário/senha do site) e painel do R6 com **Iniciar R6**; também aceita `crispy://launch?ticket=...` via `requestR6LaunchTicket` (aviso com fallback para baixar/abrir o painel de novo).
- **Lançamento R6**:
  - `src/lib/launcher-ticket.server.ts`: ticket HMAC-SHA256 (TTL 5 min), assinado com `LAUNCHER_SECRET` (fallback `PAID_KEY_SECRET` → `FREE_KEY_SECRET` → `SUPABASE_SERVICE_ROLE_KEY`).
  - `src/routes/api/public/launcher/authorize.ts`: `POST/GET /api/public/launcher/authorize?ticket=...` revalida o ticket, consulta a licença real no banco (produto `r6`, ativa, não congelada, não expirada) e devolve o manifesto de download.
- **Admin**: `license-form-dialog.tsx` permite criar conta já como CS2 ou R6; `painel.tsx` mostra o jogo da conta.

## Launcher e bypass

Código em `launcher/` (veja `launcher/README.md`):

- `CrispyR6.exe` (11,5 MB) — painel do R6: login com a conta do site, botão Iniciar R6, registro de `crispy://`, validação de ticket/sessão, download/atualização do pacote e bypass + execução elevada.
- `CrispyR6Bypass.exe` (14,1 MB) — bypass silencioso: CA local + hosts + IP loopback, servidor KeyAuth falso em `203.0.113.10:443`, `keys.dat` fake, patch `sigCheck` em memória e limpeza ao fechar o R6.
- Ambos já compilados em `public/downloads/`. Para recompilar: `powershell -ExecutionPolicy Bypass -File .\launcher\build.ps1`.

## Variáveis de ambiente

| Variável             | Default                                        | Observação                                                                      |
| -------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------- |
| `LAUNCHER_SECRET`    | fallback service role                          | Recomendado definir um valor próprio e estável em produção.                     |
| `R6_PACKAGE_URL`     | link direto do `rcsr6.zip` no Dropbox (`dl=1`) | ZIP com `RCSR6.exe`, `RCSR6.dll`, `CONFIG.json` (~126 MB). **Não está no git.** |
| `R6_PACKAGE_SHA256`  | `e0aa6716…fa388` (build atual)                 | Ative/atualize para o launcher validar o ZIP.                                   |
| `R6_PACKAGE_VERSION` | `1.0`                                          | Suba a cada pacote novo para invalidar o cache local.                           |
| `R6_BYPASS_URL`      | `/downloads/CrispyR6Bypass.exe`                | Já existe em `public/downloads`.                                                |
| `R6_BYPASS_SHA256`   | hash do build v1.0 embutido                    | Atualize ao recompilar o bypass.                                                |

## Para o R6 funcionar em produção

1. O pacote `macro` zipado já está publicado no Dropbox (link padrão em `src/lib/launcher-ticket.server.ts`, com `dl=1`, e SHA-256 embutido). Se trocar de host, defina `R6_PACKAGE_URL`/`R6_PACKAGE_SHA256`/`R6_PACKAGE_VERSION` no ambiente do Lovable. O ZIP pode ter os arquivos na raiz ou dentro de uma subpasta `macro/`.
2. Definir `LAUNCHER_SECRET` (opcional se aceitar o fallback pelo service role).
3. Fazer **Publish / Update** no Lovable depois do push.
4. Testar: gerar uma key R6 no admin → criar conta em `/criar-conta` com essa key → baixar o `CrispyR6.exe` em `/conta` → abrir, entrar com usuário/senha do site e clicar em **Iniciar R6** → aceitar o UAC → o bypass abre o RCSR6 com o menu original.

## Observações

- O bypass é baseado no `bypass.py` fornecido em `Downloads\rcsr6_bypass` (mesmo KeyAuth falso, mesmos hosts, mesmo RVA/offset de `sigCheck` em `rcsr6.dll`). Se o cheat atualizar a DLL, o patch falha com segurança e encerra o processo; atualize `SIGCHECK_RVA`/`SIGCHECK_PROLOGUE` em `launcher/r6_bypass_service.py` e recompile.
- O clean-up (hosts, IP, CA, `keys.dat`) roda ao fechar o R6. Use `CrispyR6Bypass.exe --cleanup` se algo ficar para trás.
- Um arquivo em `public/downloads` é público por URL direta; se quiser restringir o ZIP a quem tem ticket, hospede em bucket privado com URL assinada e use `R6_PACKAGE_URL`.
