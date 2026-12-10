param(
    [string] $Sdk = 'D:\android_sdk',
    [string] $Jdk = 'D:\Program Files\Android\Android Studio\jbr'
)

$ErrorActionPreference = 'Stop'

function Invoke-Checked($tool, [string[]] $arguments) {
    & $tool @arguments
    if ($LASTEXITCODE -ne 0) { throw "Tool failed with exit code $LASTEXITCODE : $tool" }
}

function Assert-DexEntry([string] $apk) {
    $reader = [IO.BinaryReader]::new([IO.File]::OpenRead($apk))
    try {
        while ($reader.ReadUInt32() -eq 0x04034b50) {
            $null = $reader.ReadUInt16()
            $flags = $reader.ReadUInt16()
            $method = $reader.ReadUInt16()
            $null = $reader.ReadUInt32()
            $null = $reader.ReadUInt32()
            $storedSize = $reader.ReadUInt32()
            $originalSize = $reader.ReadUInt32()
            $nameLength = $reader.ReadUInt16()
            $extraLength = $reader.ReadUInt16()
            $name = [Text.Encoding]::UTF8.GetString($reader.ReadBytes($nameLength))
            $reader.BaseStream.Position += $extraLength
            if (($flags -band 8) -ne 0) { throw "Unexpected ZIP data-descriptor flag before or on classes.dex: $name" }
            if ($name -eq 'classes.dex') {
                if ($method -ne 0 -or $storedSize -eq 0 -or $storedSize -ne $originalSize -or $reader.BaseStream.Position % 4 -ne 0) {
                    throw 'classes.dex must be stored with its size in the ZIP header and 4-byte aligned.'
                }
                Write-Output 'Verified classes.dex is stored, aligned, and has no data-descriptor flag.'
                return
            }
            $reader.BaseStream.Position += $storedSize
        }
        throw 'No classes.dex local ZIP entry found.'
    } finally {
        $reader.Dispose()
    }
}

$root = $PSScriptRoot
$work = Join-Path $root 'build'
$dist = Join-Path $root 'dist'
$originalArt = Join-Path (Split-Path -Parent $root) 'docs\design'
$revisions = Join-Path $root 'review-assets'
$classes = Join-Path $work 'classes'
$dex = Join-Path $work 'dex'
$assets = Join-Path $work 'assets'
$art = Join-Path $assets 'screens'
$manifestFiles = Join-Path $work 'manifest'
$platform = Join-Path $Sdk 'platforms\android-35\android.jar'
$tools = Join-Path $Sdk 'build-tools\35.0.0'

foreach ($item in @($work, $dist, $classes, $dex, $assets, $art, $manifestFiles)) {
    New-Item -ItemType Directory -Path $item -Force | Out-Null
}
if (-not (Test-Path -LiteralPath $platform -PathType Leaf)) { throw "Android 35 platform missing: $platform" }
if (-not (Test-Path -LiteralPath (Join-Path $Jdk 'bin\javac.exe') -PathType Leaf)) { throw "JDK missing: $Jdk" }

foreach ($screen in (1..26)) {
    $index = '{0:00}' -f $screen
    $source = @(Get-ChildItem -LiteralPath $originalArt -Filter "android-$index-*.png")
    if ($source.Count -ne 1) { throw "Figma PNG missing or ambiguous for screen $index" }
    $path = $source[0].FullName
    if (Test-Path -LiteralPath $revisions -PathType Container) {
        $revised = @(Get-ChildItem -LiteralPath $revisions -Filter "$index-*.png")
        if ($revised.Count -gt 1) { throw "More than one revised PNG for screen $index" }
        if ($revised.Count -eq 1) { $path = $revised[0].FullName }
    }
    Copy-Item -LiteralPath $path -Destination (Join-Path $art "$index.png") -Force
}

$env:JAVA_HOME = $Jdk
$env:Path = (Join-Path $Jdk 'bin') + ';' + $env:Path
$javaSource = Join-Path $root 'src\org\aclrehab\mock\MockActivity.java'
$motionSource = Join-Path $root 'src\org\aclrehab\mock\PhoneLiftCounter.java'
$illustrationSource = Join-Path $root 'src\org\aclrehab\mock\LegIllustration.java'
$reportSource = Join-Path $root 'src\org\aclrehab\mock\DemoSession.java'
$classJar = Join-Path $work 'classes.jar'
$manifestApk = Join-Path $work 'manifest.apk'
$unsigned = Join-Path $work 'unsigned.apk'
$aligned = Join-Path $work 'aligned.apk'
$signed = Join-Path $dist 'ACL-Rehab-Mock.apk'
$key = Join-Path $work 'mock-debug.keystore'

Invoke-Checked (Join-Path $Jdk 'bin\javac.exe') @('--release', '8', '-classpath', $platform, '-d', $classes, $javaSource, $motionSource, $illustrationSource, $reportSource)
Invoke-Checked (Join-Path $Jdk 'bin\jar.exe') @('cf', $classJar, '-C', $classes, '.')
Invoke-Checked (Join-Path $tools 'd8.bat') @('--lib', $platform, '--min-api', '26', '--output', $dex, $classJar)
Invoke-Checked (Join-Path $tools 'aapt2.exe') @('link', '-I', $platform, '--manifest', (Join-Path $root 'AndroidManifest.xml'), '-o', $manifestApk)
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$apkArchive = [IO.Compression.ZipFile]::OpenRead($manifestApk)
try {
    foreach ($file in @('AndroidManifest.xml', 'resources.arsc')) {
        $entry = $apkArchive.GetEntry($file)
        if (-not $entry) { throw "AAPT2 output is missing $file" }
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, (Join-Path $manifestFiles $file), $true)
    }
} finally {
    $apkArchive.Dispose()
}
# Write the package once with stored entries. Updating a Java-written ZIP can
# otherwise leave bit 3 set while dropping the descriptor ART expects.
Invoke-Checked (Join-Path $Jdk 'bin\jar.exe') @(
    '--create', '--no-compress', '--no-manifest', '--file', $unsigned,
    '-C', $manifestFiles, 'AndroidManifest.xml', '-C', $manifestFiles, 'resources.arsc',
    '-C', $dex, 'classes.dex', '-C', $work, 'assets'
)
Invoke-Checked (Join-Path $tools 'zipalign.exe') @('-f', '4', $unsigned, $aligned)
Assert-DexEntry $aligned
if (-not (Test-Path -LiteralPath $key -PathType Leaf)) {
    Invoke-Checked (Join-Path $Jdk 'bin\keytool.exe') @('-genkeypair', '-keystore', $key, '-storepass', 'android', '-keypass', 'android', '-alias', 'androiddebugkey', '-keyalg', 'RSA', '-keysize', '2048', '-validity', '10000', '-dname', 'CN=ACL Rehab Mock Debug,O=ACL Rehab Mock,C=IN')
}
Invoke-Checked (Join-Path $tools 'apksigner.bat') @('sign', '--ks', $key, '--ks-pass', 'pass:android', '--ks-key-alias', 'androiddebugkey', '--key-pass', 'pass:android', '--out', $signed, $aligned)
Invoke-Checked (Join-Path $tools 'apksigner.bat') @('verify', '--verbose', $signed)
Assert-DexEntry $signed
Write-Output "APK ready: $signed"
