@echo off
rem Abre o Dublador ao Vivo no navegador. Só precisa do Python 3.11 ou mais novo.
setlocal
chcp 65001 >nul
title Dublador ao Vivo
set "TESTE=import sys; sys.exit(sys.version_info < (3, 11))"
set "NOVO=%LocalAppData%\Programs\Python\Python313\pythonw.exe"

if not exist "%~dp0abrir.py" goto extrair
python -c "%TESTE%" >nul 2>nul
if not errorlevel 1 (
  start "" pythonw -B "%~dp0abrir.py"
  exit /b 0
)
py -3 -c "%TESTE%" >nul 2>nul
if not errorlevel 1 (
  start "" pyw -3 -B "%~dp0abrir.py"
  exit /b 0
)
if exist "%NOVO%" goto novo

echo.
echo   Falta o Python, o programa gratuito que faz o Dublador funcionar.
echo.
where winget >nul 2>nul
if errorlevel 1 goto manual
choice /c SN /m "  Instalar agora, só para este usuário, pelo instalador do Windows (winget)"
if errorlevel 2 goto manual
echo.
call winget install --id Python.Python.3.13 --exact --scope user
if not exist "%NOVO%" goto manual

:novo
start "" "%NOVO%" -B "%~dp0abrir.py"
exit /b 0

:manual
echo.
echo   Baixe em https://www.python.org/downloads/ e marque "Add python.exe to PATH" ao instalar.
echo   Depois, abra o Dublador de novo.
echo.
pause
exit /b 1

:extrair
echo.
echo   Este arquivo só funciona junto dos outros da pasta.
echo   Clique com o botão direito no ZIP que você baixou, escolha "Extrair tudo"
echo   e abra o ABRIR-DUBLADOR que está dentro da pasta extraída.
echo.
pause
exit /b 1
