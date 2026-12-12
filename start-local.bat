@echo off
rem Starts the spy game on this computer. WampServer must be running (green icon).
cd /d "%~dp0"
where php >nul 2>nul
if errorlevel 1 (
  echo PHP was not found. Add your WAMP php folder to PATH, then try again.
  pause
  exit /b 1
)
echo.
echo   Play on this computer:
echo     http://localhost:8080/
echo.
echo   Play on real phones on the same Wi-Fi, using this computer's address:
for /f "tokens=2 delims=:" %%a in ('ipconfig ^| findstr /c:"IPv4"') do for /f "tokens=*" %%b in ("%%a") do echo     http://%%b:8080/
echo.
echo   If Windows asks, allow PHP on private networks. Close this window to stop.
echo.
start "" http://localhost:8080/
php -S 0.0.0.0:8080 -t spy-site
pause
