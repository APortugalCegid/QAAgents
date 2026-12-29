#Requires -Version 5.1
<#
.SYNOPSIS
    Preparação única da máquina do tester para o plugin qa-tools.

.DESCRIPTION
    1. Verifica Node.js (>= 18) e Chrome
    2. Cria a pasta de dados %USERPROFILE%\qa-tools
    3. Instala as dependências dos scripts (xlsx, pdf-parse) nessa pasta
    4. Cria o atalho de ambiente de trabalho "Chrome QA (debug)"

    Pode ser corrido várias vezes sem efeitos secundários.
#>
param([switch]$Yes)   # -Yes: não pede confirmação antes de instalar o Node.js

$ErrorActionPreference = 'Stop'
$QaHome = Join-Path $env:USERPROFILE 'qa-tools'

function Ok   { param($m) Write-Host "  OK     $m" -ForegroundColor Green }
function Warn { param($m) Write-Host "  AVISO  $m" -ForegroundColor Yellow }
function Fail { param($m) Write-Host "  ERRO   $m" -ForegroundColor Red; exit 1 }

Write-Host "`n[1/4] Pré-requisitos" -ForegroundColor Cyan
function Update-SessionPath {
    # O instalador atualiza o PATH do sistema, mas não o desta janela
    $machine = [Environment]::GetEnvironmentVariable('Path', 'Machine')
    $user    = [Environment]::GetEnvironmentVariable('Path', 'User')
    $env:Path = "$machine;$user"
}

$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
    Warn "Node.js não encontrado."
    $winget = Get-Command winget -ErrorAction SilentlyContinue
    if (-not $winget) {
        Fail "O winget não está disponível. Instalar o Node.js LTS em https://nodejs.org, fechar e abrir o PowerShell e voltar a correr."
    }
    if (-not $Yes) {
        $ans = Read-Host "  Instalar agora o Node.js LTS com o winget? Pode pedir permissões de administrador. [S/n]"
        if ($ans -ne '' -and $ans -notmatch '^[SsYy]') {
            Fail "Instalação cancelada. Instalar o Node.js LTS em https://nodejs.org e voltar a correr."
        }
    }
    winget install --id OpenJS.NodeJS.LTS -e --source winget --accept-package-agreements --accept-source-agreements
    if ($LASTEXITCODE -ne 0) {
        Fail "A instalação do Node.js falhou (código $LASTEXITCODE). Instalar manualmente em https://nodejs.org e voltar a correr."
    }
    Update-SessionPath
    $node = Get-Command node -ErrorAction SilentlyContinue
    if (-not $node) {
        Fail "Node.js instalado, mas ainda não visível nesta janela. Fechar e abrir o PowerShell e voltar a correr o script."
    }
}
$major = [int]((node --version).TrimStart('v').Split('.')[0])
if ($major -lt 18) { Fail "Node.js $major detectado; é necessária a versão 18 ou superior." }
Ok "Node.js $(node --version)"

$chromeCandidates = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)
$chrome = $chromeCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $chrome) { Fail "Google Chrome não encontrado." }
Ok "Chrome: $chrome"

Write-Host "`n[2/4] Pasta de dados" -ForegroundColor Cyan
foreach ($d in 'runs', 'reports', 'chrome-profile') {
    New-Item -ItemType Directory -Force (Join-Path $QaHome $d) | Out-Null
}
Ok $QaHome

Write-Host "`n[3/4] Dependências dos scripts" -ForegroundColor Cyan
$pkg = Join-Path $QaHome 'package.json'
if (-not (Test-Path $pkg)) {
    Set-Content -Path $pkg -Encoding UTF8 -Value '{ "name": "qa-tools-data", "version": "1.0.0", "private": true }'
}
Push-Location $QaHome
try {
    npm install --no-audit --no-fund --silent xlsx@0.18.5 pdf-parse@1.1.1
    if ($LASTEXITCODE -ne 0) { Fail "npm install falhou. Verificar acesso à rede/proxy." }
} finally { Pop-Location }
Ok "xlsx e pdf-parse instalados"

Write-Host "`n[4/4] Atalho 'Chrome QA (debug)'" -ForegroundColor Cyan
$launcher = Join-Path $PSScriptRoot 'launch-chrome-debug.ps1'
$lnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Chrome QA (debug).lnk'
$ws = New-Object -ComObject WScript.Shell
$s = $ws.CreateShortcut($lnk)
$s.TargetPath = 'powershell.exe'
$s.Arguments = "-NoProfile -ExecutionPolicy Bypass -File `"$launcher`""
$s.IconLocation = "$chrome,0"
$s.Save()
Ok $lnk

Write-Host "`nConcluído. Próximos passos:" -ForegroundColor Cyan
Write-Host "  1. Abrir o atalho 'Chrome QA (debug)' e iniciar sessão no Azure DevOps (uma vez)."
Write-Host "  2. No Claude Code: /qa ?    ou    /uivalidate ?"
