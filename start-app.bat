@echo off
title Toan Tu Duy 1-5 Server
cd /d "%~dp0"
echo Dang khoi dong may chu tai http://localhost:8090 ...
start "" "http://localhost:8090"
python -m http.server 8090
pause
