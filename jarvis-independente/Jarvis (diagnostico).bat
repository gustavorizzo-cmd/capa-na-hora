@echo off
rem Liga o Jarvis mostrando as mensagens (use se o Jarvis.bat nao abrir nada).
cd /d "%~dp0"
where py >nul 2>nul && (py -3 jarvis.py & pause & exit /b)
python jarvis.py
pause
