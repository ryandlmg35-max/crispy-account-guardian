# Pagamento Pix automático (Mercado Pago)

O Crispy gera a cobrança Pix, confirma o pagamento pelo webhook do Mercado Pago e libera a key
do jogo (`CRISPY-…`, `R6-…` ou `BS-…`) automaticamente na página `/compra/<id-do-pedido>`.

## Planos por jogo (`src/lib/plans.ts`)

| Jogo        | Prefixo da key | Planos                                                                                          |
| ----------- | -------------- | ----------------------------------------------------------------------------------------------- |
| CS2         | `CRISPY`       | Diário 1 dia (R$ 4,95), Semanal 7 dias (R$ 17,45), Mensal 30 dias (R$ 44,95)                  |
| R6          | `R6`           | 1 Dia (R$ 10,00), 7 Dias (R$ 20,00), 30 Dias (R$ 40,00), 90 Dias (R$ 70,00), 180 Dias (R$ 110,00), 365 Dias (R$ 200,00) |
| BloodStrike | `BS`           | Diário 1 dia (R$ 4,00), Semanal 7 dias (R$ 10,00), Mensal 30 dias (R$ 25,00), Lifetime (R$ 50,00) |

O plano Lifetime do BloodStrike grava `duration_days = 3650` em `license_keys`; ao resgatar, o
servidor identifica esse valor e deixa a licença sem data de expiração (`expires_at = null`).

## Variáveis de ambiente (somente servidor)

Configure no ambiente de produção do Lovable (nunca use prefixo `VITE_` e nunca commite os valores):

| Variável                     | Obrigatória | Função                                                                                                                                                                                                      |
| ---------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MERCADOPAGO_ACCESS_TOKEN`   | Sim         | Access Token de **produção** da aplicação no Mercado Pago. Ativa o botão **Comprar com Pix** nos planos.                                                                                                    |
| `MERCADOPAGO_WEBHOOK_SECRET` | Recomendada | Assinatura secreta exibida em **Webhooks** no painel do Mercado Pago. Valida o header `x-signature` das notificações.                                                                                       |
| `PUBLIC_SITE_URL`            | Opcional    | URL pública usada no `notification_url` do Pix. Padrão: `https://cispycheats.site`.                                                                                                      |
| `PAID_KEY_SECRET`            | Opcional    | Segredo do HMAC que deriva a key do pedido. Se ausente, usa `FREE_KEY_SECRET` ou `SUPABASE_SERVICE_ROLE_KEY`. **Não troque depois de emitir keys pagas**, senão pedidos antigos passam a derivar outra key. |

## Configuração no Mercado Pago

1. Crie ou abra a aplicação em **Suas integrações** e copie o **Access Token de produção**.
2. Em **Webhooks**, cadastre a URL:
   `https://cispycheats.site/api/public/payments/mercadopago`
3. Marque o evento **Pagamentos** (`payment`).
4. Copie a **assinatura secreta** gerada e configure como `MERCADOPAGO_WEBHOOK_SECRET`.
5. Aplique as variáveis no ambiente de produção do Lovable e faça **Publish / Update**.

## Fluxo

1. Os planos aparecem para qualquer visitante nas páginas públicas dos jogos, mas **o pagamento
   exige uma conta Crispy logada**. Sem sessão, o botão **Comprar com Pix** abre o aviso para
   **Criar conta** ou **Entrar**; o plano escolhido fica salvo e reabre selecionado na aba Planos
   depois do login.
2. Já logado (ou em **Minha conta → Planos**), o cliente escolhe o jogo (CS2, R6 ou BloodStrike),
   seleciona o plano, informa o e-mail e clica em **Comprar ...**.
3. `createPlanCheckout` valida o token da conta (`resolveWebSessionLicense`) e recusa o checkout
   sem sessão (`code: "auth_required"`). Com a conta válida, cria um pedido com UUID e chama
   `POST /v1/payments` com `payment_method_id: "pix"`, `external_reference: <pedido>`,
   `metadata.plan_id`, `metadata.game_id`, `metadata.account_username`,
   `metadata.account_product` e `X-Idempotency-Key: <pedido>`. Pedidos novos só revelam a key
   para a sessão da conta compradora (`account_username` no metadata); a moeda do pagamento é
   validada como `BRL`. Valor e duração vêm sempre de
   `src/lib/plans.ts`.
4. O site leva para `/compra/<pedido>`, exibe QR Code e Pix copia e cola e consulta o status a
   cada 3 segundos.
5. O Mercado Pago chama `POST /api/public/payments/mercadopago`. O webhook valida a assinatura,
   busca o pagamento real em `GET /v1/payments/:id`, confere `status = approved`, valor do plano e
   `external_reference`, e grava a key em `license_keys`.
6. A key é derivada de `HMAC-SHA256(segredo, "crispy-paid-key-v1:<pedido>")` e recebe o prefixo
   do jogo do plano (`CRISPY`, `R6` ou `BS`). O `UNIQUE` de `license_keys.code` torna a entrega
   idempotente: webhooks repetidos ou polling simultâneo nunca geram duas keys para o mesmo
   pedido. Keys CS2 continuam idênticas às já emitidas.
7. A página `/compra/<pedido>` mostra a key, copia, permite resgatar na conta logada quando o
   jogo do plano é o mesmo da conta; se for outro jogo, o botão leva a `/criar-conta?key=...` com
   a key preenchida (uma conta Crispy é vinculada a um jogo só).
8. Ao criar conta com uma key **Lifetime** do BloodStrike (`duration_days = 3650`), a conta já
   nasce com `expires_at = null` (licença vitalícia); o resgate em conta existente faz o mesmo.

Sem `MERCADOPAGO_WEBHOOK_SECRET`, o webhook continua seguramente restrito à consulta do pagamento
real na API do Mercado Pago, mas a assinatura é recomendada para bloquear requisições forjadas.

## Sem mudança de schema

Nenhuma tabela nova é necessária: o pedido é o UUID usado como `external_reference` e a key paga
é derivada dele. Status e QR Code são consultados no próprio Mercado Pago. O histórico de pedidos
só seria necessário para reenvio por e-mail, estorno automático ou listagem de compras.
