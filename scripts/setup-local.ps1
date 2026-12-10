param(
    [string]$NodeDirectory,
    [switch]$Seed
)

$ErrorActionPreference = 'Stop'

if ($NodeDirectory) {
    $nodeRoot = (Resolve-Path -LiteralPath $NodeDirectory).Path
    $env:Path = "$nodeRoot;$env:Path"
}

$node = Get-Command node.exe -ErrorAction SilentlyContinue
$npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
if (-not $node -or -not $npm) {
    throw 'Install Node.js 24 LTS with npm, or pass -NodeDirectory with the folder containing node.exe and npm.cmd.'
}

function Invoke-Npm {
    & $npm.Source @args
    if ($LASTEXITCODE -ne 0) {
        throw "npm exited with code $LASTEXITCODE while running: $($args -join ' ')"
    }
}

Push-Location (Join-Path $PSScriptRoot '..')
try {
    if (Test-Path -LiteralPath 'package-lock.json' -PathType Leaf) {
        Invoke-Npm ci
    } else {
        Invoke-Npm install
    }
    Invoke-Npm run setup
    if (-not (Test-Path -LiteralPath 'server/.env' -PathType Leaf)) {
        Invoke-Npm run keys:dev
    }
    if ($Seed) {
        Invoke-Npm run seed
    }
} finally {
    Pop-Location
}
