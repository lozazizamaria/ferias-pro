# Email-to-Card — Guia de Configuração em Produção (`INBOUND_EMAIL_SETUP.md`)

O **My Plan** gera automaticamente um endereço de e-mail único para cada projeto (ex.: `operacaoartemis@in.myplan.app`, ou `operacaoartemis20261204@in.myplan.app` em caso de colisão). Qualquer e-mail enviado de Gmail, Outlook ou contas corporativas para esse endereço é transformado em um **Cartão do tipo Tarefa** na lista configurada pelo usuário, com anexos e notificação no sininho.

---

## 1. Variáveis de Ambiente (`.env`)

Configure no arquivo `.env` do servidor (VPS):

```env
INBOUND_EMAIL_DOMAIN=in.myplan.app
INBOUND_EMAIL_WEBHOOK_SECRET=gere-uma-chave-secreta-forte-aqui-32-chars
```

Reinicie o serviço após editar o `.env`:
```bash
systemctl restart myplan
```

---

## 2. Endpoint de Recebimento (Webhook)

- **URL:** `POST https://myplan.digitalinpulse.com.br/api/webhooks/inbound-email`
- **Autenticação:** Envie o segredo definido em `INBOUND_EMAIL_WEBHOOK_SECRET` em qualquer um destes formatos:
  - Header `X-Webhook-Secret: <segredo>`
  - Header `Authorization: Bearer <segredo>`
  - Query string `?secret=<segredo>`
- **Provedores suportados automaticamente (sem adaptador extra):**
  1. **Cloudflare Email Routing Worker** (Recomendado — gratuito e instantâneo)
  2. **Resend Inbound** (`email.received`)
  3. **Mailgun Routes**
  4. **Postmark Inbound**
  5. **SendGrid Inbound Parse**

---

## 3. Configuração DNS & Provedor (Opção Recomendada: Cloudflare Email Routing)

1. No painel DNS da Cloudflare para o domínio `myplan.app` (ou subdomínio `in.myplan.app`):
   - Ative **Email → Email Routing** para o subdomínio `in.myplan.app`.
   - A Cloudflare criará automaticamente os registros **MX** e **TXT (SPF)** necessários (ex.: `route1.mx.cloudflare.net`, `route2.mx.cloudflare.net`, `route3.mx.cloudflare.net`).
2. Em **Email Routing → Routing Rules → Catch-all address**:
   - Ative o **Catch-all** e aponte a ação para **Send to a Worker**.
3. Crie o Worker (`myplan-inbound-worker.js`) com a variável de ambiente `WEBHOOK_SECRET` e o código abaixo:

```javascript
import PostalMime from "postal-mime";

export default {
  async email(message, env, ctx) {
    const rawEmail = await new Response(message.raw).arrayBuffer();
    const parser = new PostalMime();
    const parsed = await parser.parse(rawEmail);

    const attachments = (parsed.attachments || []).map(att => ({
      filename: att.filename || "anexo",
      contentType: att.mimeType || "application/octet-stream",
      content: Buffer.from(att.content).toString("base64")
    }));

    const payload = {
      to: message.to,
      from: parsed.from?.name ? `${parsed.from.name} <${parsed.from.address}>` : message.from,
      subject: parsed.subject || "",
      text: parsed.text || "",
      html: parsed.html || "",
      attachments
    };

    const res = await fetch("https://myplan.digitalinpulse.com.br/api/webhooks/inbound-email", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Webhook-Secret": env.WEBHOOK_SECRET
      },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      message.setReject(`My Plan inbound error: ${res.status}`);
    }
  }
};
```

---

## 4. Alternativas (Resend / Mailgun / Postmark)

- **Resend Inbound:** Adicione o registro `MX` apontando para `inbound-smtp.us-east-1.amazonaws.com` (prioridade 10) no subdomínio `in.myplan.app`, e crie um Webhook para `email.received` apontando para `https://myplan.digitalinpulse.com.br/api/webhooks/inbound-email?secret=<SEU_SEGREDO>`.
- **Postmark Inbound:** Aponte `MX` de `in.myplan.app` para `inbound.postmarkapp.com` (prioridade 10) e configure o Inbound Webhook URL com `?secret=<SEU_SEGREDO>`.
- **Mailgun Routes:** Crie uma rota `match_recipient(".*@in.myplan.app")` com ação `forward("https://myplan.digitalinpulse.com.br/api/webhooks/inbound-email?secret=<SEU_SEGREDO>")`.

---

## 5. Teste Rápido via `curl`

```bash
curl -X POST "https://myplan.digitalinpulse.com.br/api/webhooks/inbound-email" \
  -H "Content-Type: application/json" \
  -H "X-Webhook-Secret: SEU_SEGREDO" \
  -d '{
    "to": "meuprojeto@in.myplan.app",
    "from": "Cliente Exemplo <cliente@empresa.com>",
    "subject": "Enviar proposta revisada até sexta",
    "text": "Olá equipe, favor revisar os valores do cronograma."
  }'
```
