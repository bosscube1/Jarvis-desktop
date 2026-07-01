# Generates the JARVIS tray/app icons with System.Drawing (no external tools).
# Design: cyan reticle ring with corner ticks on transparent background.
# Output: resources/icons/tray.png (32px), icon-256.png (installer/app icon source)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$outDir = Join-Path $PSScriptRoot '..\resources\icons'
New-Item -ItemType Directory -Force $outDir | Out-Null

function New-JarvisIcon([int]$size, [string]$path) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.Clear([System.Drawing.Color]::Transparent)

    $cyan = [System.Drawing.Color]::FromArgb(255, 56, 225, 255)
    $dim  = [System.Drawing.Color]::FromArgb(160, 56, 225, 255)
    $w = [Math]::Max(1.5, $size / 14.0)
    $penMain = New-Object System.Drawing.Pen($cyan, $w)
    $penDim  = New-Object System.Drawing.Pen($dim, ($w * 0.7))

    $c = $size / 2.0
    $rOuter = $size * 0.36
    $rInner = $size * 0.16

    # outer arc ring (open at 40 degrees top-right, like a targeting reticle)
    $g.DrawArc($penMain, [float]($c - $rOuter), [float]($c - $rOuter), [float]($rOuter * 2), [float]($rOuter * 2), 75, 330)
    # inner filled core
    $brush = New-Object System.Drawing.SolidBrush($cyan)
    $g.FillEllipse($brush, [float]($c - $rInner), [float]($c - $rInner), [float]($rInner * 2), [float]($rInner * 2))
    # corner ticks
    $t = $size * 0.14
    $m = $size * 0.04
    $g.DrawLine($penDim, [float]$m, [float]($m + $t), [float]$m, [float]$m); $g.DrawLine($penDim, [float]$m, [float]$m, [float]($m + $t), [float]$m)
    $g.DrawLine($penDim, [float]($size - $m - $t), [float]$m, [float]($size - $m), [float]$m); $g.DrawLine($penDim, [float]($size - $m), [float]$m, [float]($size - $m), [float]($m + $t))
    $g.DrawLine($penDim, [float]$m, [float]($size - $m - $t), [float]$m, [float]($size - $m)); $g.DrawLine($penDim, [float]$m, [float]($size - $m), [float]($m + $t), [float]($size - $m))
    $g.DrawLine($penDim, [float]($size - $m - $t), [float]($size - $m), [float]($size - $m), [float]($size - $m)); $g.DrawLine($penDim, [float]($size - $m), [float]($size - $m), [float]($size - $m), [float]($size - $m - $t))

    $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $bmp.Dispose(); $penMain.Dispose(); $penDim.Dispose(); $brush.Dispose()
    Write-Output "wrote $path"
}

New-JarvisIcon 32  (Join-Path $outDir 'tray.png')
New-JarvisIcon 256 (Join-Path $outDir 'icon-256.png')
