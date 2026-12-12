@echo off
rem Makes spy-game.zip for uploading to cPanel. Your settings on the server stay as they are.
cd /d "%~dp0"
if exist spy-game.zip del spy-game.zip
"%SystemRoot%\System32\tar.exe" -a -c -f spy-game.zip --exclude=config.server.php -C spy-site api.php app assets check.php index.html share.php
if errorlevel 1 (echo Something went wrong.) else (echo spy-game.zip is ready.)
pause
