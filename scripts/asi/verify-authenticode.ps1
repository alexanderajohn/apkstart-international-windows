# Read-only validation of an explicitly selected signed PE on Windows.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$Path,
    [Parameter(Mandatory)][ValidatePattern('^[0-9A-Fa-f]{40}$')][string]$ExpectedThumbprint,
    [Parameter(Mandatory)][string]$ExpectedProductName,
    [Parameter(Mandatory)][string]$ExpectedProductVersion
)
$ErrorActionPreference = 'Stop'
$file = Get-Item -LiteralPath $Path
if ($file.PSIsContainer -or $file.Extension -notin @('.exe','.dll')) { throw 'Expected an explicit PE file' }
$sig = Get-AuthenticodeSignature -LiteralPath $file.FullName
if ($sig.Status -ne 'Valid' -or !$sig.SignerCertificate) { throw "Authenticode status is not Valid: $($sig.Status)" }
if ($sig.SignerCertificate.Thumbprint -cne $ExpectedThumbprint.ToUpperInvariant()) { throw 'Unexpected signing certificate' }
if (!$sig.TimeStamperCertificate) { throw 'No timestamp certificate reported' }
if ($file.VersionInfo.ProductName -cne $ExpectedProductName -or $file.VersionInfo.ProductVersion -cne $ExpectedProductVersion) { throw 'Unexpected product metadata' }
[pscustomobject]@{ File=$file.Name; SHA256=(Get-FileHash -LiteralPath $file.FullName -Algorithm SHA256).Hash.ToLowerInvariant(); Status=$sig.Status.ToString(); ProductName=$file.VersionInfo.ProductName; ProductVersion=$file.VersionInfo.ProductVersion; SignerThumbprint=$sig.SignerCertificate.Thumbprint }
