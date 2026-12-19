# Ziza — Memória de Projeto, Regras Permanentes, Credenciais & Operação

> **REGRA OBRIGATÓRIA DE ESPELHAMENTO (`GEMINI.md` ↔ `CLAUDE.md`):**
> Os arquivos `GEMINI.md` (lido pelo Google Antigravity) e `CLAUDE.md` (lido pelo Claude Code) **DEVEM permanecer 100% idênticos em conteúdo, sempre**.
> - Sempre que você (Antigravity ou Claude Code) alterar qualquer linha em `GEMINI.md`, **atualize imediatamente `CLAUDE.md` com o mesmo conteúdo exato** na mesma tarefa/commit.
> - Sempre que você alterar qualquer linha em `CLAUDE.md`, **atualize imediatamente `GEMINI.md` com o mesmo conteúdo exato** na mesma tarefa/commit.
> - Nunca finalize um commit se `GEMINI.md` e `CLAUDE.md` estiverem divergentes.

## Repositório & Portabilidade (Laptop / Outro PC)
- **Repositório Git**: `https://github.com/lozazizamaria/ferias-pro` (ou `myplan` se renomeado no GitHub)
- **Pasta local recomendada**: `D:\My Plan` (padrão nos dois PCs)
- **Plugins & Regras Portáteis embutidos no projeto**: `.agents/plugins/ferias-pro-architect` e `.agents/plugins/ads-intelligence-architect` (descobertos automaticamente pelo Google Antigravity ao abrir a pasta clonada no laptop).
- **Guia rápido de configuração no laptop (aeroporto/remoto)**: veja [LAPTOP-SETUP.md](./LAPTOP-SETUP.md) e o script automatizado [scripts/setup-laptop.ps1](./scripts/setup-laptop.ps1).

## Sincronização Automática Multi-PC (Regra Obrigatória)
- **Antes de iniciar qualquer análise ou edição na pasta**: execute `git pull --ff-only origin main` automaticamente para garantir que o workspace local esteja na última versão da nuvem (só interrompa e avise o usuário se houver conflito real).
- **Ao concluir qualquer alteração no projeto**: após validar com `npm run check` e `npm test` e conferir que `git status` não inclui segredos (`.env`, `.master.key`, `server/data/`), execute automaticamente `git add -A`, `git commit -m "<resumo claro>"` e `git push origin main` — sem esperar o usuário pedir.
- **Deploy automático na VPS ao final de TODA tarefa (Regra Obrigatória)**: logo após o push, publique na VPS de produção com `.\scripts\deploy-vps.ps1 -Yes` (git pull + `systemctl restart myplan` + conferência do commit e do `my-plan-vNN` no domínio público) — sem esperar o usuário pedir. A tarefa só termina com o código no GitHub **e** no ar na VPS.
  - VPS: Hostinger KVM 1, Ubuntu 24.04, usuário SSH `root`, pasta `/var/www/MyPlan`, serviço `myplan`, URL `https://zizaplan.com` (domínio antigo `https://myplan.digitalinpulse.com.br` mantém `/api/` e redireciona o resto). Nome do app: **Ziza** (identificadores internos `myplan-*`, `window.MyPlan*`, serviço `myplan` e pasta `/var/www/MyPlan` continuam iguais de propósito). Recebimento de e-mail nos cartões segue em `*@myplan.digitalinpulse.com.br` (o MX de `zizaplan.com` é da Hostinger).
  - O IP da VPS fica fora do Git, na variável de ambiente do Windows `MYPLAN_VPS_HOST` (em cada PC: `[Environment]::SetEnvironmentVariable("MYPLAN_VPS_HOST", "<ip>", "User")`).
  - Acesso somente por chave SSH (`~/.ssh/id_ed25519` autorizada em `/root/.ssh/authorized_keys`). A senha root nunca é digitada pelo agente nem gravada em arquivo algum; se o SSH por chave falhar, avise o usuário.
- **Automação em segundo plano no Windows**: executada via `scripts/enable-auto-sync.ps1` (hook `post-commit` com push automático + tarefa agendada silenciosa `MyPlan-AutoPull` a cada 5 minutos e no logon).

## Padrões de Engenharia, PWA, UI & QA (Antigravity & Claude Code)
- **Stack Zero-Dependências**: Backend Node.js (`>=18.10`) puro usando módulos nativos (`node:http`, `node:fs`, `node:net`, `node:tls`, `node:zlib`, `node:path`, `node:crypto`, `node:child_process`, `node:sqlite` WAL com fallback atômico `db.json`) e Frontend PWA Vanilla JS + CSS + HTML em `app/`. Não introduza dependências npm desnecessárias.
- **Cache-Busting PWA Obrigatório**: Service Worker (`app/sw.js`) usa estratégia `network-first` para shell e leituras essenciais (nunca cacheando mutações `POST`/`PUT`/`DELETE` nem anexos/downloads). Após qualquer edição em JS/CSS/HTML, incremente a versão `?v=NN` (e `CACHE`/`DATA_CACHE`) em `app/index.html`, `app/como-usar.html`, `app/sw.js` e `package.json`.
- **UI, Ícones & i18n**:
  - Aplicar recursos tanto no **Modo Profissional** quanto no **Modo Pessoal** quando aplicável, preservando 100% das funcionalidades existentes.
  - Utilizar **ícones SVG minimalistas outline (`stroke-width="1.75"`)** — zero emojis na interface.
  - Manter **100% de tradução nos 7 idiomas** (`app/locales/`: `pt-BR`, `en-US`, `es`, `fr`, `it`, `de`, `zh-CN`) e compatibilidade total com Modo Dia/Noite e todos os estilos visuais.
  - Em containers `display: grid` com tabelas largas ou timelines roláveis (`overflow-x: auto`), definir sempre `grid-template-columns: minmax(0, 1fr)` e `min-width: 0` nos filhos. Validar Desktop e Mobile (`390×844`) sem overflow horizontal.
- **Zero Segredos no Código (Inviolável)**: Nunca gravar nem commitar `GOOGLE_CLIENT_SECRET` (`GOCSPX-...`), senhas SMTP, `MASTER_KEY`, chaves Gemini/Maps/Wallet ou `.env` em arquivos rastreados pelo Git. Sempre conferir `git diff --cached` / `git status` antes de commitar. Preservar sempre as credenciais locais em `.env`.
- **Verificação Obrigatória Pós-Edição**: Rodar `npm run check` e `npm test` (todos os testes rodam em `DATA_DIR` temporário isolado) antes de concluir e fazer commit/push.

## Autenticação Google OAuth
- **Google OAuth Client ID (público / site e login)**: `1075987097030-j9htnv6l02rfdbt4spbjp84btj8bopqq.apps.googleusercontent.com`
- **Google OAuth Client Secret**: armazenado localmente de forma segura no arquivo gitignored `.env` na variável `GOOGLE_CLIENT_SECRET` (nunca versionar em arquivos rastreados pelo Git).
- **Lembrete Google Cloud**: manter nas origens JavaScript autorizadas `https://zizaplan.com` e `https://myplan.digitalinpulse.com.br` (além de `https://feriaspro.digitalinpulse.com.br` durante a transição e `http://127.0.0.1:4173` / `http://localhost:3080` se testar localmente).

## Arquitetura de Segurança, Credenciais & Operação
- **Cofre Criptografado (`AES-256-GCM`)**: Segredos gravados pelo Super Admin (`db.systemSettings`) ou integrações de usuários (`geminiKeyEnc`, `gmapsKeyEnc`, `walletSaJsonEnc`) são cifrados com `MASTER_KEY` (`.env`, `>= 32` chars) ou `DATA_DIR/.master.key` (modo `0600` fora do `db.json` e dos backups). Credenciais já definidas no `.env` mantêm prioridade máxima.
- **Super Admin vs Admin Delegado**: `adelphi86@gmail.com` é Super Admin permanente. Cofre de Credenciais (`/api/admin/system-settings`), teste SMTP (`/api/admin/test-smtp`), backups compactados `.json.gz` + SHA-256 (`/api/admin/backups*`), delegação e exclusão de usuários são restritos ao Super Admin (`403` até para delegados).
- **Hardening HTTP, Sessões, IA, Carteira & Google Agenda**: Tokens de sessão armazenados em `SHA-256`, cookie `HttpOnly; SameSite=Lax`, rate limit em login/cadastro/reset, headers CSP/ETag (`Cache-Control: no-cache`), Service Worker `network-first`, auto-preenchimento instantâneo de atividades por IA Gemini (imagem/ticket, áudio e texto com fallback automático de modelos a partir de `gemini-3.8-flash`), geração automática de passes `.pkpass` / JWT da Carteira do Google com replicação de QR Code, sincronização direta/assinatura Google Agenda isolada do Client ID de Login (sem erro "Acesso bloqueado"), sistema completo de Tags multi-seleção e Sistema Unificado de Associação de Usuários e Responsáveis (`app/user-identity-resolver.js`).
- **Comandos Locais & Deploy VPS**:
  - Local: `npm run check`, `npm test`, `npm start`, `npm run dev`
  - Atualizar VPS (terminal SSH): `cd /var/www/MyPlan && git pull origin main && systemctl restart myplan`
  - Atualizar VPS (automatizado, do PowerShell do PC): `.\scripts\deploy-vps.ps1 -VpsHost <ip-ou-dominio>` — valida o repositório local, faz push se faltar, roda `git pull --ff-only` + `systemctl restart` por SSH, confere o commit/versão/estado do serviço e o cache-busting `my-plan-vNN` no domínio público, e imprime o comando de rollback. Use `-DryRun` para simular e `-Yes` para não perguntar. O endereço da VPS nunca é versionado: passe em `-VpsHost` ou defina `MYPLAN_VPS_HOST`.
  - CI & Deploy Automático em Nuvem / Mobile (`.github/workflows/deploy-vps.yml`): valida `GEMINI.md == CLAUDE.md`, `npm run check` e `npm test` (Node 24, com `TZ=America/Sao_Paulo NODE_NO_WARNINGS=1 INBOUND_SMTP_PORT=-1` em containers Linux non-root) em todo Pull Request/push e publica automaticamente na VPS via GitHub Secrets (`VPS_HOST` e `VPS_SSH_KEY`) a cada push/merge na `main` (com auto-rollback se o serviço falhar e disparo manual `workflow_dispatch` para publicar/reverter para tags como `v216-pre-audit` direto pelo celular). Agentes rodando em container Cloud/Web sem SSH/PowerShell não devem rodar `deploy-vps.ps1`: basta validar `npm run check` + `TZ=America/Sao_Paulo NODE_NO_WARNINGS=1 INBOUND_SMTP_PORT=-1 npm test` e entregar o commit/PR.
