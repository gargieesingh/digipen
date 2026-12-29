$ErrorActionPreference = "Stop"
$setup = Start-Process -FilePath $env:START_EXE -ArgumentList "/S" -PassThru -Wait
if ($setup.ExitCode -ne 0) { throw "Initial install failed" }
$exe = Join-Path $env:LOCALAPPDATA "DigiPen\digipen.exe"
function Read-DigiPenVersion {
    $v = [Diagnostics.FileVersionInfo]::GetVersionInfo($exe)
    return "$($v.FileMajorPart).$($v.FileMinorPart).$($v.FileBuildPart)"
}
if ((Read-DigiPenVersion) -ne $env:FIRST) { throw "Unexpected initial version" }
$app = Start-Process -FilePath $exe -PassThru
try {
    foreach ($tick in 1..120) {
        Start-Sleep -Seconds 1
        if (!$app.HasExited -or !(Test-Path -LiteralPath $exe)) { continue }
        $next = @(Get-Process -Name digipen -ErrorAction SilentlyContinue | Where-Object Path -EQ $exe)
        if ($next.Count -eq 1 -and (Read-DigiPenVersion) -eq $env:SECOND) {
            Write-Output "PASS installed and restarted DigiPen $env:SECOND"
            exit 0
        }
    }
    throw "Timed out waiting for the upgraded application to restart"
} finally {
    Get-Process -Name digipen -ErrorAction SilentlyContinue | Where-Object Path -EQ $exe | Stop-Process
}
