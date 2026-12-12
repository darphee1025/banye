# Run from Windows PowerShell with -Package pointing to the portable EXE.
param([Parameter(Mandatory=$true)][string]$Package)
$ErrorActionPreference = 'Stop'
$packagePath = (Get-Item -LiteralPath $Package).FullName
$folder = Join-Path ([IO.Path]::GetTempPath()) ('Banye-test-' + [guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $folder
$launcher = $null
try {
    $portable = Join-Path $folder 'Banye-Portable.exe'
    Copy-Item -LiteralPath $packagePath -Destination $portable
    $name = 'portable test ' + [char]0x4e2d + [char]0x6587 + '.md'
    $sample = Join-Path $folder $name
    [IO.File]::WriteAllText($sample, '# Portable smoke test')
    $launcher = Start-Process -FilePath $portable -WorkingDirectory $folder -ArgumentList ([char]34 + $sample + [char]34) -PassThru
    $deadline = (Get-Date).AddSeconds(90)
    $window = $null
    do {
        Start-Sleep -Milliseconds 400
        $children = Get-CimInstance Win32_Process -Filter ('ParentProcessId = ' + $launcher.Id)
        foreach ($child in $children) {
            $process = Get-Process -Id $child.ProcessId -ErrorAction SilentlyContinue
            if ($process -and $process.MainWindowTitle.StartsWith($name)) {
                $window = $process
                break
            }
        }
    } until ($window -or $launcher.HasExited -or (Get-Date) -ge $deadline)
    if (-not $window) { throw 'The portable editor did not open the test document.' }
    if (-not $window.CloseMainWindow()) { throw 'The test window could not close.' }
    if (-not $launcher.WaitForExit(30000)) { throw 'The portable launcher did not exit.' }
    if ($launcher.ExitCode -ne 0) { throw 'The launcher reported a nonzero exit code.' }
    if (-not (Test-Path -LiteralPath (Join-Path $folder 'Banye-Data\Local Storage\leveldb'))) {
        throw 'The portable settings database was not created beside the EXE.'
    }
    Write-Output 'PASS: Windows portable launch, Unicode Markdown path, adjacent settings database and clean exit.'
} finally {
    if ($launcher -and -not $launcher.HasExited) {
        taskkill.exe /PID $launcher.Id /T /F | Out-Null
        $null = $launcher.WaitForExit(10000)
    }
    Remove-Item -LiteralPath $folder -Recurse -Force
}
