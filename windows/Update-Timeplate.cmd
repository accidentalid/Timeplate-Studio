@echo off
setlocal
chcp 65001 >nul
start "" /wait "%~dp0TimeplateStudio.exe" --install-app
