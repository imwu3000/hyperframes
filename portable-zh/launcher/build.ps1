$ErrorActionPreference='Stop'
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /win32icon:launcher\app.ico /out:HyperFrames.exe /r:System.Windows.Forms.dll /r:System.Drawing.dll launcher\Launcher.cs launcher\LauncherText.cs launcher\Group.cs
    if($LASTEXITCODE -ne 0){throw 'Launcher compilation failed'}
}finally{ Pop-Location }
