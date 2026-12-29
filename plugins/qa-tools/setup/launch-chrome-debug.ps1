# Lança o Chrome com CDP (porta 9222) num perfil separado do Chrome normal.
# As credenciais ficam guardadas neste perfil e nunca passam pelo agente.
$QaHome     = Join-Path $env:USERPROFILE 'qa-tools'
$profileDir = Join-Path $QaHome 'chrome-profile'

$chrome = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
) | Where-Object { Test-Path $_ } | Select-Object -First 1

if (-not $chrome) { Write-Host "[ERRO] Chrome não encontrado." -ForegroundColor Red; exit 1 }

if (-not (Test-Path $profileDir)) {
    New-Item -ItemType Directory -Force $profileDir | Out-Null
    Write-Host "[INFO] Primeira execução: iniciar sessão no Azure DevOps e na aplicação a validar."
}

Start-Process $chrome -ArgumentList "--remote-debugging-port=9222", "--user-data-dir=`"$profileDir`""
Write-Host "[OK] Chrome QA ativo em http://localhost:9222"
