# My Plan — copia diária dos backups da VPS para o computador (fora do Git).
# Não copia .master.key nem sessões: o arquivo levado ao PC não abre as chaves cifradas sem o .master.key,
# que deve ficar guardado separadamente (gerenciador de senhas).
#
# Uso:
#   .\scripts\backup-pull-local.ps1            # copia agora
#   .\scripts\backup-pull-local.ps1 -DryRun    # mostra o que faria
param(
  [string]$VpsHost = $env:MYPLAN_VPS_HOST,
  [string]$Destino = "D:\My Plan Backups",
  [int]$Manter = 30,
  [switch]$DryRun
)

$ErrorActionPreference = "Stop"
if (-not $VpsHost) { throw "Defina MYPLAN_VPS_HOST (ou passe -VpsHost)." }
if (-not (Get-Command ssh -ErrorAction SilentlyContinue)) { throw "ssh não encontrado no PATH." }

New-Item -ItemType Directory -Force -Path $Destino | Out-Null
$stamp = Get-Date -Format "yyyy-MM-dd_HHmm"
$arquivo = Join-Path $Destino "myplan-backup-$stamp.tar.gz"
$remoto = "cd /var/lib/ferias-pro && tar czf - backups uploads"

if ($DryRun) {
  Write-Host "[DRY-RUN] Copiaria para: $arquivo" -ForegroundColor Yellow
  exit 0
}

# Binário: o cmd grava o fluxo direto no arquivo (o PowerShell corromperia o pacote no pipeline)
$cmdLinha = "ssh -o BatchMode=yes -o ConnectTimeout=15 root@$VpsHost `"$remoto`" > `"$arquivo`""
& cmd.exe /c $cmdLinha
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $arquivo) -or (Get-Item $arquivo).Length -lt 1000) {
  if (Test-Path $arquivo) { Remove-Item $arquivo -Force }
  throw "Falha ao copiar os backups da VPS."
}
$tamanho = [math]::Round((Get-Item $arquivo).Length / 1MB, 2)
Write-Host "[OK] Backup copiado: $arquivo ($tamanho MB)" -ForegroundColor Green

# Mantém só os últimos $Manter pacotes locais
$antigos = Get-ChildItem $Destino -Filter "myplan-backup-*.tar.gz" | Sort-Object LastWriteTime -Descending | Select-Object -Skip $Manter
foreach ($a in $antigos) { Remove-Item $a.FullName -Force; Write-Host "[LIMPEZA] Removido $($a.Name)" }
