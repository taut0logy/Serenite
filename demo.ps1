# Starts the whole platform on this computer. Needs only Docker Desktop.
# powershell -ExecutionPolicy Bypass -File demo.ps1 [start|stop|reset]
param([ValidateSet('start', 'stop', 'reset')][string]$Action = 'start')
Set-Location $PSScriptRoot
if (-not $env:TAG) { $env:TAG = '2.0.0' }
$files = '-f', 'infra/compose/deploy.yml', '-f', 'infra/compose/demo.yml', '--profile', 'dev-mail'
function Invoke-Compose {
  docker compose @files @args
  if ($LASTEXITCODE -ne 0) { Write-Host "Failed: docker compose $args" -ForegroundColor Red; exit 1 }
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Write-Host 'Docker was not found. Install Docker Desktop.'; exit 1 }
docker info *> $null
if ($LASTEXITCODE -ne 0) { Write-Host 'Docker is not running. Start Docker Desktop and try again.'; exit 1 }
if ($Action -eq 'stop') { Invoke-Compose stop; exit }
if ($Action -eq 'reset') { Invoke-Compose down -v; exit }

if (-not (Test-Path infra/compose/.env.auth)) {
  Write-Host 'Creating random secrets'
  docker run --rm -v "$($PWD.Path)/infra/compose:/w" postgres:17 sh /w/gen-env.sh
  if ($LASTEXITCODE -ne 0) { exit 1 }
}
$image = "ghcr.io/taut0logy/serenite-web:$($env:TAG)"
docker image inspect $image *> $null
if ($LASTEXITCODE -ne 0) {
  docker pull $image
  if ($LASTEXITCODE -ne 0) {
    Write-Host 'No ready-made images for this version or computer. Building them from source, this takes a while.'
    foreach ($s in 'auth', 'notify', 'profile', 'groups', 'matcher', 'meet', 'realtime', 'scheduler', 'analytics', 'diary', 'assistant', 'web') { Invoke-Compose build $s }
  }
}
Write-Host 'Starting'
Invoke-Compose up -d --wait
Invoke-Compose exec -T groups node dist/seed.js
$accounts = Invoke-Compose exec -T auth node dist/demo-accounts.js
$group = Invoke-Compose exec -T groups node dist/demo-session.js

Write-Host "`nSerenite is running: http://127.0.0.1:8081"
Write-Host 'Test inbox for its emails: http://127.0.0.1:8025'
Write-Host "`nAccounts and their password (new at every start):"
$accounts | Write-Host
Write-Host "`nGroup with an open video session: http://127.0.0.1:8081/groups/$group"
Write-Host "`nNext: `"Try it`" in README.md. Stop with: demo.ps1 stop. Delete everything with: demo.ps1 reset"
