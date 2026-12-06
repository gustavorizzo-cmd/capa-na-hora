@echo off
rem Liga o Jarvis em segundo plano e abre a janela dele.
cd /d "%~dp0"
where pyw >nul 2>nul && (start "" pyw -3 jarvis.py & exit /b)
where py >nul 2>nul && (start "" /min py -3 jarvis.py & exit /b)
where pythonw >nul 2>nul && (start "" pythonw jarvis.py & exit /b)
where python >nul 2>nul && (start "" /min python jarvis.py & exit /b)
echo.
echo Nao encontrei o Python neste computador.
echo Instale em https://www.python.org/downloads/ e marque a opcao "Add python.exe to PATH".
echo Depois clique de novo em Jarvis.bat.
echo.
pause
