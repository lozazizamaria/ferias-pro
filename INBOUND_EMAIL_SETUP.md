# Email-to-Card 100% Automático — Operação & Produção (`INBOUND_EMAIL_SETUP.md`)

O **My Plan (v92)** possui **Servidor SMTP de Entrada Nativo (porta 25) + Parser MIME RFC 5322 embutido diretamente no Node.js** — sem precisar de Cloudflare Worker, Mailgun, Postmark ou qualquer serviço pago externo.

---

## Como funciona automaticamente

1. **E-mail único criado automaticamente em todo projeto:**
   - Assim que um projeto é criado (ou aberto), ele já recebe automaticamente seu endereço no domínio oficial da aplicação (`APP_BASE_URL`), por exemplo:
     - `operacaoartemis@myplan.digitalinpulse.com.br`
     - Em caso de nome repetido: `operacaoartemis20261204@myplan.digitalinpulse.com.br`
2. **Roteamento DNS automático (RFC 5321):**
   - Como `myplan.digitalinpulse.com.br` já possui registro `A` apontando diretamente para o IP da VPS (`2.25.100.179`), qualquer servidor de e-mail externo (Gmail, Outlook, corporativo) entrega os e-mails enviados para `*@myplan.digitalinpulse.com.br` diretamente na **porta 25** da VPS.
3. **Conversão instantânea em Cartão:**
   - O servidor nativo valida se o destinatário pertence a um projeto ativo, decodifica `Assunto` (UTF-8), `Corpo` (texto/HTML), salva todos os `Anexos` (PDF, imagens, planilhas) e cria imediatamente um cartão do tipo **`Tarefa`** na lista escolhida nas Configurações, disparando aviso no **Sininho**.

---

## Checklist Único na VPS (caso o firewall da VPS bloqueie a porta 25)

Ao atualizar a VPS normalmente:
```bash
cd /var/www/MyPlan && git pull origin main && systemctl restart myplan
```

Se na VPS houver firewall `ufw` bloqueando a porta `25` ou um `postfix` ocioso ocupando a porta `25`, rode uma única vez:
```bash
systemctl stop postfix 2>/dev/null; systemctl disable postfix 2>/dev/null
ufw allow 25/tcp 2>/dev/null || true
systemctl restart myplan
```
*(Caso o serviço `myplan` não rode como `root`, adicione `AmbientCapabilities=CAP_NET_BIND_SERVICE` em `/etc/systemd/system/myplan.service` e rode `systemctl daemon-reload && systemctl restart myplan`).*

---

## Alternativa Opcional via Webhook (`POST /api/webhooks/inbound-email`)

Caso algum provedor de nuvem bloqueie a porta 25 no hipervisor, o endpoint `POST /api/webhooks/inbound-email` permanece ativo e compatível com Cloudflare Email Routing, Resend, Mailgun, Postmark e SendGrid (autenticado por `INBOUND_EMAIL_WEBHOOK_SECRET`).
