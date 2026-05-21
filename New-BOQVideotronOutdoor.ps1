param(
    [string]$Model,
    [int]$Lebar,
    [int]$Tinggi,
    [string]$Bracket = "floor",  # floor or wallmount
    [string]$Variant = "",       # opsional: Hongsheng / Nationstar / dll
    [string]$MarketingNama = "",
    [string]$MarketingNomor = "",
    [string]$MarketingEmail = "",
    [string]$MarketingReff = "",
    [string]$OutputFile = ""
)

# Load pricelist
$pricelist = Get-Content "C:\Users\Matahari LED\.openclaw\boq-bot\pricelist.json" | ConvertFrom-Json

# Find videotron model in outdoor pricelist (bisa filter variant kalau diisi)
$vtCandidates = $pricelist.videotron_outdoor | Where-Object { $_.model -eq $Model }
if([string]::IsNullOrWhiteSpace($Variant)) {
    $vt = $vtCandidates | Select-Object -First 1
} else {
    $vt = $vtCandidates | Where-Object { 
        $_.spesifikasi -like "*${Variant}*" -or 
        "Kabinet Ukuran $($_.cabinet_size)" -like "*${Variant}*" -or 
        "Modul Ukuran $($_.module_size)" -like "*${Variant}*" -or
        "Die Cast $($_.cabinet_size)" -like "*${Variant}*" 
    } | Select-Object -First 1
    if(-not $vt) {
        $vt = $vtCandidates | Select-Object -First 1
    }
}

# Parse ukuran modul dan pixel dari json properties
if($vt.module_size -match '(\d+(?:[.,]\d+)?)\s*[xX]\s*(\d+(?:[.,]\d+)?)') {
    $modulW = ($matches[1] -replace ',', '.') -as [double]
    $modulH = ($matches[2] -replace ',', '.') -as [double]
}
if($vt.module_pixel -match '(\d+)\s*[xX]\s*(\d+)') {
    $pixelW = [int]$matches[1]
    $pixelH = [int]$matches[2]
}

$modulCountX = [Math]::Ceiling($Lebar / $modulW)
$modulCountY = [Math]::Ceiling($Tinggi / $modulH)
$totalModul = $modulCountX * $modulCountY

# Resolution
$resW = $modulCountX * $pixelW
$resH = $modulCountY * $pixelH
$resTotal = $resW * $resH + 100000  # tambahkan buffer 100k pixel untuk memastikan videoprocessor yang dipilih cukup kuat

# Find videoprocessor
$vp = $pricelist.videoprocessor | Where-Object { $_.resolution -gt $resTotal } | Sort-Object resolution | Select-Object -First 1

# Bracket for outdoor (ambil dari pricelist.json → Bracket_Outdoor)
if($Bracket -eq "wallmount") {
    $bracketItem = $pricelist.Bracket_Outdoor | Where-Object { $_.name -like "*Wall Mount*" -or $_.name -like "*Wallmount*" } | Select-Object -First 1
} else {
    $bracketItem = $pricelist.Bracket_Outdoor | Where-Object { $_.name -like "*Floor*" } | Select-Object -First 1
}
# Fallback kalau pattern di atas tidak ketemu
if(-not $bracketItem) {
    $bracketItem = $pricelist.Bracket_Outdoor | Select-Object -First 1
}
$bracketDesc = [string]$bracketItem.name
$bracketPrice = [double]$bracketItem.price


if (-not $OutputFile) {
    $OutputFile = "C:\Users\Matahari LED\.openclaw\boq-bot\quotations\outdoor\BOQ_Videotron_Outdoor_${Model}_${Lebar}x${Tinggi}mm.xlsx"
}


# Copy template
Copy-Item "C:\Users\Matahari LED\.openclaw\boq-bot\template\template_boq_videotron_outdoor_incppn.xlsx" $OutputFile

# Update Excel
$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.DisplayAlerts = $false
$wb = $excel.Workbooks.Open($OutputFile)
$ws = $wb.Sheets("Videotron Outdoor")

$ws.Range("lebar_bidang").Value2 = $Lebar
$ws.Range("tinggi_bidang").Value2 = $Tinggi
$ws.Range("lebar_modul").Value2 = [double]$modulW
$ws.Range("tinggi_modul").Value2 = [double]$modulH
$ws.Range("lebar_px_modul").Value2 = $pixelW
$ws.Range("tinggi_px_modul").Value2 = $pixelH

$ws.Range("videotron_price").Value2 = [double]$vt.price

$ws.Range("vipro_uraian").Value2 = [string]"$($vp.name) - $($vp.resolution) pixels"
$ws.Range("vipro_price").Value2 = [double]$vp.price

$ws.Range("bracket_uraian").Value2 = [string]$bracketDesc
$ws.Range("bracket_price").Value2 = [double]$bracketPrice

# isi data marketing via defined name di template
if ($MarketingNama)  { $ws.Range("nama_marketing").Value2  = [string]$MarketingNama }
if ($MarketingNomor) { $ws.Range("nomor_marketing").Value2 = [string]$MarketingNomor }
if ($MarketingEmail) { $ws.Range("email_marketing").Value2 = [string]$MarketingEmail }
if ($MarketingReff) {
    $month = (Get-Date).ToString("MM")
    $year = (Get-Date).ToString("yyyy")
    $rand = Get-Random -Minimum 1000 -Maximum 9999
    $ws.Range("reff_no").Value2 = ": SPH/MLED/$MarketingReff/$month/$year/$rand"
}

# Ambil ukuran kabinet dari JSON
if($vt.cabinet_size -match '(\d+(?:[.,]\d+)?)\s*[xX]\s*(\d+(?:[.,]\d+)?)') {
    $cab_w = ($matches[1] -replace ',', '.') -as [double]
    $cab_h = ($matches[2] -replace ',', '.') -as [double]
}

# Hitung jumlah modul dalam kabinet
if($cab_w -and $cab_h -and $modulW -and $modulH) {
    $col = [math]::Floor($cab_w / $modulW)
    $row = [math]::Floor($cab_h / $modulH)

    $ws.Range("cabinet_col").Value2 = [int]$col
    $ws.Range("cabinet_row").Value2 = [int]$row
}

$wb.Save()
$excel.Quit()
[System.Runtime.Interopservices.Marshal]::ReleaseComObject($excel)

Write-Host ""
Write-Host "========================================="
Write-Host "BOQ Created: $OutputFile"
Write-Host "========================================="
Write-Host "Model: $Model"
Write-Host "Dimensi: ${Lebar}x${Tinggi} mm"
Write-Host "Total Modul/Kabinet: $totalModul ($modulCountX x $modulCountY)"
Write-Host "Resolusi: ${resW}x${resH} px ($resTotal total)"
Write-Host "Videoprocessor: $($vp.name) - $($vp.resolution) pixels"
Write-Host "Price Videotron: $($vt.price)"
Write-Host "Bracket: $bracketDesc - $bracketPrice"
Write-Host "========================================="
