@echo off
rem Actualiza los canales de Pluto TV. Haz doble clic y espera a que termine.
cd /d "%~dp0"
set "PY=python"
where py >nul 2>nul && set "PY=py -3"
if exist "%LOCALAPPDATA%\Programs\Python\Python312\python.exe" set PY="%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
%PY% -B -X utf8 herramientas\pluto.py
echo.
pause
