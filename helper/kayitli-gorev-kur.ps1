# ODEME MERKEZI - Windows Gorev Zamanlayici kaydi
# Gunluk hatirlatma betigini (helper\gunluk-hatirlatim.py) su zamanlarda calistirir:
#   - Her oturum acilisinda
#   - Her gun 09:00
# Kayit islemi yonetici izni GEREKTIRMEZ (kullanici gorevi olarak kurulur).
# Gerialmak icin: kayitli-gorev-kaldir.ps1
$ErrorActionPreference = "Stop"
$root   = Split-Path -Parent $PSScriptRoot
$py     = $null
foreach ($aday in @("py", "python")) {
    $komut = Get-Command $aday -ErrorAction SilentlyContinue
    if ($komut) { $py = $komut.Source; break }
}
if (-not $py) {
    Write-Host "PYTHON BULUNAMADI. Windows hatirlatmasi icin Python gerekir: https://python.org (ya da uygulamayi acik kullanin; uygulama ici hatirlatmalar calisir)."
    exit 1
}
$script = Join-Path $PSScriptRoot "gunluk-hatirlatim.py"
$pythonw = Join-Path (Split-Path $py) "pythonw.exe"
if (Test-Path $pythonw) { $py = $pythonw }  # konsol penceresi acilmaz

$eylem  = New-ScheduledTaskAction -Execute $py -Argument "`"$script`"" -WorkingDirectory $root
$zaman1 = New-ScheduledTaskTrigger -AtLogOn
$zaman2 = New-ScheduledTaskTrigger -Daily -At 9am
$ayarla = New-ScheduledTaskSettingsSet -StartWhenAvailable -DontStopIfGoingOnBatteries -AllowStartIfOnBatteries

Register-ScheduledTask -TaskName "OdemeMerkezi-Hatirlatma" -Action $eylem -Trigger $zaman1, $zaman2 -Settings $ayarla -Force | Out-Null
Write-Host "OK - Gorev kuruldu: 'OdemeMerkezi-Hatirlatma' (oturum acilisi + her gun 09:00)."
Write-Host "Ilk deneme simdi calistiriliyor..."
Start-ScheduledTask -TaskName "OdemeMerkezi-Hatirlatma"
Start-Sleep -Seconds 2
Write-Host "Sonuc icin: helper\hatirlatim-log.txt dosyasina bakin."
