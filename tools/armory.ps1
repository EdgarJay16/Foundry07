param(
 [string]$Blender="$PSScriptRoot\..\..\Toolchain\F07\blender-4.3.2-windows-x64\blender.exe",
 [string]$Models='0,1,2,3,4,5,6,7,w6,w7,w8,w9,w10,w11,atlas,fittings',
 [double]$MinCommitGiB=0,
 [int]$WaitSeconds=0,
 [ValidatePattern('^(?:[0-5]|w(?:[6-9]|10|11))(?:,(?:[0-5]|w(?:[6-9]|10|11))){0,5}$')]
 [string]$ProofModels='2,w11'
)
$ErrorActionPreference='Stop'
& "$PSScriptRoot\cache.ps1" {
 $reports=New-Item -ItemType Directory -Path "$PSScriptRoot\..\review\polish" -Force
 $drive=[IO.DriveInfo]::new("C")
 $baseline=$drive.AvailableFreeSpace
 $queue=foreach($task in $Models.Split(',')){
  if($task -eq 'strips'){foreach($index in 0..10){"strip$index"}}
  else{$task}
 }
 foreach ($model in $queue) {
  if ($model -notmatch '^(?:[0-7]|w(?:[6-9]|10|11)|atlas|fittings|proof|strip(?:[0-9]|10))$'){throw "Unsupported job $model"}
  $argv=@('-b','--factory-startup','-t','2','--python-exit-code','1','--python')
  $reserve=0.6
  if($model -match '^strip([0-9]|10)$'){
   $argv+=@('kit_atlas.py','--','--strip',$Matches[1])
  }elseif($model -eq 'fittings'){
   Push-Location -LiteralPath "$PSScriptRoot\.."
   try{
    & node --no-warnings --experimental-loader ./tools/three-alias.mjs tools/fitting-matrices.mjs
    if($LASTEXITCODE){throw 'Attachment pose export failed'}
   }finally{Pop-Location}
   $argv+=@('kit_atlas.py','--','--fittings')
   $reserve=3.2
  }elseif($model -eq 'atlas' -or $model -eq 'proof'){
   $argv+='kit_atlas.py'
   if($model -eq 'proof'){$argv+=@('--','--proof',$ProofModels)}
   $reserve=1.55
  }else{$argv+=@('armory.py','--',$model)}
  if($MinCommitGiB -gt 0){
   $s= & python "$PSScriptRoot\reserve.py" | ConvertFrom-Json
   $until=[DateTime]::UtcNow.AddSeconds($WaitSeconds)
   while($s.commit -lt ($MinCommitGiB+$reserve) -and [DateTime]::UtcNow -lt $until){
    Start-Sleep -Seconds 6
    $s= & python "$PSScriptRoot\reserve.py" | ConvertFrom-Json
   }
   $low=$s.commit
   if($s.commit -lt ($MinCommitGiB+$reserve)){throw "Insufficient headroom for $model ($low GiB)"}
  }
  $log=Join-Path $reports.FullName "armory-$model.log"
  $err=Join-Path $reports.FullName "armory-$model.err"
  $job=Start-Process -FilePath $Blender -WindowStyle Hidden -PassThru -WorkingDirectory $PSScriptRoot -ArgumentList $argv -RedirectStandardOutput $log -RedirectStandardError $err
  if($MinCommitGiB -gt 0){
   while(!$job.WaitForExit(350)){
    $s= & python "$PSScriptRoot\reserve.py" | ConvertFrom-Json
    if($s.commit -lt $low){$low=$s.commit}
    if($s.commit -lt $MinCommitGiB -or ($baseline-$drive.AvailableFreeSpace) -gt 280MB){
     if(!$job.HasExited){$job.Kill();$job.WaitForExit()}
     throw "Stopped this render on reserve threshold, commit $low GiB"
    }
   }
   Write-Output "$model minimum commit headroom $low GiB"
  }
  $job.WaitForExit()
  if($job.ExitCode){Get-Content -LiteralPath $err -Tail 12; Get-Content -LiteralPath $log -Tail 8;throw "Blender failed on $model"}
  if($model -eq 'atlas'){
   & python "$PSScriptRoot\armory_strip.py" --single
   if($LASTEXITCODE){throw 'Inventory atlas assembly failed'}
  }
  if($model -eq 'fittings'){
   & python "$PSScriptRoot\fitting-sheet.py"
   if($LASTEXITCODE){throw 'Attachment atlas assembly failed'}
  }
 }
 if($Models.Split(',') -contains 'strips'){
  & python "$PSScriptRoot\armory_strip.py"
  if($LASTEXITCODE){throw 'Inventory atlas assembly failed'}
 }
}
