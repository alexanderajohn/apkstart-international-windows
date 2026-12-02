# Build-only PE resource update, never run against an installed or published executable.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Executable,[Parameter(Mandatory)][string]$Evidence,[Parameter(Mandatory)][string]$AssemblyVersion)
$ErrorActionPreference='Stop'
$exe=(Resolve-Path -LiteralPath $Executable).Path
$repo=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$expected=Join-Path $repo 'dist\store-preview\stage\app\ApkStart International.exe'
if ($exe -ine $expected) {throw 'Only the private Store staging executable may be modified'}
$evidenceFull=[IO.Path]::GetFullPath($Evidence)
if ($evidenceFull -ine (Join-Path $repo 'dist\store-preview\dpi-evidence')) {throw 'Unexpected DPI evidence directory'}
if (Test-Path -LiteralPath $evidenceFull) {throw 'DPI evidence already exists; use a fresh build'}
New-Item -ItemType Directory -Path $evidenceFull | Out-Null
$root=Join-Path ([Environment]::GetEnvironmentVariable('ProgramFiles(x86)')) 'Windows Kits\10\bin'
$mt=Get-ChildItem -LiteralPath $root -Directory | Where-Object {$_.Name -match '^\d+\.\d+\.\d+\.\d+$'} | Sort-Object {[version]$_.Name} -Descending | ForEach-Object {Join-Path $_.FullName 'x64\mt.exe'} | Where-Object {Test-Path -LiteralPath $_} | Select-Object -First 1
if (!$mt) {throw 'Windows SDK manifest tool unavailable'}
function Invoke-Mt([string[]]$Arguments) {
  & $mt @Arguments
  if ($LASTEXITCODE -ne 0) {throw "Manifest tool failed: $LASTEXITCODE"}
}
function Read-Xml([string]$Path) {
  $settings=New-Object System.Xml.XmlReaderSettings
  $settings.DtdProcessing=[System.Xml.DtdProcessing]::Prohibit
  $settings.XmlResolver=$null
  $reader=[System.Xml.XmlReader]::Create($Path,$settings)
  try {
    $d=New-Object System.Xml.XmlDocument
    $d.XmlResolver=$null
    $d.Load($reader)
    return ,$d
  } finally {$reader.Dispose()}
}
# Semantic comparison ignores indentation and namespace prefixes, not element
# names, namespace URIs, attributes, text or child order.
function Shape([System.Xml.XmlElement]$Element) {
  $attrs=@($Element.Attributes | Where-Object {$_.NamespaceURI -ne 'http://www.w3.org/2000/xmlns/'} | Sort-Object NamespaceURI,LocalName | ForEach-Object {
    @($_.NamespaceURI,$_.LocalName,$_.Value) -join '|'
  })
  $children=@(foreach ($n in $Element.ChildNodes) {
    if ($n.NodeType -eq [System.Xml.XmlNodeType]::Element) {Shape $n}
    elseif ($n.NodeType -in @([System.Xml.XmlNodeType]::Text,[System.Xml.XmlNodeType]::CDATA)) {
      if ($n.Value.Trim()) {[ordered]@{text=$n.Value.Trim()}}
    }
  })
  return [ordered]@{namespace=$Element.NamespaceURI;name=$Element.LocalName;attributes=$attrs;children=$children}
}
$before=Join-Path $evidenceFull 'before.manifest.xml'
$edited=Join-Path $evidenceFull 'requested.manifest.xml'
$after=Join-Path $evidenceFull 'embedded.manifest.xml'
# Hash using the .NET runtime directly; no PowerShell Utility module dependency.
function File-Sha256([string]$File) {
  $stream=[System.IO.File]::OpenRead($File)
  $sha=[System.Security.Cryptography.SHA256]::Create()
  try { return [System.BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-','') }
  finally { $sha.Dispose(); $stream.Dispose() }
}
Write-Output ("Store DPI manifest helper PowerShell " + $PSVersionTable.PSVersion)
$originalHash=File-Sha256 $exe
Invoke-Mt @('-nologo',"-inputresource:$exe;#1","-out:$before")
$d=Read-Xml $before
# The original Electron RT_MANIFEST lacks a root definition identity, as
# observed in the CI artifact for 61e4909. The dependent common-controls
# assembly identity is not the application's identity. Preserve that dependency.
$asmNs='urn:schemas-microsoft-com:asm.v1'
if ($d.DocumentElement.LocalName -cne 'assembly' -or $d.DocumentElement.NamespaceURI -cne $asmNs -or $d.DocumentElement.GetAttribute('manifestVersion') -cne '1.0') {throw 'Unexpected application manifest root'}
if ($AssemblyVersion -notmatch '^[1-9]\d*\.(0|[1-9]\d*)\.(0|[1-9]\d*)\.0$' -or @($AssemblyVersion.Split('.') | Where-Object {[uint64]$_ -gt 65535}).Count -gt 0) {throw 'Invalid application assembly version'}
$identityPath="/*[local-name()='assembly' and namespace-uri()='$asmNs']/*[local-name()='assemblyIdentity' and namespace-uri()='$asmNs']"
if ($d.SelectNodes($identityPath).Count -ne 0) {throw 'Root definition identity already present; review upstream manifest instead of overwriting'}
$id=$d.CreateElement('assemblyIdentity',$asmNs)
$id.SetAttribute('type','win32')
$id.SetAttribute('name','ApkStartInternational.Windows.Launcher')
$id.SetAttribute('version',$AssemblyVersion)
$id.SetAttribute('processorArchitecture','amd64')
$first=@($d.DocumentElement.ChildNodes | Where-Object {$_.NodeType -eq [System.Xml.XmlNodeType]::Element})[0]
if ($first.LocalName -eq 'noInherit') {
  $null=$d.DocumentElement.InsertAfter($id,$first)
} else {
  $null=$d.DocumentElement.InsertBefore($id,$first)
}
$legacy=@($d.SelectNodes("//*[local-name()='dpiAware']"))
if ($legacy.Count -ne 1 -or $legacy[0].NamespaceURI -cne 'http://schemas.microsoft.com/SMI/2005/WindowsSettings' -or $legacy[0].InnerText.Trim() -ine 'true/pm' -or $legacy[0].ParentNode.LocalName -ne 'windowsSettings') {throw 'Unexpected Electron legacy DPI declaration; review upstream manifest'}
if ($d.SelectNodes("//*[local-name()='dpiAwareness']").Count -ne 0) {throw 'Modern DPI declaration already exists; review rather than overwrite'}
$modern=$d.CreateElement('dpiAwareness','http://schemas.microsoft.com/SMI/2016/WindowsSettings')
$modern.InnerText='PerMonitorV2, PerMonitor'
$null=$legacy[0].ParentNode.AppendChild($modern)
$d.Save($edited)
# Replace only the existing RT_MANIFEST resource #1 before MSIX packing/signing.
Invoke-Mt @('-nologo','-manifest',$edited,'-validate_manifest')
Invoke-Mt @('-nologo','-manifest',$edited,"-outputresource:$exe;#1")
Invoke-Mt @('-nologo',"-inputresource:$exe;#1","-out:$after")
$actual=Read-Xml $after
$definition=@($actual.SelectNodes($identityPath))
if ($definition.Count -ne 1 -or $definition[0].GetAttribute('type') -cne 'win32' -or $definition[0].GetAttribute('name') -cne 'ApkStartInternational.Windows.Launcher' -or $definition[0].GetAttribute('version') -cne $AssemblyVersion -or $definition[0].GetAttribute('processorArchitecture') -cne 'amd64') {throw 'Embedded Win32 definition identity mismatch'}
$desiredShape=Shape $d.DocumentElement | ConvertTo-Json -Depth 100 -Compress
$actualShape=Shape $actual.DocumentElement | ConvertTo-Json -Depth 100 -Compress
if ($actualShape -cne $desiredShape) {throw 'Embedded manifest differs from the requested change'}
$actualModern=@($actual.SelectNodes("//*[local-name()='dpiAwareness']"))
if ($actualModern.Count -ne 1 -or $actualModern[0].NamespaceURI -cne 'http://schemas.microsoft.com/SMI/2016/WindowsSettings' -or $actualModern[0].InnerText -cne 'PerMonitorV2, PerMonitor') {throw 'Modern DPI declaration did not embed correctly'}
$hash=File-Sha256 $exe
if ($hash -ceq $originalHash) {throw 'Executable bytes did not change'}
[ordered]@{assemblyName='ApkStartInternational.Windows.Launcher';assemblyVersion=$AssemblyVersion;architecture='amd64';legacy='true/pm';modern='PerMonitorV2, PerMonitor';beforeSha256=$originalHash;afterSha256=$hash;tool=(Get-Item -LiteralPath $mt).VersionInfo.FileVersion;verified=$true} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $evidenceFull 'dpi-build.json') -Encoding UTF8
Write-Output 'STORE_DPI_MANIFEST_EMBEDDED_AND_VERIFIED'
exit 0
