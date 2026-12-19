# Local isolation tests for install.ps1 using synthetic zip fixtures and
# mocked GitHub/COM calls. Runs with PowerShell 7 on any OS here; real Windows
# behavior still needs a Windows runner.
$ErrorActionPreference = 'Stop'
Import-Module Microsoft.PowerShell.Archive
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$root = Join-Path ([IO.Path]::GetTempPath()) ('nexu-ps-test-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $root | Out-Null

function Assert-True([bool]$Condition, [string]$Message) {
    if (-not $Condition) { throw "FAIL: $Message" }
}

function Assert-Throws([scriptblock]$Action, [string]$Pattern) {
    $failed = $false
    $message = ''
    try { & $Action } catch { $failed = $true; $message = $_.Exception.Message }
    if (-not $failed) { throw "FAIL: expected failure matching $Pattern" }
    if ($message -notmatch $Pattern) { throw "FAIL: expected $Pattern, got: $message" }
}

function New-Zip([string]$Source, [string]$Destination) {
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    if (Test-Path -LiteralPath $Destination) { Remove-Item -LiteralPath $Destination -Force }
    [IO.Compression.ZipFile]::CreateFromDirectory($Source, $Destination)
}

function New-WindowsFixture([string]$Version, [string]$Root) {
    $base = Join-Path $Root "fixtures/$Version"
    $rels = Join-Path $Root "releases/$Version"
    New-Item -ItemType Directory -Path $rels -Force | Out-Null
    foreach ($arch in 'x86_64', 'aarch64') {
        $dir = Join-Path $base "$arch/Nexu"
        $nsh = Join-Path $dir 'nsh'
        New-Item -ItemType Directory -Path $nsh -Force | Out-Null
        Set-Content -LiteralPath (Join-Path $dir 'Nexu.exe') -Value "exe-$arch" -NoNewline
        Set-Content -LiteralPath (Join-Path $dir 'nexud.exe') -Value "server-$arch" -NoNewline
        $id = if ($Version -like '*wrongid*') { 'com.huacnlee.nex' } else { 'com.4fuu.nexu' }
        Set-Content -LiteralPath (Join-Path $nsh 'app.json') -Value (@{ name = 'Nexu'; id = $id; version = $Version } | ConvertTo-Json -Compress) -NoNewline
        $zip = Join-Path $rels "nexu-windows-$arch.zip"
        New-Zip (Join-Path $base $arch) $zip
        $hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
        Add-Content -LiteralPath (Join-Path $rels 'SHA256SUMS') -Value "$hash  nexu-windows-$arch.zip"
    }
}

function Read-Sums([string]$Version, [string]$Root) {
    (Get-Content -LiteralPath (Join-Path $Root "releases/$Version/SHA256SUMS") -Raw)
}

try {
    $env:OS = 'Windows_NT'
    $env:PROCESSOR_ARCHITEW6432 = ''
    $env:PROCESSOR_ARCHITECTURE = 'AMD64'
    $env:LOCALAPPDATA = Join-Path $root 'localappdata'
    New-Item -ItemType Directory -Path $env:LOCALAPPDATA -Force | Out-Null
    $env:FAKE_RELEASES = Join-Path $root 'releases'
    $env:FAKE_LATEST = '2026.1219.1'
    $env:NEXU_SHORTCUT_DIR = Join-Path $root 'start-menu'
    $shortcutPath = Join-Path $env:NEXU_SHORTCUT_DIR 'Nexu.lnk'
    $shortcutKey = $shortcutPath.ToLowerInvariant()
    $global:ShortcutCreated = $false
    $global:Shortcuts = @{}
    Assert-True ($shortcutPath.StartsWith([IO.Path]::GetFullPath($root), [StringComparison]::OrdinalIgnoreCase)) 'shortcut test path is not isolated'

    function Invoke-RestMethod {
        param([switch]$UseBasicParsing, [string]$Uri)
        if ($Uri -match '/releases/latest$') {
            return [pscustomobject]@{ tag_name = 'v' + $env:FAKE_LATEST }
        }
        throw "unexpected Invoke-RestMethod $Uri"
    }
    function Invoke-WebRequest {
        param([switch]$UseBasicParsing, [string]$Uri, [string]$OutFile)
        if ($Uri -notmatch '/releases/download/v(.+?)/([^/]+)$') { throw "unexpected URL $Uri" }
        $version = $Matches[1]
        $name = $Matches[2]
        $src = Join-Path (Join-Path $env:FAKE_RELEASES $version) $name
        if (-not (Test-Path -LiteralPath $src -PathType Leaf)) { throw "404 $Uri" }
        Copy-Item -LiteralPath $src -Destination $OutFile -Force
    }
    function New-Object {
        if (($args -contains '-ComObject') -and ($args -contains 'WScript.Shell')) {
            $shell = [pscustomobject]@{}
            $shell | Add-Member -MemberType ScriptMethod -Name CreateShortcut -Value {
                param([string]$path)
                $full = [IO.Path]::GetFullPath($path)
                $key = $full.ToLowerInvariant()
                $existing = if ($global:Shortcuts.ContainsKey($key)) { $global:Shortcuts[$key] } else { $null }
                $target = ''
                $working = ''
                $icon = ''
                if ($null -ne $existing) {
                    $target = $existing.TargetPath
                    $working = $existing.WorkingDirectory
                    $icon = $existing.IconLocation
                }
                $link = [pscustomobject]@{
                    TargetPath = $target
                    WorkingDirectory = $working
                    IconLocation = $icon
                    _Path = $full
                }
                $link | Add-Member -MemberType ScriptMethod -Name Save -Value {
                    $key = ([IO.Path]::GetFullPath($this._Path)).ToLowerInvariant()
                    $global:Shortcuts[$key] = [pscustomobject]@{
                        TargetPath = $this.TargetPath
                        WorkingDirectory = $this.WorkingDirectory
                        IconLocation = $this.IconLocation
                    }
                    $global:ShortcutCreated = $true
                    $dir = Split-Path -Parent $this._Path
                    if (-not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
                    Set-Content -LiteralPath $this._Path -Value $this.TargetPath -NoNewline
                }
                return $link
            }
            return $shell
        }
        Microsoft.PowerShell.Utility\New-Object @args
    }

    function New-FakeNexu([string]$Dir) {
        New-Item -ItemType Directory -Path (Join-Path $Dir 'nsh') -Force | Out-Null
        Set-Content -LiteralPath (Join-Path $Dir 'Nexu.exe') -Value 'old-exe' -NoNewline
        Set-Content -LiteralPath (Join-Path $Dir 'nexud.exe') -Value 'old-server' -NoNewline
        Set-Content -LiteralPath (Join-Path (Join-Path $Dir 'nsh') 'app.json') -Value (@{ name = 'Nexu'; id = 'com.4fuu.nexu'; version = '2026.1219.1' } | ConvertTo-Json -Compress) -NoNewline
        Set-Content -LiteralPath (Join-Path $Dir 'keep.txt') -Value 'keep' -NoNewline
    }

    $v1 = '2026.1219.1'
    $v2 = '2026.1220.1'
    $v3 = '2026.1220.2'
    $v4 = '2026.1220.3'
    $v5 = '2026.1220.4'
    New-WindowsFixture $v1 $root
    New-WindowsFixture $v2 $root
    New-WindowsFixture $v3 $root
    New-WindowsFixture $v4 $root
    New-WindowsFixture $v5 $root
    # v2 has a bad checksum; v3 is missing nexud.exe.
    Set-Content -LiteralPath (Join-Path $root "releases/$v2/SHA256SUMS") -Value ((('0' * 64) + '  nexu-windows-x86_64.zip'), (('0' * 64) + '  nexu-windows-aarch64.zip'))
    $v3dir = Join-Path $root "fixtures/$v3/x86_64/Nexu"
    Remove-Item -LiteralPath (Join-Path $v3dir 'nexud.exe') -Force
    New-Zip (Join-Path $root "fixtures/$v3/x86_64") (Join-Path $root "releases/$v3/nexu-windows-x86_64.zip")
    $v3hash = (Get-FileHash -LiteralPath (Join-Path $root "releases/$v3/nexu-windows-x86_64.zip") -Algorithm SHA256).Hash.ToLowerInvariant()
    $v3arm = (Get-Content -LiteralPath (Join-Path $root "releases/$v3/SHA256SUMS") | Where-Object { $_ -match 'aarch64' })
    Set-Content -LiteralPath (Join-Path $root "releases/$v3/SHA256SUMS") -Value @("$v3hash  nexu-windows-x86_64.zip", $v3arm)

    function Install-Nexu([string[]]$Arguments) {
        $params = @{}
        for ($i = 0; $i -lt $Arguments.Count; $i++) {
            $name = $Arguments[$i]
            if ($name -eq '-Uninstall') {
                $params['Uninstall'] = $true
                continue
            }
            $params[$name.TrimStart('-')] = $Arguments[$i + 1]
            $i++
        }
        & (Join-Path $repo 'install.ps1') @params
    }

    # 1. x64 install, shortcut and uninstall.
    $install1 = Join-Path $root 'programs/Nexu'
    $global:ShortcutCreated = $false
    Install-Nexu @('-Version', "v$v1", '-InstallDir', $install1)
    Assert-True (Test-Path -LiteralPath (Join-Path $install1 'Nexu.exe')) 'Nexu.exe missing after install'
    Assert-True (Test-Path -LiteralPath (Join-Path $install1 'nexud.exe')) 'nexud.exe missing after install'
    Assert-True ((Get-Content -LiteralPath (Join-Path $install1 'Nexu.exe') -Raw) -eq 'exe-x86_64') 'x64 executable expected'
    $appJson = Get-Content -LiteralPath (Join-Path (Join-Path $install1 'nsh') 'app.json') -Raw | ConvertFrom-Json
    Assert-True ($appJson.id -eq 'com.4fuu.nexu' -and $appJson.version -eq $v1) 'installed app.json mismatch'
    Assert-True $global:ShortcutCreated 'shortcut was not created'
    Assert-True (Test-Path -LiteralPath $shortcutPath -PathType Leaf) 'isolated shortcut file was not created'
    Assert-True ($global:Shortcuts[$shortcutKey].TargetPath -eq (Join-Path $install1 'Nexu.exe')) 'shortcut target mismatch'
    Install-Nexu @('-InstallDir', $install1, '-Uninstall')
    Assert-True (-not (Test-Path -LiteralPath $install1)) 'install dir remained after uninstall'
    Assert-True (-not (Test-Path -LiteralPath $shortcutPath)) 'own shortcut remained after uninstall'

    # 2. ARM64 selects the arm64 archive.
    $env:PROCESSOR_ARCHITECTURE = 'ARM64'
    $install2 = Join-Path $root 'programs-arm/Nexu'
    Install-Nexu @('-Version', $v1, '-InstallDir', $install2)
    Assert-True ((Get-Content -LiteralPath (Join-Path $install2 'Nexu.exe') -Raw) -eq 'exe-aarch64') 'arm64 executable expected'
    Install-Nexu @('-InstallDir', $install2, '-Uninstall')
    $env:PROCESSOR_ARCHITECTURE = 'AMD64'

    # 3. Refuse Nex paths and product ownership.
    $nexDir = Join-Path $root 'programs/Nex'
    New-Item -ItemType Directory -Path (Join-Path $nexDir 'nsh') -Force | Out-Null
    Set-Content -LiteralPath (Join-Path $nexDir 'Nex.exe') -Value 'nex'
    Set-Content -LiteralPath (Join-Path $nexDir 'nexd.exe') -Value 'nex'
    Set-Content -LiteralPath (Join-Path (Join-Path $nexDir 'nsh') 'app.json') -Value '{"id":"com.huacnlee.nex"}'
    Assert-Throws { Install-Nexu @('-Version', $v1, '-InstallDir', $nexDir) } 'Refusing to use the Nex path'
    Assert-Throws { Install-Nexu @('-InstallDir', $nexDir, '-Uninstall') } 'Refusing to use the Nex path'
    Assert-True ((Get-Content -LiteralPath (Join-Path $nexDir 'Nex.exe') -Raw).Trim() -eq 'nex') 'Nex directory changed'

    $legacyNamedNexu = Join-Path $root 'legacy/Nexu'
    New-Item -ItemType Directory -Path (Join-Path $legacyNamedNexu 'nsh') -Force | Out-Null
    Set-Content -LiteralPath (Join-Path $legacyNamedNexu 'Nex.exe') -Value 'nex'
    Set-Content -LiteralPath (Join-Path $legacyNamedNexu 'nexd.exe') -Value 'nex'
    Set-Content -LiteralPath (Join-Path (Join-Path $legacyNamedNexu 'nsh') 'app.json') -Value '{"id":"com.huacnlee.nex"}'
    Assert-Throws { Install-Nexu @('-Version', $v1, '-InstallDir', $legacyNamedNexu) } 'Refusing to replace Nex'
    Assert-Throws { Install-Nexu @('-InstallDir', $legacyNamedNexu, '-Uninstall') } 'Refusing to remove Nex'
    Assert-True (Test-Path -LiteralPath (Join-Path $legacyNamedNexu 'Nex.exe')) 'Nex content removed'

    $unknown = Join-Path $root 'unknown/Nexu'
    New-Item -ItemType Directory -Path $unknown -Force | Out-Null
    Set-Content -LiteralPath (Join-Path $unknown 'keep.txt') -Value 'keep'
    Assert-Throws { Install-Nexu @('-Version', $v1, '-InstallDir', $unknown) } 'is not Nexu; nothing was replaced'
    Assert-Throws { Install-Nexu @('-InstallDir', $unknown, '-Uninstall') } 'does not hold Nexu'
    Assert-True (Test-Path -LiteralPath (Join-Path $unknown 'keep.txt')) 'unknown directory changed'

    # Scoop-managed paths are refused for both install and uninstall.
    foreach ($scoopDir in @(
        (Join-Path $root 'scoop/apps/nexu/current'),
        (Join-Path $root 'tools/apps/nexu/2026.1219.1')
    )) {
        New-FakeNexu $scoopDir
        Assert-Throws { Install-Nexu @('-Version', $v1, '-InstallDir', $scoopDir) } 'Scoop-managed'
        Assert-Throws { Install-Nexu @('-InstallDir', $scoopDir, '-Uninstall') } 'Scoop-managed'
        Assert-True ((Get-Content -LiteralPath (Join-Path $scoopDir 'keep.txt') -Raw) -eq 'keep') 'Scoop directory was changed'
    }

    # Uninstalling one installation preserves a shortcut targeting another.
    $installA = Join-Path $root 'programs-shortcut-a/Nexu'
    Install-Nexu @('-Version', $v1, '-InstallDir', $installA)
    Assert-True ($global:Shortcuts[$shortcutKey].TargetPath -eq (Join-Path $installA 'Nexu.exe')) 'shortcut should target installation A'
    $installB = Join-Path $root 'programs-shortcut-b/Nexu'
    New-Item -ItemType Directory -Path (Split-Path -Parent $installB) -Force | Out-Null
    Copy-Item -LiteralPath $installA -Destination $installB -Recurse
    Install-Nexu @('-InstallDir', $installB, '-Uninstall')
    Assert-True (Test-Path -LiteralPath $shortcutPath -PathType Leaf) 'uninstalling B removed A shortcut'
    Assert-True ($global:Shortcuts[$shortcutKey].TargetPath -eq (Join-Path $installA 'Nexu.exe')) 'A shortcut target changed while uninstalling B'
    Install-Nexu @('-InstallDir', $installA, '-Uninstall')
    Assert-True (-not (Test-Path -LiteralPath $shortcutPath)) 'uninstalling A did not remove its shortcut'

    # 4. Failed upgrades keep the installed version.
    $install4 = Join-Path $root 'programs4/Nexu'
    Install-Nexu @('-Version', $v1, '-InstallDir', $install4)
    Set-Content -LiteralPath (Join-Path $install4 'sentinel') -Value 'v1'
    Assert-Throws { Install-Nexu @('-Version', $v2, '-InstallDir', $install4) } 'Checksum verification failed'
    Assert-True (Test-Path -LiteralPath (Join-Path $install4 'sentinel')) 'v1 lost after checksum failure'
    Assert-Throws { Install-Nexu @('-Version', $v3, '-InstallDir', $install4) } 'missing nexud.exe'
    Assert-True (Test-Path -LiteralPath (Join-Path $install4 'sentinel')) 'v1 lost after missing file failure'
    # A wrong-id archive with valid checksum is refused while unpacking.
    $wrongBase = Join-Path $root "fixtures/$v4/x86_64/Nexu"
    Set-Content -LiteralPath (Join-Path (Join-Path $wrongBase 'nsh') 'app.json') -Value '{"name":"Nex","id":"com.huacnlee.nex","version":"2026.1220.3"}' -NoNewline
    New-Zip (Join-Path $root "fixtures/$v4/x86_64") (Join-Path $root "releases/$v4/nexu-windows-x86_64.zip")
    $badHash = (Get-FileHash -LiteralPath (Join-Path $root "releases/$v4/nexu-windows-x86_64.zip") -Algorithm SHA256).Hash.ToLowerInvariant()
    $v4arm = (Get-Content -LiteralPath (Join-Path $root "releases/$v4/SHA256SUMS") | Where-Object { $_ -match 'aarch64' })
    Set-Content -LiteralPath (Join-Path $root "releases/$v4/SHA256SUMS") -Value @("$badHash  nexu-windows-x86_64.zip", $v4arm)
    Assert-Throws { Install-Nexu @('-Version', $v4, '-InstallDir', $install4) } 'does not contain Nexu'
    Assert-True (Test-Path -LiteralPath (Join-Path $install4 'sentinel')) 'v1 lost after wrong id'

    # 5. Latest resolve and strict version check.
    $install5 = Join-Path $root 'programs5/Nexu'
    Install-Nexu @('-InstallDir', $install5)
    Assert-True (Test-Path -LiteralPath (Join-Path $install5 'Nexu.exe')) 'latest install failed'
    Assert-Throws { Install-Nexu @('-Version', 'v0.3.0', '-InstallDir', $install5) } 'Version must be a Nexu release version'

    # 6. Unsafe archive path is refused.
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $unsafeZip = Join-Path $root "releases/$v5/nexu-windows-x86_64.zip"
    $zip = [IO.Compression.ZipFile]::Open($unsafeZip, [IO.Compression.ZipArchiveMode]::Update)
    try {
        $entry = $zip.CreateEntry('Nexu/../escape')
        $writer = [IO.StreamWriter]::new($entry.Open())
        $writer.Write('bad')
        $writer.Dispose()
    } finally { $zip.Dispose() }
    $v5hash = (Get-FileHash -LiteralPath $unsafeZip -Algorithm SHA256).Hash.ToLowerInvariant()
    $v5arm = (Get-Content -LiteralPath (Join-Path $root "releases/$v5/SHA256SUMS") | Where-Object { $_ -match 'aarch64' })
    Set-Content -LiteralPath (Join-Path $root "releases/$v5/SHA256SUMS") -Value @("$v5hash  nexu-windows-x86_64.zip", $v5arm)
    $install6 = Join-Path $root 'programs6/Nexu'
    Assert-Throws { Install-Nexu @('-Version', $v5, '-InstallDir', $install6) } 'unsafe path'

    Write-Host 'install.ps1 isolation tests passed'
} finally {
    $env:PROCESSOR_ARCHITECTURE = $null
    $env:LOCALAPPDATA = $null
    $env:FAKE_RELEASES = $null
    $env:FAKE_LATEST = $null
    $env:NEXU_SHORTCUT_DIR = $null
    Remove-Item -LiteralPath $root -Recurse -Force -ErrorAction SilentlyContinue
}
