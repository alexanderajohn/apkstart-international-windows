# Validate the Windows shell icon in the actual PE file.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Executable)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$icon = [System.Drawing.Icon]::ExtractAssociatedIcon((Resolve-Path -LiteralPath $Executable).Path)
$bitmap = $icon.ToBitmap()
try {
  $crossbar = $false
  $diagonal = $false
  for ($y = 0; $y -lt $bitmap.Height; $y++) {
    for ($x = 0; $x -lt $bitmap.Width; $x++) {
      $pixel = $bitmap.GetPixel($x,$y)
      if ($pixel.A -gt 230 -and $pixel.R -gt 245 -and $pixel.G -ge 145 -and $pixel.G -le 175 -and $pixel.B -lt 135) { $crossbar = $true }
      if ($pixel.A -gt 230 -and $pixel.B -gt 245 -and $pixel.R -ge 135 -and $pixel.R -le 160 -and $pixel.G -ge 164 -and $pixel.G -le 190) { $diagonal = $true }
    }
  }
  if (!$crossbar -or !$diagonal) { throw 'Windows extracted a different icon from the Windows executable' }
} finally { $bitmap.Dispose(); $icon.Dispose() }
