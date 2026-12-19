# Install the published Nexu app for the current Windows user.
#   irm https://raw.githubusercontent.com/4fuu/nexu/main/install.ps1 | iex
# Works in Windows PowerShell 5.1 and PowerShell 7. Keep this file ASCII: it is served without a charset.
[CmdletBinding()]
param(
    [string]$Version = $(if ($env:NEXU_VERSION) { $env:NEXU_VERSION } else { 'latest' }),
    [string]$InstallDir = $(if ($env:NEXU_INSTALL_DIR) { $env:NEXU_INSTALL_DIR } else { Join-Path (Join-Path $env:LOCALAPPDATA 'Programs') 'Nexu' }),
    [switch]$Uninstall
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
if ($env:OS -ne 'Windows_NT') { throw 'This installer requires Windows. Use install.sh on macOS and Linux.' }

function Test-ScoopManagedPath([string]$Dir) {
    $normalized = ($Dir -replace '\\', '/').TrimEnd([char[]]@('/')).ToLowerInvariant()
    if ($normalized -match '(^|/)scoop/apps/nexu(/|$)') { return $true }
    if ($normalized -match '(^|/)apps/nexu/(current|[0-9]{4}\.[0-9]{1,4}\.[0-9]{1,2})(/|$)') { return $true }
    return $false
}

$architecture = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
if ($architecture -eq 'AMD64') {
    $arch = 'x86_64'
} elseif ($architecture -eq 'ARM64') {
    $arch = 'aarch64'
} else {
    throw "Nexu supports Windows x64 and ARM64; this is $architecture."
}
$InstallDir = [IO.Path]::GetFullPath($InstallDir)
while ($InstallDir.Length -gt 3 -and ($InstallDir.EndsWith('\') -or $InstallDir.EndsWith('/'))) {
    $InstallDir = $InstallDir.Substring(0, $InstallDir.Length - 1)
}
$normalizedDir = $InstallDir.TrimEnd([char[]]@('\', '/'))
$leaf = Split-Path -Leaf $InstallDir
if ($leaf -ieq 'Nex' -or $leaf -ieq 'Nex.exe') {
    throw "Refusing to use the Nex path $InstallDir for Nexu."
}
$legacyDefault = [IO.Path]::GetFullPath((Join-Path (Join-Path $env:LOCALAPPDATA 'Programs') 'Nex')).TrimEnd([char[]]@('\', '/'))
if ($normalizedDir -ieq $legacyDefault) {
    throw "Refusing to use the Nex path $InstallDir for Nexu."
}
if (Test-ScoopManagedPath $normalizedDir) {
    throw "Refusing to modify Scoop-managed Nexu at $InstallDir; use scoop update nexu."
}
$exe = Join-Path $InstallDir 'Nexu.exe'
$server = Join-Path $InstallDir 'nexud.exe'
$programs = if (-not [string]::IsNullOrWhiteSpace($env:NEXU_SHORTCUT_DIR)) {
    $env:NEXU_SHORTCUT_DIR
} else {
    [Environment]::GetFolderPath('Programs')
}
if ([string]::IsNullOrWhiteSpace($programs)) { $programs = Join-Path $env:LOCALAPPDATA 'Programs' }
$programs = [IO.Path]::GetFullPath($programs)
$shortcut = Join-Path $programs 'Nexu.lnk'
# Sessions outlive the window in this server, and Windows cannot replace a
# program that is running: say how to end them, never end them unasked.
$stopFirst = "Nexu is still running. Close it, end its sessions with `"$server`" --stop, then run this again."

function Test-NexuInstall([string]$Dir) {
    $appExe = Join-Path $Dir 'Nexu.exe'
    $appServer = Join-Path $Dir 'nexud.exe'
    $appJson = Join-Path (Join-Path $Dir 'nsh') 'app.json'
    if (-not (Test-Path -LiteralPath $appExe -PathType Leaf)) { return $false }
    if (-not (Test-Path -LiteralPath $appServer -PathType Leaf)) { return $false }
    if (-not (Test-Path -LiteralPath $appJson -PathType Leaf)) { return $false }
    try {
        $config = Get-Content -LiteralPath $appJson -Raw | ConvertFrom-Json
        return ($config.id -eq 'com.4fuu.nexu')
    } catch {
        return $false
    }
}

function Test-NexInstall([string]$Dir) {
    $legacyExe = Join-Path $Dir 'Nex.exe'
    $legacyServer = Join-Path $Dir 'nexd.exe'
    $legacyJson = Join-Path (Join-Path $Dir 'nsh') 'app.json'
    if (Test-Path -LiteralPath $legacyExe -PathType Leaf) { return $true }
    if (Test-Path -LiteralPath $legacyServer -PathType Leaf) { return $true }
    if (Test-Path -LiteralPath $legacyJson -PathType Leaf) {
        try {
            $config = Get-Content -LiteralPath $legacyJson -Raw | ConvertFrom-Json
            return ($config.id -eq 'com.huacnlee.nex')
        } catch {
            return $false
        }
    }
    return $false
}

if ($Uninstall) {
    if (-not (Test-Path -LiteralPath $InstallDir)) { throw "Nexu is not installed in $InstallDir." }
    if (Test-NexInstall $InstallDir) { throw "Refusing to remove Nex at $InstallDir." }
    if (-not (Test-NexuInstall $InstallDir)) { throw "$InstallDir does not hold Nexu." }
    $removed = "$InstallDir.removed-" + [Guid]::NewGuid().ToString('N')
    try { Move-Item -LiteralPath $InstallDir -Destination $removed } catch { throw $stopFirst }
    Remove-Item -LiteralPath $removed -Recurse -Force
    if (Test-Path -LiteralPath $shortcut -PathType Leaf) {
        $removeShortcut = $false
        try {
            $shell = New-Object -ComObject WScript.Shell
            $existingShortcut = $shell.CreateShortcut($shortcut)
            $removeShortcut = ($existingShortcut.TargetPath -ieq $exe)
        } catch {
            $removeShortcut = $false
        }
        if ($removeShortcut) {
            Remove-Item -LiteralPath $shortcut -Force -ErrorAction SilentlyContinue
        }
    }
    Write-Host 'Removed Nexu. Settings were kept.'
    return
}

$repository = 'https://github.com/4fuu/nexu'
if ($Version -eq 'latest') {
    try { $release = Invoke-RestMethod -UseBasicParsing -Uri 'https://api.github.com/repos/4fuu/nexu/releases/latest' }
    catch { throw "Could not find a release of Nexu. See $repository/releases." }
    $Version = $release.tag_name
}
$Version = $Version -replace '^v', ''
$versionPattern = '^[0-9]{4}\.([1-9](0[1-9]|[12][0-9]|3[01])|1[0-2](0[1-9]|[12][0-9]|3[01]))\.([1-9]|[1-9][0-9])$'
if ($Version -notmatch $versionPattern) {
    throw 'Version must be a Nexu release version such as 2026.1219.1 or v2026.1219.1.'
}
$asset = if ($arch -eq 'aarch64') { 'nexu-windows-aarch64.zip' } else { 'nexu-windows-x86_64.zip' }
$base = "$repository/releases/download/v$Version"
$work = Join-Path ([IO.Path]::GetTempPath()) ('nexu-install-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work | Out-Null
try {
    Write-Host "Downloading Nexu $Version for Windows ($arch)..."
    $archive = Join-Path $work $asset
    Invoke-WebRequest -UseBasicParsing -Uri "$base/$asset" -OutFile $archive
    $checksums = Join-Path $work 'SHA256SUMS'
    Invoke-WebRequest -UseBasicParsing -Uri "$base/SHA256SUMS" -OutFile $checksums
    $expected = @(Get-Content -LiteralPath $checksums | ForEach-Object {
        if ($_ -match '^([a-fA-F0-9]{64})\s+\*?(.+)$' -and $Matches[2] -ceq $asset) { $Matches[1] }
    })
    if ($expected.Count -ne 1) { throw "Missing or ambiguous checksum for $asset" }
    if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ine $expected[0]) {
        throw 'Checksum verification failed; nothing was installed.'
    }

    # Only entries inside the app's one top-level directory.
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [IO.Compression.ZipFile]::OpenRead($archive)
    try {
        foreach ($entry in $zip.Entries) {
            $name = $entry.FullName -replace '\\', '/'
            if (-not $name.StartsWith('Nexu/') -or $name -match '(^|/)\.\.(/|$)' -or $name -match ':') {
                throw 'Release archive contains an unsafe path.'
            }
        }
    } finally { $zip.Dispose() }
    $unpacked = Join-Path $work 'unpacked'
    Expand-Archive -LiteralPath $archive -DestinationPath $unpacked
    $app = Join-Path $unpacked 'Nexu'
    $appJson = Join-Path (Join-Path $app 'nsh') 'app.json'
    foreach ($file in 'Nexu.exe', 'nexud.exe') {
        if (-not (Test-Path -LiteralPath (Join-Path $app $file) -PathType Leaf)) {
            throw "Release archive is missing $file."
        }
    }
    if (-not (Test-Path -LiteralPath $appJson -PathType Leaf)) {
        throw 'Release archive is missing nsh/app.json.'
    }
    $appConfig = Get-Content -LiteralPath $appJson -Raw | ConvertFrom-Json
    if ($appConfig.id -ne 'com.4fuu.nexu') { throw 'Release archive does not contain Nexu.' }

    if ((Test-Path -LiteralPath $InstallDir) -and -not (Test-Path -LiteralPath $InstallDir -PathType Container)) {
        throw "$InstallDir is not Nexu; nothing was replaced."
    }
    if (Test-Path -LiteralPath $InstallDir) {
        if (Test-NexInstall $InstallDir) { throw "Refusing to replace Nex at $InstallDir. Nexu installs beside Nex." }
        if (-not (Test-NexuInstall $InstallDir)) { throw "$InstallDir is not Nexu; nothing was replaced." }
    }

    # Replace the app as a unit; put the previous version back if that fails.
    $parent = Split-Path -Parent $InstallDir
    New-Item -ItemType Directory -Path $parent -Force | Out-Null
    $staging = Join-Path $parent ('.nexu-install-' + [Guid]::NewGuid().ToString('N'))
    Move-Item -LiteralPath $app -Destination $staging
    $previous = Join-Path $parent ('.nexu-previous-' + [Guid]::NewGuid().ToString('N'))
    $movedPrevious = $false
    try {
        if (Test-Path -LiteralPath $InstallDir) {
            try { Move-Item -LiteralPath $InstallDir -Destination $previous } catch { throw $stopFirst }
            $movedPrevious = $true
        }
        try {
            Move-Item -LiteralPath $staging -Destination $InstallDir
        } catch {
            if ($movedPrevious -and (Test-Path -LiteralPath $previous)) {
                Move-Item -LiteralPath $previous -Destination $InstallDir
                $movedPrevious = $false
            }
            throw 'Could not replace the installed app; the previous version was kept.'
        }
        if (-not (Test-NexuInstall $InstallDir)) {
            Remove-Item -LiteralPath $InstallDir -Recurse -Force -ErrorAction SilentlyContinue
            if ($movedPrevious -and (Test-Path -LiteralPath $previous)) {
                Move-Item -LiteralPath $previous -Destination $InstallDir
                $movedPrevious = $false
                if (-not (Test-NexuInstall $InstallDir)) {
                    throw 'Could not restore the previous version.'
                }
            }
            throw 'Could not verify the installed app; the previous version was kept.'
        }
        if ($movedPrevious) {
            Remove-Item -LiteralPath $previous -Recurse -Force -ErrorAction SilentlyContinue
            $movedPrevious = $false
        }
    } finally {
        if (Test-Path -LiteralPath $staging) {
            Remove-Item -LiteralPath $staging -Recurse -Force -ErrorAction SilentlyContinue
        }
    }

    New-Item -ItemType Directory -Path $programs -Force | Out-Null
    $shell = New-Object -ComObject WScript.Shell
    $link = $shell.CreateShortcut($shortcut)
    $link.TargetPath = $exe
    $link.WorkingDirectory = [Environment]::GetFolderPath('UserProfile')
    $link.IconLocation = "$exe,0"
    $link.Save()
    Write-Host "Installed $InstallDir. Open Nexu from the Start menu; it updates itself from then on."
} finally {
    Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
}
