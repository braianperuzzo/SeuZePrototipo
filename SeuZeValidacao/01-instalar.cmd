@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js nao encontrado. Instale a versao LTS de https://nodejs.org e reabra o terminal.
  pause
  exit /b 1
)
call npm.cmd install --no-fund --no-audit
if errorlevel 1 goto falha
call npx.cmd playwright install chromium
if errorlevel 1 goto falha
echo.
echo Preparacao concluida. Execute 02-testar.cmd.
pause
exit /b 0
:falha
echo.
echo A preparacao falhou. Copie a mensagem acima para o chat.
pause
exit /b 1
