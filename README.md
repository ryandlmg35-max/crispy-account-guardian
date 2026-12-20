# Crispy Account Guardian

Supabase + Edge Function de login

- No Lovable você cria o painel do site (cadastro, listar usuários, ativar/desativar, validar por HWID, expiração).
- Cria uma Edge Function, por exemplo login, que recebe exatamente o que o Crispy já manda:
{"username":"...","password":"...","hwid":"...","product":"crispy","version":"1.0"}
e devolve {"success":true,"message":"Login validado."} ou o erro.
- O Crispy chama https://SEU-PROJETO.supabase.co/functions/v1/login com os headers apikey e Authorization: Bearer <anon key>.
- Nesse caso dá para manter username, bloquear por HWID, expiração, conta ativa etc. — e a chave service_role fica só no servidor, nunca no executável.
O que eu ajusto no Crispy

- Hoje o login.cpp já está pronto para o formato JSON acima; só preciso trocar a URL e adicionar os headers do Supabase (ou apontar para a API do Auth, no modo simples).
- A URL do site publicado do Lovable (tipo https://crispy.lovable.app) é só a página; o endpoint de login será o do Supabase/Edge Function.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://crispy-account-guardian.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/5f7ae3af-510c-4e66-81fd-84ded91dd66a).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
