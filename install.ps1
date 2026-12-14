# Installs the jelt-sl kit (Windows PowerShell).
#   powershell -ExecutionPolicy Bypass -File install.ps1 C:\path\to\project   -> into a project, for Claude Code
#   powershell -ExecutionPolicy Bypass -File install.ps1 --user               -> into %USERPROFILE%\.claude
# Options:
#   -For claude    Claude Code (default). GitHub Copilot in VS Code reads this layout too.
#   -For copilot   GitHub Copilot only: .github\skills, .github\agents, AGENTS.md.
#   -For all       Mixed team, Claude Code + Copilot: the Claude layout.
#   -WithSync      (projects only) also installs the scheduled Jira sync workflow.
# Never overwrites an existing CLAUDE.md or AGENTS.md. Existing skills/agents with the same name are replaced.
param(
  [Parameter(Mandatory = $true)][string]$Target,
  [ValidateSet('claude', 'copilot', 'all')][string]$For = 'claude',
  [switch]$WithSync
)
$ErrorActionPreference = 'Stop'
$Kit = $PSScriptRoot
$Copilot = ($For -eq 'copilot')

if ($Target -eq '--user') {
  if ($WithSync) { Write-Host "-WithSync needs a project path: the workflow and the skill must live in the repo"; exit 1 }
  $Project = $null
  $Base = if ($Copilot) { Join-Path $HOME '.copilot' } else { Join-Path $HOME '.claude' }
} else {
  if (-not (Test-Path $Target -PathType Container)) { Write-Host "Folder not found: $Target"; exit 1 }
  $Project = (Resolve-Path $Target).Path
  $Base = if ($Copilot) { Join-Path $Project '.github' } else { Join-Path $Project '.claude' }
}

# Points text at Copilot's locations and context file.
function Convert-ForCopilot([string]$text) {
  $text = $text -replace '~/\.claude/skills', '~/.copilot/skills'
  $text = $text -replace '\.claude/skills', '.github/skills'
  $text = $text -replace '\.claude/agents/', '.github/agents/'
  return $text -replace 'CLAUDE\.md', 'AGENTS.md'
}
function Write-Utf8([string]$path, [string]$text) {
  [System.IO.File]::WriteAllText($path, $text, (New-Object System.Text.UTF8Encoding($false)))
}

New-Item -ItemType Directory -Force -Path (Join-Path $Base 'skills'), (Join-Path $Base 'agents') | Out-Null
Get-ChildItem (Join-Path $Kit '.claude\skills') -Directory | ForEach-Object {
  $to = Join-Path $Base "skills\$($_.Name)"
  if (Test-Path $to) { Remove-Item $to -Recurse -Force }
  Copy-Item $_.FullName $to -Recurse
  if ($Copilot) {
    Get-ChildItem $to -Recurse -File -Include *.md, *.mjs | ForEach-Object {
      Write-Utf8 $_.FullName (Convert-ForCopilot ([System.IO.File]::ReadAllText($_.FullName)))
    }
  }
}

Get-ChildItem (Join-Path $Kit '.claude\agents') -Filter *.md | ForEach-Object {
  if ($Copilot) {
    # .agent.md without Claude's tool names (all tools allowed), hidden from the agent picker.
    $lines = [System.IO.File]::ReadAllLines($_.FullName)
    $out = New-Object System.Collections.Generic.List[string]
    $inFront = $false; $done = $false
    for ($i = 0; $i -lt $lines.Length; $i++) {
      $l = $lines[$i]
      if ($i -eq 0 -and $l -match '^---\s*$') { $inFront = $true; $out.Add($l); continue }
      if ($inFront -and -not $done) {
        if ($l -match '^---\s*$') { $out.Add('user-invocable: false'); $out.Add($l); $done = $true; continue }
        if ($l -match '^tools:') { continue }
      }
      $out.Add($l)
    }
    $dest = Join-Path $Base "agents\$($_.BaseName).agent.md"
    Write-Utf8 $dest (Convert-ForCopilot (($out -join "`n") + "`n"))
  } else {
    Copy-Item $_.FullName (Join-Path $Base 'agents') -Force
  }
}
Write-Host "OK  Skills and agents installed in $Base (for: $For)"

if ($Project) {
  $ctxName = if ($Copilot) { 'AGENTS.md' } else { 'CLAUDE.md' }
  $ctx = Join-Path $Project $ctxName
  if (Test-Path $ctx) { Write-Host "--  $ctxName already exists: left untouched (/jelt-sl init will add the Stack, Commands and Repository map sections)" }
  else {
    $tpl = [System.IO.File]::ReadAllText((Join-Path $Kit 'templates\CLAUDE.md'))
    if ($Copilot) { $tpl = Convert-ForCopilot $tpl }
    Write-Utf8 $ctx $tpl
    Write-Host "OK  $ctxName created"
  }
  if ($WithSync) {
    $wf = Join-Path $Project '.github\workflows'
    New-Item -ItemType Directory -Force -Path $wf | Out-Null
    $yml = [System.IO.File]::ReadAllText((Join-Path $Kit 'templates\github\jelt-sync.yml'))
    if ($Copilot) { $yml = $yml -replace '\.claude/skills', '.github/skills' }
    Write-Utf8 (Join-Path $wf 'jelt-sync.yml') $yml
    Write-Host "OK  Scheduled Jira sync: .github\workflows\jelt-sync.yml (add the 3 JIRA_* secrets: see docs\GUIDE.md)"
  }
}

$node = Get-Command node -ErrorAction SilentlyContinue
if ($node -and ([int]((node --version).TrimStart('v').Split('.')[0]) -ge 18)) { Write-Host "OK  Node $(node --version)" }
else { Write-Host "!!  Node.js 18+ not found: install it from https://nodejs.org (needed by the skill scripts only)" }
switch ($For) {
  'copilot' { Write-Host "Next: reload VS Code (or your IDE), open Copilot Chat in Agent mode and type /jelt-sl init" }
  'all'     { Write-Host "Next: Claude Code users run /jelt-sl init; Copilot users (VS Code, Agent mode) use the same commands" }
  default   { Write-Host "Next: restart Claude Code, open the project and run /jelt-sl init" }
}
