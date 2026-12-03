# ODEME MERKEZI - Windows hatirlatma gorevini kaldirir
Unregister-ScheduledTask -TaskName "OdemeMerkezi-Hatirlatma" -Confirm:$false -ErrorAction SilentlyContinue
Write-Host "Gorev kaldirildi (varsa)."
