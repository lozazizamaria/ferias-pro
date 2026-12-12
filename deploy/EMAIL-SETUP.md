# My Plan — E-mails que chegam (convites, senha, confirmações)

Hoje o app envia **direto da VPS** como `no-reply@myplan.digitalinpulse.com.br`.
O SPF já autoriza o IP da VPS. Faltam o DKIM e um remetente autenticado.

## 1. Remetente autenticado da Hostinger (definitivo, recomendado)

1. hPanel > **E-mails** > `digitalinpulse.com.br` > **Criar conta de e-mail**: `no-reply@digitalinpulse.com.br` (defina a senha).
2. No My Plan > **Super Admin > Cofre de Credenciais > SMTP**, clique no botão **Hostinger** (preenche host, porta e TLS) e complete:

| Campo | Valor |
|---|---|
| Servidor (host) | `smtp.hostinger.com` |
| Porta | `465` |
| Segurança | `TLS Direto (465)` |
| Usuário | `no-reply@digitalinpulse.com.br` |
| Senha | a senha da caixa criada no passo 1 |
| Remetente (From) | `My Plan <no-reply@digitalinpulse.com.br>` |

3. Clique em **Testar SMTP**. Se o SMTP falhar algum dia, o app cai sozinho na entrega direta (v127.1).

## 2. DNS (hPanel > Domínios > digitalinpulse.com.br > DNS / Nameservers)

Adicione estes registros **TXT**:

| Tipo | Nome | Valor |
|---|---|---|
| TXT | `myplan._domainkey.myplan` | `v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA2NONpVirpBY3v7JSjpYjAe1R1DbwC9fcx3Z+cXeqFpagnAVZpjNb2IJzhWIh+kWLuBWVhOceDlK0nTxhriWg+LfUYvy1YRBf2TofBT7p/fCSlmd0JqWzAeiXOpEg1d+SYPKqPy9MGwnSILwH/QEX2d9i3aZU0VpuaLDpSpqPOuuI+V/NrsOAwFpaCRH7nX6v4tMlD24vQyi8rUxwKUn0DcxF+3rewI+pbPVRoyR/58BNVF8TaRPwRe6l4A+wB3NiLKYXRHmXuwuXNc4Lqi2lFtz4d9JBCVNOXFz8KfjTH9dQ85+fM5XsmFYe0XfWKRXQ4zWDI8vcK6Fwa/teJiVgOwIDAQAB` |
| TXT | `_dmarc.myplan` | `v=DMARC1; p=none; adkim=r; aspf=r` |

O app detecta o registro DKIM sozinho (em até 10 min) e passa a assinar os e-mails da entrega direta.

## 3. DNS reverso (opcional, melhora a entrega direta)

hPanel > **VPS** > Configurações > **DNS reverso (PTR)** do IP da VPS: `myplan.digitalinpulse.com.br`.
