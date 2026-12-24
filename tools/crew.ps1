param([string]$Blender="$PSScriptRoot\..\..\Toolchain\F07\blender-4.3.2-windows-x64\blender.exe")
$ErrorActionPreference = 'Stop'
& "$PSScriptRoot\cache.ps1" {
    foreach ($model in @('crew','sleeves','cargo')) {
        $result = Start-Process -FilePath $Blender -WindowStyle Hidden -PassThru -Wait -WorkingDirectory $PSScriptRoot -ArgumentList @('-b','--factory-startup','-t','2','--python-exit-code','1','--python','rig.py','--',$model) -RedirectStandardOutput "$PSScriptRoot\..\review\build-$model.log" -RedirectStandardError "$PSScriptRoot\..\review\build-$model.err"
        if ($result.ExitCode) { throw "Blender failed to generate $model" }
    }
}
