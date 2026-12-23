# Bot do Discord — Crispy

Bot de administração do servidor da loja: anuncia atualizações dos cheats/launcher e ajuda a administrar o Discord.

## O que ele faz

- **Auto-anúncio de atualizações:** faz polling em `https://cispycheats.site/api/public/versions` a cada `POLL_SECONDS` (padrão 180s). Quando a versão/hash de CS2, R6, BloodStrike, Fortnite, Launcher ou site muda (após um Publish/Update no Lovable ou troca de env), posta o embed sozinho no canal de novidades e marca `@here`/cargo.
- **`/atualizacao`** (admin): anuncia na hora `jogo`, `versao` (opcional; vazio pega a do site), `notas`, `canal` (opcional) e `mencionar`. O SHA-256 vem do site.
- **`/anuncio`** (admin): manda aviso de texto no canal de novidades.
- **`/status`**: mostra as versões atuais que o site está servindo.
- **CLI sem bot online:** `node discord-bot/notify.mjs cs2 1.4 "notas da atualização"` (ou `--status` para ver as versões).
- **Botões nos embeds:** todo anúncio de atualização leva botões para o site, a área do cliente e o Discord (`DISCORD_INVITE_URL`).

## Configuração (uma vez)

1. Convide o bot para o servidor (precisa de criar comandos slash + enviar mensagens/embeds):
   `https://discord.com/api/oauth2/authorize?client_id=1585302096213966870&permissions=2147568640&scope=bot%20applications.commands`
2. Preencha `discord-bot/.env` (não vai para o git):

```env
DISCORD_TOKEN=seu_token_do_bot
SITE_URL=https://cispycheats.site
DISCORD_UPDATES_CHANNEL_ID=id_do_canal_de_novidades
DISCORD_GUILD_ID=id_do_servidor
DISCORD_UPDATE_ROLE_ID=id_do_cargo_de_novidades_opcional
DISCORD_ADMIN_ROLE_ID=id_do_cargo_admin_opcional
DISCORD_ADMIN_IDS=id_do_dono,outro_admin
POLL_SECONDS=180
AUTO_ANNOUNCE=1
```

O `DISCORD_GUILD_ID` registra os slash commands na hora (sem guild demoram até 1h para aparecer). Quem pode usar comandos: `DISCORD_ADMIN_IDS`, o cargo `DISCORD_ADMIN_ROLE_ID` ou qualquer membro com permissão de Administrador.

3. Rode:

```powershell
node discord-bot/bot.mjs
```

Ou dê dois cliques em `discord-bot/start.cmd` (Windows). Mantenha o processo aberto num PC/VPS para o auto-anúncio funcionar. Sem ele, os comandos e o CLI não funcionam; os anúncios só saem quando alguém roda `notify.mjs` ou o bot sobe.

## Como o auto-anúncio funciona

- O site expõe `GET /api/public/versions` com as versões e hashes atuais (sem URLs assinadas).
- No primeiro start o bot salva `discord-bot/state.json` como linha de base e **não** anuncia o que já existia.
- Quando um hash/versão muda, ele posta o embed de "Nova build detectada" e atualiza o estado.
- Para forçar um anúncio manual com notas suas: `/atualizacao` no Discord ou `node discord-bot/notify.mjs ...`.

## Arquivos

- `lib.mjs` — env, REST, embeds, diff de versões, estado.
- `bot.mjs` — gateway WebSocket, slash commands e polling.
- `notify.mjs` — CLI de anúncio/status.
- `start.cmd` — inicia o bot no Windows.
- `.env` / `state.json` — locais, no `.gitignore`.
