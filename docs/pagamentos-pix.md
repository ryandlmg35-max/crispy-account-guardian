# Pagamento Pix automático (Mercado Pago)

O Crispy gera a cobrança Pix, confirma o pagamento pelo webhook do Mercado Pago e libera a key
`CRISPY-XXXX-XXXX-XXXX` automaticamente na página `/compra/<id-do-pedido>`.

## Variáveis de ambiente (somente servidor)

Configure no ambiente de produção do Lovable (nunca use prefixo `VITE_` e nunca commite os valores):

| Variável                     | Obrigatória | Função                                                                                                                                                                                                      |
| ---------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MERCADOPAGO_ACCESS_TOKEN`   | Sim         | Access Token de **produção** da aplicação no Mercado Pago. Ativa o botão **Comprar com Pix** nos planos.                                                                                                    |
| `MERCADOPAGO_WEBHOOK_SECRET` | Recomendada | Assinatura secreta exibida em **Webhooks** no painel do Mercado Pago. Valida o header `x-signature` das notificações.                                                                                       |
| `PUBLIC_SITE_URL`            | Opcional    | URL pública usada no `notification_url` do Pix. Padrão: `https://crispy-account-guardian.lovable.app`.                                                                                                      |
| `PAID_KEY_SECRET`            | Opcional    | Segredo do HMAC que deriva a key do pedido. Se ausente, usa `FREE_KEY_SECRET` ou `SUPABASE_SERVICE_ROLE_KEY`. **Não troque depois de emitir keys pagas**, senão pedidos antigos passam a derivar outra key. |

## Configuração no Mercado Pago

1. Crie ou abra a aplicação em **Suas integrações** e copie o **Access Token de produção**.
2. Em **Webhooks**, cadastre a URL:
   `https://crispy-account-guardian.lovable.app/api/public/payments/mercadopago`
3. Marque o evento **Pagamentos** (`payment`).
4. Copie a **assinatura secreta** gerada e configure como `MERCADOPAGO_WEBHOOK_SECRET`.
5. Aplique as variáveis no ambiente de produção do Lovable e faça **Publish / Update**.

## Fluxo

1. Cliente logado abre **Minha conta → Planos**, escolhe o plano, informa o e-mail e clica em
   **Comprar ...**.
2. `createPlanCheckout` cria um pedido com UUID e chama `POST /v1/payments` com
   `payment_method_id: "pix"`, `external_reference: <pedido>`, `metadata.plan_id` e
   `X-Idempotency-Key: <pedido>`. Valor e duração vêm sempre de `src/lib/plans.ts`.
3. O site leva para `/compra/<pedido>`, exibe QR Code e Pix copia e cola e consulta o status a
   cada 3 segundos.
4. O Mercado Pago chama `POST /api/public/payments/mercadopago`. O webhook valida a assinatura,
   busca o pagamento real em `GET /v1/payments/:id`, confere `status = approved`, valor do plano e
   `external_reference`, e grava a key em `license_keys`.
5. A key é derivada de `HMAC-SHA256(segredo, "crispy-paid-key-v1:<pedido>")`. O `UNIQUE` de
   `license_keys.code` torna a entrega idempotente: webhooks repetidos ou polling simultâneo nunca
   geram duas keys para o mesmo pedido.
6. A página `/compra/<pedido>` mostra a key, copia, permite resgatar na conta logada ou abrir
   `/criar-conta?key=...` com a key já preenchida.

Sem `MERCADOPAGO_WEBHOOK_SECRET`, o webhook continua seguramente restrito à consulta do pagamento
real na API do Mercado Pago, mas a assinatura é recomendada para bloquear requisições forjadas.

## Sem mudança de schema

Nenhuma tabela nova é necessária: o pedido é o UUID usado como `external_reference` e a key paga
é derivada dele. Status e QR Code são consultados no próprio Mercado Pago. O histórico de pedidos
só seria necessário para reenvio por e-mail, estorno automático ou listagem de compras.
