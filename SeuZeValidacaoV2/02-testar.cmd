@echo off
setlocal
cd /d "%~dp0"
node run.cjs --suite tcc
set "seuze_exit=%errorlevel%"
echo.
echo Codigo de saida: %seuze_exit% (0=aprovado, 1=falha/bloqueio, 2=parcial).
echo Abra a pasta resultados. Cada rodada possui relatorio.html e um ZIP com os 31 cenarios.
pause
exit /b %seuze_exit%
