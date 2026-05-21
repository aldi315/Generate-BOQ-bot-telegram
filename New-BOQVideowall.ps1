param(
    [string]$Size,                    # 46, 49, 55, 65
    [string]$Bezel,                   # 35, 18, 17, 08 (dalam mm tanpa titik)
    [string]$Series = "normal",       # high atau normal
    [int]$colVidwall,                 # jumlah kolom panel
    [int]$rowVidwall,                 # jumlah baris panel
    [string]$MarketingNama = "",
    [string]$MarketingNomor = "",
    [string]$MarketingEmail = "",
    [string]$VideoprocessorName = "",
    [double]$VideoprocessorPrice = 0,
    [string]$BracketName = "",
    [double]$BracketPrice = 0,
    [string]$MarketingReff = "",
    [string]$OutputFile
)

# Load pricelist
$pricelist = Get-Content "C:\Users\Matahari LED\.openclaw\boq-bot\pricelist.json" | ConvertFrom-Json

# Construct model name based on parameters
$seriesSuffix = if ($Series -eq "high") { "LH" } else { "BL" }
$modelName = "VW.${Size}-${Bezel}.${seriesSuffix}"

# Find videowall model
$vw = $pricelist.videowall | Where-Object { $_.model -eq $modelName } | Select-Object -First 1

if (-not $vw) {
    Write-Host "Error: Model videowall '$modelName' tidak ditemukan di pricelist"
    exit 1
}

# Calculate total panels and dimensions
$totalPanels = $colVidwall * $rowVidwall

# Get panel dimensions from size
$panelWidthMm = switch ($Size) {
    "46" { 1020 }  # approximate width in mm for 46" panel
    "49" { 1075 }  # approximate width in mm for 49" panel
    "55" { 1210 }  # approximate width in mm for 55" panel
    "65" { 1428 }  # approximate width in mm for 65" panel
    default { 1210 }  # default to 55"
}

$panelHeightMm = switch ($Size) {
    "46" { 576 }   # approximate height in mm for 46" panel
    "49" { 615 }   # approximate height in mm for 49" panel
    "55" { 684 }   # approximate height in mm for 55" panel
    "65" { 807 }   # approximate height in mm for 65" panel
    default { 684 }  # default to 55"
}

$totalWidthMm = $colVidwall * $panelWidthMm
$totalHeightMm = $rowVidwall * $panelHeightMm

# Calculate resolution
$resolutionW = $vw.resolution.Split('x')[0]
$resolutionH = $vw.resolution.Split('x')[1]
$totalResolutionW = $colVidwall * $resolutionW
$totalResolutionH = $rowVidwall * $resolutionH
$totalResolution = $totalResolutionW * $totalResolutionH

# Find videoprocessor based on total resolution
$vp = $pricelist.videoprocessor | Where-Object { $_.resolution -gt $totalResolution } | Sort-Object resolution | Select-Object -First 1

# Bracket is now received from bot parameters

# Output file
if(-not $OutputFile) {
    $OutputFile = "C:\Users\Matahari LED\.openclaw\boq-bot\quotations\videowall\BOQ_Videowall_${modelName}_${colVidwall}x${rowVidwall}.xlsx"
}

# Copy template (use videowall template if exists, otherwise use videotron template)
$templatePath = Join-Path $PSScriptRoot "template\template_boq_videowall.xlsx"
if (-not (Test-Path $templatePath)) {
    $templatePath = Join-Path $PSScriptRoot "template\template_boq_videotron_indoor_incppn.xlsx"
    Write-Host "Warning: Videowall template not found, using videotron template as fallback"
}

Copy-Item $templatePath $OutputFile

# Update Excel
$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.DisplayAlerts = $false
$wb = $excel.Workbooks.Open($OutputFile)
$ws = $wb.Sheets("Videowall")

# Try to find the worksheet, fallback to first sheet if not found
if (-not $ws) {
    $ws = $wb.Sheets(1)
}

# Convert bezel code ke display value untuk Excel
$bezelDisplay = switch ($Bezel) {
    "35" { "3.5" }
    "18" { "1.8" }
    "17" { "1.7" }
    "08" { "0.88" }
    default { $Bezel }
}

# Update videowall data
$ws.Range("panel_size").Value2 = [string]"${Size} inch"
$ws.Range("panel_model").Value2 = [string]$modelName
$ws.Range("panel_series").Value2 = [string]$Series
$ws.Range("bezel_size").Value2 = [string]"${bezelDisplay}mm"
$ws.Range("brightness").Value2 = [int]$vw.brightness
$ws.Range("resolution_panel").Value2 = [string]$vw.resolution

$ws.Range("col_panels").Value2 = [int]$colVidwall
$ws.Range("row_panels").Value2 = [int]$rowVidwall
$ws.Range("total_panels").Value2 = [int]$totalPanels

$ws.Range("panel_width_mm").Value2 = [int]$panelWidthMm
$ws.Range("panel_height_mm").Value2 = [int]$panelHeightMm


$ws.Range("total_width_mm").Value2 = [int]$totalWidthMm
$ws.Range("total_height_mm").Value2 = [int]$totalHeightMm


$ws.Range("panel_price").Value2 = [double]$vw.price
$ws.Range("total_panel_price").Value2 = [double]($vw.price * $totalPanels)



# Update videoprocessor data from bot selection
    $ws.Range("vipro_uraian").Value2 = [string]$VideoprocessorName
    $ws.Range("vipro_price").Value2 = [double]$VideoprocessorPrice

$ws.Range("bracket_uraian").Value2 = [string]$BracketName
$ws.Range("bracket_price").Value2 = [double]$BracketPrice

# Marketing data
if ($MarketingNama)  { $ws.Range("nama_marketing").Value2  = [string]$MarketingNama }
if ($MarketingNomor) { $ws.Range("nomor_marketing").Value2 = [string]$MarketingNomor }
if ($MarketingEmail) { $ws.Range("email_marketing").Value2 = [string]$MarketingEmail }
if ($MarketingReff) {
    $month = (Get-Date).ToString("MM")
    $year = (Get-Date).ToString("yyyy")
    $rand = Get-Random -Minimum 1000 -Maximum 9999
    $ws.Range("reff_no").Value2 = ": SPH/MLED/$MarketingReff/$month/$year/$rand"
}

$wb.Save()
$excel.Quit()
[System.Runtime.Interopservices.Marshal]::ReleaseComObject($excel)

Write-Host ""
Write-Host "========================================="
Write-Host "BOQ Videowall Created: $OutputFile"
Write-Host "========================================="
Write-Host "Model: $modelName"
Write-Host "Series: $Series Brightness"
Write-Host "Panel Size: ${Size} inch"
Write-Host "Bezel: ${bezelDisplay}mm"
Write-Host "Brightness: $($vw.brightness) nits"
Write-Host "Panel Resolution: $($vw.resolution)"
Write-Host ""
Write-Host "Layout: ${colVidwall} x ${rowVidwall} panels"
Write-Host "Total Panels: $totalPanels"
Write-Host "Total Dimensions: ${totalWidthMm}mm x ${totalHeightMm}mm"
Write-Host ""
Write-Host "Panel Price: Rp $($vw.price.ToString('N0'))"
Write-Host "Total Panel Price: Rp $(($vw.price * $totalPanels).ToString('N0'))"
if ($vp) {
    Write-Host "Videoprocessor: $($vp.name) - Rp $($vp.price.ToString('N0'))"
}
Write-Host "Bracket: $BracketName - Rp $($BracketPrice.ToString('N0'))"
Write-Host "========================================="
