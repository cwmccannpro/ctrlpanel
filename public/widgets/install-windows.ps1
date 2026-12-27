# Builds and starts the CTRLpanel desktop widget for the signed-in Windows user.
#   powershell -ExecutionPolicy Bypass -File install-windows.ps1              install or update
#   powershell -ExecutionPolicy Bypass -File install-windows.ps1 -Uninstall   remove it and its saved key
#   -BuildOnly <file.exe>                                                    compile only, install nothing
param([switch]$Uninstall, [string]$BuildOnly, [string]$Server = 'https://ctrlpanel.cwmccann.pro')
$ErrorActionPreference = 'Stop'
$taskName = 'CTRLpanel Desktop Widget'
$folder = Join-Path ([Environment]::GetFolderPath('UserProfile')) '.ctrlpanel\widget'
$exe = Join-Path $folder 'CtrlpanelWidget.exe'

function Build-Widget([string]$Target) {
  $beside = if ($PSScriptRoot) { Join-Path $PSScriptRoot 'windows.cs' }
  if ($beside -and (Test-Path -LiteralPath $beside)) { $code = [IO.File]::ReadAllText($beside) }
  else {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    $client = New-Object Net.WebClient; $client.Encoding = [Text.Encoding]::UTF8
    $code = $client.DownloadString("$Server/widgets/windows.cs")
  }
  Add-Type -TypeDefinition $code -OutputAssembly $Target -OutputType WindowsApplication -ReferencedAssemblies PresentationFramework, PresentationCore, WindowsBase, System.Xaml, System.Net.Http, System.Web.Extensions, System.Security, System.Core
}

if ($BuildOnly) { Build-Widget $BuildOnly; Write-Output "Built $BuildOnly"; return }

Stop-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
Get-Process CtrlpanelWidget -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $exe } | ForEach-Object { Stop-Process -Id $_.Id -Force; $_.WaitForExit(5000) | Out-Null }

if ($Uninstall) {
  Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
  foreach ($name in 'CtrlpanelWidget.exe', 'widget.json') { Remove-Item -LiteralPath (Join-Path $folder $name) -Force -ErrorAction SilentlyContinue }
  Write-Output 'CTRLpanel widget removed. Revoke its key in Settings, Widgets.'
  return
}

New-Item -ItemType Directory -Path $folder -Force | Out-Null
$fresh = Join-Path $folder 'CtrlpanelWidget.new.exe'
Build-Widget $fresh
Move-Item -LiteralPath $fresh -Destination $exe -Force
$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName $taskName -Force -Action (New-ScheduledTaskAction -Execute $exe -WorkingDirectory $folder) -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $user) `
  -Principal (New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited) -Settings $settings -Description 'Quick capture to your CTRLpanel task board.' | Out-Null
Start-ScheduledTask -TaskName $taskName
Write-Output 'CTRLpanel widget installed. Paste your widget key into it.'
