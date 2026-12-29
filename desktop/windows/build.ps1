$ErrorActionPreference = 'Stop'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$destination = Join-Path $root 'public/desktop'
New-Item -ItemType Directory -Path $destination -Force | Out-Null
$output = Join-Path $destination 'Velvet-Ox.exe'
$source = (Resolve-Path (Join-Path $PSScriptRoot 'VelvetOx.cs')).Path
$icon = (Resolve-Path (Join-Path $PSScriptRoot 'velvet-ox.ico')).Path
& $compiler /nologo /optimize+ /target:winexe "/out:$output" "/win32icon:$icon" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll $source
if ($LASTEXITCODE -ne 0) { throw 'Windows build failed.' }
Write-Output $output
