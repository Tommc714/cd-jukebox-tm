param(
  [ValidateSet('dev', 'start')]
  [string]$Mode = 'start'
)

$ErrorActionPreference = 'Stop'
$projectRoot = Resolve-Path (Join-Path $PSScriptRoot '..')

Set-Location $projectRoot

if ($Mode -eq 'dev') {
  npm run dev
} else {
  npm start
}
