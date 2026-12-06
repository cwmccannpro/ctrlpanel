param([switch]$Prepare)

$ErrorActionPreference = 'Stop'
$usageRoot = Split-Path $PSScriptRoot -Parent
$usageLocal = Join-Path ([Environment]::GetFolderPath('UserProfile')) '.ctrlpanel'
$usageCredential = Join-Path $usageLocal 'agent-usage-credential.dpapi'
$usageTask = 'CTRLpanel Agent Usage Sync'

if ($Prepare) {
  New-Item -ItemType Directory -Path $usageLocal -Force | Out-Null
  if (Test-Path -LiteralPath $usageCredential) {
    $secure = (Get-Content -LiteralPath $usageCredential -Raw).Trim() | ConvertTo-SecureString
    $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { $key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer) }
  } else {
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) }
    finally { $rng.Dispose() }
    $key = 'ctpu_' + ([BitConverter]::ToString($bytes)).Replace('-', '').ToLowerInvariant()
    $key | ConvertTo-SecureString -AsPlainText -Force | ConvertFrom-SecureString |
      Set-Content -LiteralPath $usageCredential
  }
  if ($key -cnotmatch '^ctpu_[a-f0-9]{64}$') { throw 'Invalid usage credential.' }
  $sha = [Security.Cryptography.SHA256]::Create()
  try { ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($key)))).Replace('-', '').ToLowerInvariant() }
  finally { $sha.Dispose() }
  return
}

if (!(Test-Path -LiteralPath $usageCredential)) { throw 'Prepare and provision the desktop credential before installing.' }
$node = (Get-Command node.exe -ErrorAction Stop).Source
$publisher = Join-Path $PSScriptRoot 'agent-usage-publish.mjs'
$usageUser = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$action = New-ScheduledTaskAction -Execute "$env:WINDIR\System32\conhost.exe" -Argument ('--headless "' + $node + '" "' + $publisher + '"') -WorkingDirectory $usageRoot
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $usageUser
$principal = New-ScheduledTaskPrincipal -UserId $usageUser -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -MultipleInstances IgnoreNew -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Stop-ScheduledTask -TaskName $usageTask -ErrorAction SilentlyContinue
Register-ScheduledTask -TaskName $usageTask -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Syncs Codex and Claude Code usage percentages and reset times to CTRLpanel.' -Force | Out-Null
Start-ScheduledTask -TaskName $usageTask
Write-Output 'CTRLpanel agent usage sync installed and started.'
