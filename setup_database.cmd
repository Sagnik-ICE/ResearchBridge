@echo off
setlocal
cd /d "%~dp0"
echo ResearchBridge - Fresh MySQL database setup
echo Do not use this on an existing researchbridge database.
where mysql >nul 2>&1
if errorlevel 1 (
    echo mysql.exe not found. Generate SQL with the schema script and use Workbench.
    pause
    exit /b 1
)
where node >nul 2>&1
if errorlevel 1 exit /b 1
set /p CONFIRM=Type CREATE to continue: 
if /I not "%CONFIRM%"=="CREATE" exit /b 1
set "SQLFILE=%TEMP%\ResearchBridge_setup_%RANDOM%_%RANDOM%.sql"
node Backend\scripts\schema.cjs --write "%SQLFILE%"
if errorlevel 1 exit /b 1
mysql -u root -p --default-character-set=utf8mb4 < "%SQLFILE%"
set "RESULT=%ERRORLEVEL%"
del "%SQLFILE%"
if not "%RESULT%"=="0" (
    echo Setup stopped. Check the MySQL error. Do not rerun against a partially installed database.
    pause
    exit /b 1
)
echo Database setup finished.
pause
exit /b 0
