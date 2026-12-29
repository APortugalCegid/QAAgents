# Prepara um script JS para injecção via browser_evaluate
# Substitui placeholders pelo valores reais e devolve o conteúdo pronto a usar
#
# Uso:
#   .\prepare-js.ps1 -Script fetch-plan.js -PlanId 42
#   .\prepare-js.ps1 -Script publish-results.js -PlanId 42 -ResultsJson '[{"caseId":1001,"outcome":"Passed",...}]'
#   .\prepare-js.ps1 -Script attach-screenshot.js -RunId 5 -ResultId 1 -ScreenshotBase64 "..." -Filename "TC-1001_step2.png"

param(
    [Parameter(Mandatory)] [string] $Script,
    [string] $PlanId,
    [string] $ResultsJson,
    [string] $RunId,
    [string] $ResultId,
    [string] $ScreenshotBase64,
    [string] $Filename
)

$scriptPath = Join-Path $PSScriptRoot $Script
if (-not (Test-Path $scriptPath)) {
    Write-Error "Script nao encontrado: $scriptPath"
    exit 1
}

$content = Get-Content $scriptPath -Raw

if ($PlanId)          { $content = $content -replace 'PLAN_ID(?!_)',        $PlanId }
if ($ResultsJson)     { $content = $content -replace 'RESULTS_JSON',        $ResultsJson }
if ($RunId)           { $content = $content -replace 'RUN_ID',              $RunId }
if ($ResultId)        { $content = $content -replace 'RESULT_ID',           $ResultId }
if ($ScreenshotBase64){ $content = $content -replace 'SCREENSHOT_BASE64',   $ScreenshotBase64 }
if ($Filename)        { $content = $content -replace 'FILENAME',            "`"$Filename`"" }

# Saída para stdout — o agente usa este conteúdo no browser_evaluate
Write-Output $content
