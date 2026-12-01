@echo off
setlocal
cd /d "%~dp0"
call npx.cmd playwright install firefox
if errorlevel 1 goto falha
node run.cjs --suite tcc --browser firefox
set "seuze_exit=%errorlevel%"
echo.
echo Codigo de saida: %seuze_exit% (0=aprovado, 1=falha/bloqueio, 2=parcial).
pause
exit /b %seuze_exit%
:falha
echo Falha ao preparar Firefox. Copie a mensagem acima para o chat.
pause
exit /b 1
