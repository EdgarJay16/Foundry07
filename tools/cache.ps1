# Run the build with project-local paths before starting Blender. Restore
# the calling PowerShell session even when a child raises an error.
param([Parameter(Mandatory)][scriptblock]$Build)
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath("$PSScriptRoot\..\.cache")
$previous = @{}
try {
    foreach ($line in Get-Content -LiteralPath "$PSScriptRoot\cache.env") {
        $name, $folder = $line -split '=', 2
        $path = [IO.Path]::GetFullPath((Join-Path $root $folder))
        [IO.Directory]::CreateDirectory($path) | Out-Null
        $previous[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
        [Environment]::SetEnvironmentVariable($name, $path, 'Process')
    }
    $previous['F07_DEV_CACHE'] = $env:F07_DEV_CACHE
    $env:F07_DEV_CACHE = $root
    & $Build
} finally {
    foreach ($name in $previous.Keys) {
        [Environment]::SetEnvironmentVariable($name, $previous[$name], 'Process')
    }
}
