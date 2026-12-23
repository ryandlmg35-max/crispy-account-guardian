# Roadmap

- [x] Configurar `ALL_ACCESS_USERNAMES=principal` e gerar `LAUNCHER_SECRET`, `FREE_KEY_SECRET`, `PAID_KEY_SECRET` e `DOWNLOAD_SIGNING_SECRET`.
- [x] Criar o bucket privado `crispy-downloads`, subir os 12 arquivos e definir `PRIVATE_DOWNLOADS_BUCKET`.
- [x] Proteger o download do launcher por sessão, remover os binários de `public/downloads/` e validar o arquivo recebido.
- [ ] Configurar `TURNSTILE_SECRET_KEY` e `VITE_TURNSTILE_SITE_KEY` quando o proprietário fornecer as credenciais do Cloudflare Turnstile.
