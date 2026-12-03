@echo off
REM =========================================================
REM ODEME MERKEZI - baslatici
REM 1) Uygulamayi varsayilan tarayicida acar (file:// modu)
REM 2) Yerel sunucu modunda acar (otomatik yedekleme aktif)
REM 3) Testleri calistirir (Node.js gerekir)
REM =========================================================
title Odeme Merkezi - Baslatici
setlocal

:menu
echo.
echo  ============================================
echo   ODEME MERKEZI - Kisisel Finans Sistemi
echo  ============================================
echo   [1] Uygulamayi ac                          (onerilen)
echo   [2] Yerel sunucu modunda ac                (otomatik yedek + Windows bildirim destegi)
echo   [3] Testleri calistir                      (Node.js gerekir)
echo   [4] Windows giris isinde hatirlatma gorevi kurdur
echo   [5] Cikis
echo.
set sec=
set /p sec=Seciminiz (1-5): 

if "%sec%"=="1" goto ac
if "%sec%"=="2" goto sunucu
if "%sec%"=="3" goto testler
if "%sec%"=="4" goto gorev
if "%sec%"=="5" goto bitir
goto menu

:ac
start "" "%~dp0index.html"
goto menu

:sunucu
where py >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8765
  py "%~dp0helper\yerel-sunucu.py"
  goto menu
)
where python >nul 2>nul
if %errorlevel%==0 (
  start "" http://localhost:8765
  python "%~dp0helper\yerel-sunucu.py"
  goto menu
)
echo Python bulunamadi. 1 numarali secenekle file:// modunda acabilirsiniz.
pause
goto menu

:testler
where node >nul 2>nul
if not %errorlevel%==0 (
  echo Node.js kurulu degil. Testler icin Node.js gerekir; uygulama icin gerekmez.
  pause
  goto menu
)
pushd "%~dp0"
node tests\run-tests.js
node tests\dom-test.js
popd
pause
goto menu

:gorev
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0helper\kayitli-gorev-kur.ps1"
pause
goto menu

:bitir
endlocal
exit /b 0
