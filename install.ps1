param(
    [string]$BusDir = (Join-Path $env:USERPROFILE ".antigravity-agent-bus")
)
$ErrorActionPreference = "Stop"

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) { throw "Node.js 18+ is required. Please install Node.js first." }

$pluginDir = Join-Path $env:USERPROFILE ".gemini\config\plugins\agent-bus"
$scriptsDir = Join-Path $pluginDir "scripts"
$rulesDir   = Join-Path $pluginDir "rules"
$skillsDir  = Join-Path $pluginDir "skills\agent-bus"

New-Item -ItemType Directory -Force -Path $scriptsDir, $rulesDir, $skillsDir, $BusDir | Out-Null

# Copy clean plugin scripts
Copy-Item -Path (Join-Path $PSScriptRoot "scripts\*.mjs") -Destination $scriptsDir -Force
Copy-Item -Path (Join-Path $PSScriptRoot "plugin.json") -Destination $pluginDir -Force

# Render mcp_config.json with user's exact local path & bus dir
$mcpScript = (Join-Path $scriptsDir "mcp-server.mjs")
$mcpJson = @{
    mcpServers = @{
        "agent-bus" = @{
            command = "node"
            args    = @($mcpScript)
            env     = @{
                AGENT_BUS_DIR = $BusDir
            }
        }
    }
} | ConvertTo-Json -Depth 6
[System.IO.File]::WriteAllText((Join-Path $pluginDir "mcp_config.json"), $mcpJson + "`n", (New-Object System.Text.UTF8Encoding($false)))

# Render AGENTS.md & SKILL.md with exact installed paths
$busScript = (Join-Path $scriptsDir "bus.mjs")
$agentsTpl = Get-Content (Join-Path $PSScriptRoot "templates\AGENTS.md") -Raw
$agentsOut = $agentsTpl.Replace("__BUS_DIR__", $BusDir).Replace("__BUS_SCRIPT__", $busScript)
[System.IO.File]::WriteAllText((Join-Path $rulesDir "AGENTS.md"), $agentsOut, (New-Object System.Text.UTF8Encoding($false)))

$skillTpl = Get-Content (Join-Path $PSScriptRoot "templates\SKILL.md") -Raw
$skillOut = $skillTpl.Replace("__BUS_DIR__", $BusDir).Replace("__BUS_SCRIPT__", $busScript)
[System.IO.File]::WriteAllText((Join-Path $skillsDir "SKILL.md"), $skillOut, (New-Object System.Text.UTF8Encoding($false)))

# Write handy CLI wrapper inside bus directory
$cmdBody = "@echo off`r`nset AGENT_BUS_DIR=$BusDir`r`nnode `"$busScript`" %*`r`n"
[System.IO.File]::WriteAllText((Join-Path $BusDir "agent-bus.cmd"), $cmdBody, (New-Object System.Text.UTF8Encoding($false)))

Write-Host "[OK] Antigravity Agent Bus installed!" -ForegroundColor Green
Write-Host "  Plugin : $pluginDir"
Write-Host "  Data   : $BusDir"
Write-Host "  CLI    : $(Join-Path $BusDir 'agent-bus.cmd') peers"
Write-Host "Restart Antigravity once to auto-load the MCP server (CLI works immediately in open windows)."
