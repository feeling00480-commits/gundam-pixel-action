@echo off
setlocal
chcp 65001 >nul 2>&1
title MOBILE SUIT GUNDAM // Game Launcher
pushd "%~dp0"

set "NODE_EXE="
for /f "delims=" %%I in ('where node 2^>nul') do if not defined NODE_EXE set "NODE_EXE=%%I"
if not defined NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles(x86)%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE_EXE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE_EXE for /d %%D in ("%LOCALAPPDATA%\Programs\node-*") do if not defined NODE_EXE if exist "%%~fD\node.exe" set "NODE_EXE=%%~fD\node.exe"

if not defined NODE_EXE goto :no_node
if not exist "%~dp0server.mjs" goto :no_server

echo ================================================
echo   MOBILE SUIT GUNDAM // UC 0079
echo   Starting local game server and browser...
echo   (Keep this window open while playing)
echo ================================================
echo.
"%NODE_EXE%" "%~dp0server.mjs" --open
set "EXIT_CODE=%ERRORLEVEL%"
if not "%EXIT_CODE%"=="0" goto :err_exit
popd
exit /b 0

:no_node
echo [ERROR] Node.js not found. Please install Node.js LTS from https://nodejs.org/
echo.
pause
popd
exit /b 1

:no_server
echo [ERROR] server.mjs not found in folder: %~dp0
echo.
pause
popd
exit /b 1

:err_exit
echo.
echo [ERROR] Server exited with code %EXIT_CODE%. See message above.
pause
popd
exit /b %EXIT_CODE%
