<#
.SYNOPSIS
  Publica a versão atual de `main` na VPS do My Plan: git pull + restart do serviço,
  com verificação automática da versão que ficou no ar.

.DESCRIPTION
  Executa, em uma única sessão SSH:
    1. `git pull --ff-only origin <branch>` em /var/www/MyPlan
    2. `systemctl restart myplan`
    3. Conferência do commit, da versão do package.json e do estado do serviço

  Antes disso, valida localmente que não há trabalho pendente e que o commit local
  já está em `origin`. Depois, confere pelo domínio público se o cache-busting do
  Service Worker (my-plan-vNN) chegou aos navegadores.

  O endereço da VPS NUNCA fica gravado no repositório: informe em -VpsHost ou
  defina a variável de ambiente MYPLAN_VPS_HOST.

.EXAMPLE
  .\scripts\deploy-vps.ps1 -VpsHost 203.0.113.10
  Mostra o resumo, pede confirmação e publica.

.EXAMPLE
  .\scripts\deploy-vps.ps1 -VpsHost 203.0.113.10 -DryRun
  Só imprime o que seria executado, sem tocar na VPS.

.EXAMPLE
  $env:MYPLAN_VPS_HOST = "203.0.113.10"; .\scripts\deploy-vps.ps1 -Yes
  Publica sem perguntar, usando o host da variável de ambiente.
#>
param(
  [string]$VpsHost = $env:MYPLAN_VPS_HOST,
  [string]$User = "root",
  [string]$RemotePath = "/var/www/MyPlan",
  [string]$Service = "myplan",
  [string]$Branch = "main",
  [string]$PublicUrl = "https://myplan.digitalinpulse.com.br",
  [string]$RepoPath = (Split-Path -Parent $PSScriptRoot),
  [switch]$SkipPush,
  [switch]$SkipPublicCheck,
  [switch]$DryRun,
  [switch]$Yes
)

$ErrorActionPreference = "Stop"

function Write-Step {
  param([string]$Text)
  Write-Host ""
  Write-Host "=== $Text ===" -ForegroundColor Cyan
}

Write-Host "=== My Plan — Deploy na VPS ===" -ForegroundColor Cyan

# ----------------------------------------------------------------------------
# 0. Pré-requisitos
# ----------------------------------------------------------------------------
if (-not $VpsHost) {
  Write-Host "[ERRO] Endereço da VPS não informado." -ForegroundColor Red
  Write-Host "       Use -VpsHost <ip-ou-dominio> ou defina `$env:MYPLAN_VPS_HOST." -ForegroundColor Red
  exit 1
}
if (-not (Get-Command ssh -ErrorAction SilentlyContinue)) {
  Write-Host "[ERRO] Cliente SSH não encontrado. Instale com: Add-WindowsCapability -Online -Name OpenSSH.Client~~~~0.0.1.0" -ForegroundColor Red
  exit 1
}
if (-not (Test-Path (Join-Path $RepoPath ".git"))) {
  Write-Host "[ERRO] $RepoPath não é um repositório Git." -ForegroundColor Red
  exit 1
}

$target = "$User@$VpsHost"

# ----------------------------------------------------------------------------
# 1. Validação local: nada pendente e commit já em origin
# ----------------------------------------------------------------------------
Write-Step "1/4 Verificando o repositório local"
Push-Location $RepoPath
try {
  $dirty = & git status --porcelain
  if ($dirty) {
    Write-Host "[ERRO] Há alterações não commitadas. Commite ou guarde antes de publicar:" -ForegroundColor Red
    $dirty | Select-Object -First 10 | ForEach-Object { Write-Host "       $_" -ForegroundColor DarkYellow }
    exit 1
  }

  $localBranch = (& git rev-parse --abbrev-ref HEAD).Trim()
  if ($localBranch -ne $Branch) {
    Write-Host "[ERRO] Você está em '$localBranch', mas o deploy publica '$Branch'. Troque de branch ou use -Branch $localBranch." -ForegroundColor Red
    exit 1
  }

  $localSha = (& git rev-parse --short HEAD).Trim()
  $subject = (& git log -1 --pretty=%s).Trim()
  $version = (Get-Content (Join-Path $RepoPath "package.json") -Raw | ConvertFrom-Json).version
  Write-Host "[OK] Branch $Branch em $localSha — v$version" -ForegroundColor Green
  Write-Host "     $subject"

  & git fetch origin $Branch --quiet
  $ahead = (& git rev-list --count "origin/$Branch..HEAD").Trim()
  if ($ahead -ne "0") {
    if ($SkipPush) {
      Write-Host "[ERRO] O commit local não está em origin/$Branch e -SkipPush foi usado. A VPS puxaria uma versão antiga." -ForegroundColor Red
      exit 1
    }
    Write-Host "[..] $ahead commit(s) ainda não enviado(s). Executando git push origin $Branch..." -ForegroundColor Yellow
    if ($DryRun) {
      Write-Host "     (simulação) git push origin $Branch"
    } else {
      & git push origin $Branch
      if ($LASTEXITCODE -ne 0) {
        Write-Host "[ERRO] Falha no push. Resolva e rode de novo." -ForegroundColor Red
        exit 1
      }
    }
  }
  Write-Host "[OK] origin/$Branch está em dia com o commit local." -ForegroundColor Green
} finally {
  Pop-Location
}

# ----------------------------------------------------------------------------
# 2. Confirmação
# ----------------------------------------------------------------------------
Write-Step "2/4 Resumo do deploy"
Write-Host "  Destino   : $target"
Write-Host "  Pasta     : $RemotePath"
Write-Host "  Serviço   : $Service"
Write-Host "  Branch    : $Branch"
Write-Host "  Commit    : $localSha — v$version"

$remoteScript = @'
set -e
cd '__PATH__'
echo "::antes::$(git rev-parse --short HEAD)"
git pull --ff-only origin '__BRANCH__'
systemctl restart '__SERVICE__'
sleep 2
echo "::depois::$(git rev-parse --short HEAD)"
echo "::assunto::$(git log -1 --pretty=%s)"
echo "::versao::$(grep -m1 '"version"' package.json | sed 's/[^0-9.]//g')"
echo "::servico::$(systemctl is-active '__SERVICE__' || true)"
'@
$remoteScript = $remoteScript.Replace("__PATH__", $RemotePath).Replace("__BRANCH__", $Branch).Replace("__SERVICE__", $Service)
# O checkout no Windows usa CRLF: remove o `r para o bash da VPS e junta o stderr (git) ao stdout
$remoteScript = "exec 2>&1`n" + ($remoteScript -replace "`r", "")

if ($DryRun) {
  Write-Host ""
  Write-Host "[SIMULAÇÃO] Nada foi executado na VPS. Comando que seria enviado:" -ForegroundColor Yellow
  Write-Host "ssh $target <<" -ForegroundColor DarkGray
  $remoteScript -split "`n" | ForEach-Object { Write-Host "  $_" -ForegroundColor DarkGray }
  exit 0
}

if (-not $Yes) {
  $answer = Read-Host "Publicar na VPS agora? (s/N)"
  if ($answer -notmatch '^[sSyY]') {
    Write-Host "[..] Deploy cancelado pelo usuário." -ForegroundColor Yellow
    exit 0
  }
}

# ----------------------------------------------------------------------------
# 3. Deploy via SSH
# ----------------------------------------------------------------------------
Write-Step "3/4 Publicando na VPS"
$prevEap = $ErrorActionPreference
$ErrorActionPreference = "Continue"
$output = & ssh $target $remoteScript
$sshExit = $LASTEXITCODE
$ErrorActionPreference = $prevEap
$output | ForEach-Object { Write-Host "  $_" -ForegroundColor DarkGray }

if ($sshExit -ne 0) {
  Write-Host "[ERRO] O deploy falhou (ssh saiu com $sshExit)." -ForegroundColor Red
  Write-Host "       Se o pull travou por divergência, confira na VPS: cd $RemotePath && git status" -ForegroundColor Red
  exit 1
}

$joined = ($output -join "`n")
$shaAntes = ([regex]::Match($joined, '::antes::(\S+)')).Groups[1].Value
$shaDepois = ([regex]::Match($joined, '::depois::(\S+)')).Groups[1].Value
$assunto = ([regex]::Match($joined, '::assunto::(.*)')).Groups[1].Value.Trim()
$versaoVps = ([regex]::Match($joined, '::versao::(\S+)')).Groups[1].Value
$estado = ([regex]::Match($joined, '::servico::(\S+)')).Groups[1].Value

Write-Host ""
if ($estado -ne "active") {
  Write-Host "[ERRO] O serviço '$Service' está '$estado' depois do restart." -ForegroundColor Red
  Write-Host "       Veja os logs: ssh $target `"journalctl -u $Service -n 60 --no-pager`"" -ForegroundColor Red
  Write-Host "       Rollback    : ssh $target `"cd $RemotePath && git reset --hard $shaAntes && systemctl restart $Service`"" -ForegroundColor Yellow
  exit 1
}
Write-Host "[OK] Serviço '$Service' ativo." -ForegroundColor Green
Write-Host "[OK] VPS em $shaDepois — v$versaoVps" -ForegroundColor Green
Write-Host "     $assunto"

if ($shaDepois -ne $localSha) {
  Write-Host "[AVISO] A VPS ficou em $shaDepois, mas o commit local é $localSha." -ForegroundColor Yellow
}
if ($shaAntes -eq $shaDepois) {
  Write-Host "[AVISO] O commit não mudou — a VPS já estava nesta versão." -ForegroundColor Yellow
}

# ----------------------------------------------------------------------------
# 4. Conferência pública do cache-busting do Service Worker
# ----------------------------------------------------------------------------
Write-Step "4/4 Conferindo o cache-busting no domínio público"
if ($SkipPublicCheck -or -not $PublicUrl) {
  Write-Host "[..] Conferência pública ignorada." -ForegroundColor Yellow
} else {
  $swUrl = ($PublicUrl.TrimEnd("/")) + "/sw.js"
  try {
    $sw = Invoke-WebRequest -Uri $swUrl -UseBasicParsing -TimeoutSec 20
    $cacheName = ([regex]::Match($sw.Content, 'const\s+CACHE\s*=\s*"([^"]+)"')).Groups[1].Value
    $esperado = "my-plan-v" + ($versaoVps -split '\.')[0]
    if ($cacheName -eq $esperado) {
      Write-Host "[OK] $swUrl serve $cacheName — navegadores vão baixar o shell novo." -ForegroundColor Green
    } else {
      Write-Host "[AVISO] $swUrl serve '$cacheName', esperado '$esperado'." -ForegroundColor Yellow
      Write-Host "        Pode ser cache de CDN/proxy na frente da VPS. Tente de novo em alguns minutos." -ForegroundColor Yellow
    }
  } catch {
    Write-Host "[AVISO] Não foi possível ler $swUrl : $($_.Exception.Message)" -ForegroundColor Yellow
  }
}

Write-Host ""
Write-Host "=== Deploy concluído ===" -ForegroundColor Green
Write-Host "Rollback, se precisar:" -ForegroundColor DarkGray
Write-Host "  ssh $target `"cd $RemotePath && git reset --hard $shaAntes && systemctl restart $Service`"" -ForegroundColor DarkGray
