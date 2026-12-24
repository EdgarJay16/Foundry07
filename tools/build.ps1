param([string]$Blender="$PSScriptRoot\..\..\Toolchain\F07\blender-4.3.2-windows-x64\blender.exe")
$ErrorActionPreference='Stop'
& "$PSScriptRoot\crew.ps1" -Blender $Blender
& "$PSScriptRoot\armory.ps1" -Blender $Blender
