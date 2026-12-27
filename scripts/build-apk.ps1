# Builds the release APK with this project's own JDK and SDK paths; system settings are not changed.
param([string]$Arch = 'arm64-v8a,x86_64')
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$env:JAVA_HOME = (Get-ChildItem (Join-Path $root '..\tools\jdk17') -Directory | Select-Object -First 1).FullName
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$env:NODE_ENV = 'production'
$env:CI = '1'
Set-Location $root
if (-not (Test-Path android)) { npx expo prebuild --platform android --no-install; if ($LASTEXITCODE) { exit $LASTEXITCODE } }
Set-Location android
.\gradlew.bat assembleRelease --console=plain "-PreactNativeArchitectures=$Arch"
exit $LASTEXITCODE