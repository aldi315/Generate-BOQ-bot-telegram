param(
    [string]$Model,
    [int]$Lebar,
    [int]$Tinggi,
    [string]$Bracket = "floor",  # floor or wallmount
    [string]$Variant = "",       # opsional: Hongsheng / Nationstar / dll
    [string]$MarketingNama = "",
    [string]$MarketingNomor = "",
    [string]$MarketingEmail = "",
)

# Load pricelist
$pricelist = Get-Content "C:\Users\Matahari LED\.openclaw\boq-bot\pricelist.json" | ConvertFrom-Json

# Find videotron model in outdoor pricelist (bisa filter variant kalau diisi)
$vtCandidates = $pricelist.videotron_outdoor | Where-Object { $_.model -eq $Model }
if([string]::IsNullOrWhiteSpace($Variant)) {
    $vt = $vtCandidates | Select-Object -First 1
} else {
    $vt = $vtCandidates | Where-Object { $_.spesifikasi -like "*${Variant}*" } | Select-Object -First 1
    if(-not $vt) {
        $vt = $vtCandidates | Select-Object -First 1
    }
}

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

$modulCountX = [Math]::Ceiling($Lebar / $modulW)
$modulCountY = [Math]::Ceiling($Tinggi / $modulH)
$totalModul = $modulCountX * $modulCountY

# Resolution
$resW = $modulCountX * $pixelW
$resH = $modulCountY * $pixelH
$resTotal = $resW * $resH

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


    $OutputFile = "C:\Users\Matahari LED\.openclaw\boq-bot\quotations\BOQ_Videotron_Outdoor_${Model}_${realLebar}x${realTinggi}m.xlsx"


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
$ws.Range("lebar_modul").Value2 = $modulW
$ws.Range("tinggi_modul").Value2 = $modulH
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

# Check for kabinet (lebar_kabinet = M19, tinggi_kabinet = N19) diambil dari teks spesifikasi pricelist
$kabinetMatch = [regex]::Match($vt.spesifikasi, "Kabinet\s+Ukuran\s+(\d+)\s*[xX]\s*(\d+)")
if($kabinetMatch.Success) {
    $lebarKabinet  = [int]$kabinetMatch.Groups[1].Value
    $tinggiKabinet = [int]$kabinetMatch.Groups[2].Value

    # Tulis ke Excel: M19 = lebar_kabinet, N19 = tinggi_kabinet
    $ws.Range("cabinet_col").Value2 = $lebarKabinet
    $ws.Range("cabinet_row").Value2 = $tinggiKabinet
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
Write-Host "Total Modul/Kabinet: $totalModul ($modulCountX x $modulCountY)"
Write-Host "Resolusi: ${resW}x${resH} px ($resTotal total)"
Write-Host "Videoprocessor: $($vp.name) - $($vp.resolution) pixels"
Write-Host "Price Videotron: $($vt.price)"
Write-Host "Bracket: $bracketDesc - $bracketPrice"
Write-Host "========================================="
