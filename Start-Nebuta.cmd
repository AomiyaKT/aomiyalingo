@echo off
setlocal
title Aomiyalingo - Nebuta Night IV
cd /d "%~dp0"
if not exist "dist\server\index.js" (
  node build.mjs
  if errorlevel 1 goto failed
)
node scripts\preview-nebuta.mjs --open
if errorlevel 1 goto failed
exit /b 0
:failed
pause
exit /b 1
