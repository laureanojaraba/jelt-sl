# Installs the jelt-sl kit (Windows PowerShell).
#   powershell -ExecutionPolicy Bypass -File install.ps1 C:\path\to\project   -> into a project
#   powershell -ExecutionPolicy Bypass -File install.ps1 --user               -> into %USERPROFILE%\.claude
# Never overwrites an existing CLAUDE.md. Existing skills/agents with the same name are replaced.
param([Parameter(Mandatory = $true)][string]$Target)
$ErrorActionPreference = 'Stop'
$Kit = $PSScriptRoot
if ($Target -eq '--user') {
  $Dest = Join-Path $HOME '.claude'; $Project = $null
} else {
  if (-not (Test-Path $Target -PathType Container)) { Write-Host "Folder not found: $Target"; exit 1 }
  $Project = (Resolve-Path $Target).Path; $Dest = Join-Path $Project '.claude'
}
New-Item -ItemType Directory -Force -Path (Join-Path $Dest 'skills'), (Join-Path $Dest 'agents') | Out-Null
Get-ChildItem (Join-Path $Kit '.claude\skills') -Directory | ForEach-Object {
  $to = Join-Path $Dest "skills\$($_.Name)"
  if (Test-Path $to) { Remove-Item $to -Recurse -Force }
  Copy-Item $_.FullName $to -Recurse
}
Copy-Item (Join-Path $Kit '.claude\agents\*.md') (Join-Path $Dest 'agents') -Force
Write-Host "OK  Skills and agents installed in $Dest"
if ($Project) {
  $claude = Join-Path $Project 'CLAUDE.md'
  if (Test-Path $claude) { Write-Host "--  CLAUDE.md already exists: left untouched (/jelt-sl init will add the Stack, Commands and Repository map sections)" }
  else { Copy-Item (Join-Path $Kit 'templates\CLAUDE.md') $claude; Write-Host "OK  CLAUDE.md created" }
}
$node = Get-Command node -ErrorAction SilentlyContinue
if ($node -and ([int]((node --version).TrimStart('v').Split('.')[0]) -ge 18)) { Write-Host "OK  Node $(node --version)" }
else { Write-Host "!!  Node.js 18+ not found: install it from https://nodejs.org (needed by the skill scripts only)" }
Write-Host "Next: restart Claude Code, open the project and run /jelt-sl init"
