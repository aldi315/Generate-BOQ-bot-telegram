param(
    [string]$Model,
    [int]$Lebar,
    [int]$Tinggi,
    [string]$Frame = "allumunium",  # allumunium or tacosheet
    [string]$MarketingNama = "",
    [string]$MarketingNomor = "",
    [string]$MarketingEmail = "",
    [string]$OutputFile
)

# Load pricelist
$pricelist = Get-Content "C:\Users\Matahari LED\.openclaw\boq-bot\pricelist.json" | ConvertFrom-Json

$vtCandidates = $pricelist.videotron_indoor_cob | Where-Object { $_.model -eq $Model }
$vt = $vtCandidates | Select-Object -First 1

# Calculate modul count (lebih fleksibel baca dari string spesifikasi)
if($vt.spesifikasi -match 'Modul[^\d]*(\d+)\s*[xX]\s*(\d+)') {
    $modulW = [int]$matches[1]
    $modulH = [int]$matches[2]
}
# Ambil pixel modul dari kemunculan TERAKHIR kata "Pixel" di string spesifikasi
$pixMatches = [regex]::Matches($vt.spesifikasi, 'Pixel[^\d]*(\d+)\s*[xX]\s*(\d+)')
if($pixMatches.Count -gt 0) {
    $last = $pixMatches[$pixMatches.Count - 1]
    $pixelW = [int]$last.Groups[1].Value
    $pixelH = [int]$last.Groups[2].Value
}

$modulCountX = [Math]::Floor($Lebar / $modulW)
$modulCountY = [Math]::Floor($Tinggi / $modulH)
$totalModul = $modulCountX * $modulCountY

# Resolution
$resW = $modulCountX * $pixelW
$resH = $modulCountY * $pixelH
$resTotal = $resW * $resH

$realLebar  = $modulCountX * $modulW
$realTinggi = $modulCountY * $modulH

# Find videoprocessor
$vp = $pricelist.videoprocessor | Where-Object { $_.resolution -gt $resTotal } | Sort-Object resolution | Select-Object -First 1

# Bracket (ambil dari pricelist.json → Bracket_Indoor)
if($Frame -eq "tacosheet") {
    $bracketItem = $pricelist.Bracket_Indoor | Where-Object { $_.name -like "*tacosheet*" } | Select-Object -First 1
} else {
    $bracketItem = $pricelist.Bracket_Indoor | Where-Object { $_.name -like "*Alumunium*" -or $_.name -like "*Aluminium*" } | Select-Object -First 1
}
if(-not $bracketItem) {
    $bracketItem = $pricelist.Bracket_Indoor | Select-Object -First 1
}
$bracketDesc = [string]$bracketItem.name
$bracketPrice = [double]$bracketItem.price

# Output file
if(-not $OutputFile) {
    $OutputFile = "C:\Users\Matahari LED\.openclaw\boq-bot\quotations\indoor_cob\BOQ_Videotron_Indoor_${Model}_${Lebar}x${Tinggi}m.xlsx"
}

# Copy template
Copy-Item "C:\Users\Matahari LED\.openclaw\boq-bot\template\template_boq_videotron_indoor_cob_incppn.xlsx" $OutputFile

# Update Excel
$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.DisplayAlerts = $false
$wb = $excel.Workbooks.Open($OutputFile)
$ws = $wb.Sheets("Videotron Indoor")

$ws.Range("lebar_bidang").Value2  = [int]$Lebar
$ws.Range("tinggi_bidang").Value2  = [int]$Tinggi
$ws.Range("lebar_modul").Value2  = [int]$modulW
$ws.Range("tinggi_modul").Value2  = [int]$modulH
$ws.Range("lebar_px_modul").Value2  = [int]$pixelW
$ws.Range("tinggi_px_modul").Value2  = [int]$pixelH

$ws.Range("videotron_price").Value2 = [double]$vt.price
$ws.Range("vipro_uraian").Value2 = [string]"$($vp.name) - $($vp.resolution) pixels"
$ws.Range("vipro_price").Value2 = [double]$vp.price
$ws.Range("bracket_uraian").Value2 = [string]$bracketDesc
$ws.Range("bracket_price").Value2 = [double]$bracketPrice

# isi data marketing via defined name di template
if ($MarketingNama)  { $ws.Range("nama_marketing").Value2  = [string]$MarketingNama }
if ($MarketingNomor) { $ws.Range("nomor_marketing").Value2 = [string]$MarketingNomor }
if ($MarketingEmail) { $ws.Range("email_marketing").Value2 = [string]$MarketingEmail }

# Ambil ukuran kabinet
if($vt.spesifikasi -match "Kabinet.*?Ukuran\s*([\d,]+)\s*[xX]\s*([\d,]+)") {
    $cab_w = ($matches[1] -replace ',', '.') -as [double]
    $cab_h = ($matches[2] -replace ',', '.') -as [double]
}

# Ambil ukuran modul
if($vt.spesifikasi -match "Modul.*?Ukuran\s*([\d,]+)\s*[xX]\s*([\d,]+)") {
    $mod_w = ($matches[1] -replace ',', '.') -as [double]
    $mod_h = ($matches[2] -replace ',', '.') -as [double]
}

# Hitung jumlah modul dalam kabinet
if($cab_w -and $cab_h -and $mod_w -and $mod_h) {
    $col = [math]::Floor($cab_w / $mod_w)
    $row = [math]::Floor($cab_h / $mod_h)

    $ws.Range("cabinet_col").Value2 = $col
    $ws.Range("cabinet_row").Value2 = $row
}

$wb.Save()
$excel.Quit()
[System.Runtime.Interopservices.Marshal]::ReleaseComObject($excel)

Write-Host ""
Write-Host "========================================="
Write-Host "BOQ Created: $OutputFile"
Write-Host "========================================="
Write-Host "Model: $Model"
Write-Host "Dimensi: ${realLebar}x${realTinggi} mm"
Write-Host "Total Modul: $totalModul ($modulCountX x $modulCountY)"
Write-Host "Resolusi: ${resW}x${resH} px ($resTotal total)"
Write-Host "Videoprocessor: $($vp.name) - $($vp.resolution) pixels"
Write-Host "Price Videotron: $($vt.price)"
Write-Host "Price Videoprocessor: $($vp.price)"
Write-Host "Bracket: $bracketDesc - $bracketPrice"
Write-Host "========================================="
