@echo off
cd /d "%~dp0Backend"
if not exist .env (
  echo Create Backend\.env from .env.example before starting.
  pause
  exit /b 1
)
call npm.cmd start
pause
