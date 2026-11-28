@echo off
setlocal
cd /d "%~dp0"
if "%GLITCH_BRIDGE_TOKEN%"=="" (
  echo Set GLITCH_BRIDGE_TOKEN before starting the companion bridge.
  echo Example: set GLITCH_BRIDGE_TOKEN=make-a-long-random-secret
  pause
  exit /b 2
)
python bridge_server.py
